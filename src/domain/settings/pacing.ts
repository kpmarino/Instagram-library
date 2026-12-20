import { z } from 'zod'
const fields = {
  seconds: z.number().int().min(1).max(3600).default(30),
  minSeconds: z.number().int().min(1).max(3600).default(10),
  maxSeconds: z.number().int().min(1).max(3600).default(60),
}
export const postDelayInput = z
  .object({ mode: z.enum(['fixed', 'random']).default('fixed'), ...fields })
  .strict()
  .refine((x) => x.minSeconds <= x.maxSeconds, {
    message: 'Minimum pause must not exceed maximum pause.',
  })
export const swatchDelayInput = z
  .object({
    mode: z.enum(['fixed', 'random', 'off']).default('fixed'),
    ...fields,
    seconds: fields.seconds.default(2),
  })
  .strict()
  .refine((x) => x.minSeconds <= x.maxSeconds, {
    message: 'Minimum pause must not exceed maximum pause.',
  })
export type Delay = {
  mode: 'fixed' | 'random' | 'off'
  seconds: number
  minSeconds: number
  maxSeconds: number
}
export function delaySeconds(value: Delay, random = Math.random) {
  if (value.mode === 'off') return 0
  if (value.mode === 'fixed') return value.seconds
  return Math.min(
    value.maxSeconds,
    value.minSeconds +
      Math.floor(random() * (value.maxSeconds - value.minSeconds + 1)),
  )
}
