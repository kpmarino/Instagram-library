import { randomUUID } from 'node:crypto'
import { eq, sql, gt, and, isNull } from 'drizzle-orm'
import { z } from 'zod'
import type { getDb } from '../../db/client.server'
import {
  aiRequests,
  appSettings,
  ownerSessions,
  archivedAssets,
  savedItems,
} from '../../db/schema'
export const aiPolicyInput = z
  .object({
    enabled: z.boolean().default(false),
    provider: z.string().max(80).default('unconfigured'),
    model: z.string().max(120).default(''),
    monthlyRequests: z.number().int().min(0).max(100000).default(0),
    monthlyTokens: z.number().int().min(0).max(100000000).default(0),
    monthlyMicroUsd: z.number().int().min(0).max(10000000000).default(0),
    maxInputTokens: z.number().int().min(1).max(100000).default(10000),
    maxOutputTokens: z.number().int().min(1).max(10000).default(1000),
    inputMicroUsdPerToken: z.number().min(0).max(1000000).default(0),
    outputMicroUsdPerToken: z.number().min(0).max(1000000).default(0),
  })
  .strict()
export interface AnalysisAdapter {
  provider: string
  model: string
  // Must bound total text + image input tokens, apply the output cap, disable retries,
  // and use the AbortSignal. Keys/endpoints belong only in the server adapter.
  analyze(input: {
    prompt: string
    assetId: string
    task: 'colors' | 'alt-text'
    maxOutputTokens: number
    maxInputTokens: number
    signal: AbortSignal
  }): Promise<{ text: string; inputTokens: number; outputTokens: number }>
}
export async function analyzeImage(
  db: ReturnType<typeof getDb>,
  adapter: AnalysisAdapter | undefined,
  input: {
    actor: string
    prompt: string
    assetId: string
    task: 'colors' | 'alt-text'
    conversationId?: string
  },
) {
  const valid = z
    .object({
      actor: z.string().regex(/^[a-f\d]{64}$/),
      prompt: z.string().min(1).max(4000),
      assetId: z.uuid(),
      task: z.enum(['colors', 'alt-text']),
      conversationId: z.uuid().optional(),
    })
    .strict()
    .parse(input)
  const reserved = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(741924)`)
    const [session] = await tx
      .select()
      .from(ownerSessions)
      .where(
        and(
          eq(ownerSessions.tokenHash, valid.actor),
          gt(ownerSessions.expiresAt, new Date()),
        ),
      )
    if (!session) throw new Error('Owner session required.')
    const [asset] = await tx
      .select({ mime: archivedAssets.mimeType })
      .from(archivedAssets)
      .innerJoin(savedItems, eq(savedItems.id, archivedAssets.itemId))
      .where(
        and(eq(archivedAssets.id, valid.assetId), isNull(savedItems.deletedAt)),
      )
    if (!asset || !asset.mime.startsWith('image/'))
      throw new Error('Choose an archived image.')
    const [settings] = await tx.select().from(appSettings)
    const p = aiPolicyInput.parse(settings?.ai ?? {})
    if (
      !p.enabled ||
      !adapter ||
      adapter.provider !== p.provider ||
      adapter.model !== p.model
    )
      throw new Error(
        'AI is disabled or the server provider/model is not configured.',
      )
    // Reserve the configured worst-case request, including image tokens.
    const tokens = p.maxInputTokens + p.maxOutputTokens,
      cost = Math.ceil(
        p.maxInputTokens * p.inputMicroUsdPerToken +
          p.maxOutputTokens * p.outputMicroUsdPerToken,
      )
    if (!cost)
      throw new Error('Set explicit provider pricing before enabling AI.')
    const usage = await tx.execute(
      sql`select count(*)::int as requests,coalesce(sum(case when status='completed' then input_tokens+output_tokens else reserved_tokens end),0)::bigint as tokens,coalesce(sum(coalesce(actual_micro_usd,reserved_micro_usd)),0)::bigint as cost from ai_requests where created_at >= date_trunc('month',now() at time zone 'UTC') at time zone 'UTC'`,
    )
    const u = usage.rows[0] as {
      requests: number
      tokens: number
      cost: number
    }
    if (
      Number(u.requests) + 1 > p.monthlyRequests ||
      Number(u.tokens) + tokens > p.monthlyTokens ||
      Number(u.cost) + cost > p.monthlyMicroUsd
    )
      throw new Error('AI usage limit reached.')
    const [request] = await tx
      .insert(aiRequests)
      .values({
        actor: valid.actor,
        conversationId: valid.conversationId ?? randomUUID(),
        provider: p.provider,
        model: p.model,
        task: valid.task,
        status: 'reserved',
        reservedTokens: tokens,
        reservedMicroUsd: cost,
        prompt: JSON.stringify({
          prompt: valid.prompt,
          assetId: valid.assetId,
        }),
      })
      .returning()
    return { request, p }
  })
  let deadline: ReturnType<typeof setTimeout> | undefined
  try {
    const result = await Promise.race([
      adapter!.analyze({
        ...valid,
        maxOutputTokens: reserved.p.maxOutputTokens,
        maxInputTokens: reserved.p.maxInputTokens,
        signal: AbortSignal.timeout(60000),
      }),
      new Promise<never>((_, reject) => {
        deadline = setTimeout(
          () => reject(new Error('AI operation timed out')),
          60000,
        )
      }),
    ])
    const v = z
      .object({
        text: z.string().max(20000),
        inputTokens: z.number().int().min(0).max(reserved.p.maxInputTokens),
        outputTokens: z.number().int().min(0).max(reserved.p.maxOutputTokens),
      })
      .strict()
      .parse(result)
    const cost = Math.ceil(
      v.inputTokens * reserved.p.inputMicroUsdPerToken +
        v.outputTokens * reserved.p.outputMicroUsdPerToken,
    )
    await db
      .update(aiRequests)
      .set({
        status: 'completed',
        response: v.text,
        inputTokens: v.inputTokens,
        outputTokens: v.outputTokens,
        actualMicroUsd: cost,
      })
      .where(eq(aiRequests.id, reserved.request.id))
    return {
      ...v,
      requestId: reserved.request.id,
      conversationId: reserved.request.conversationId,
    }
  } catch {
    await db
      .update(aiRequests)
      .set({ status: 'failed' })
      .where(eq(aiRequests.id, reserved.request.id))
    throw new Error(
      'AI request failed; reserved usage retained until reconciled.',
    )
  } finally {
    clearTimeout(deadline)
  }
}
