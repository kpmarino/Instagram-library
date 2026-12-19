import { CaptureDebugLog } from './capture-debug-log'
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card'
import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
type AdminData = {
  featurePolicy?: { flags: { debugTools: boolean } }
  captureTraces?: { id: string; createdAt: string; detail: string | null }[]
  captureQueue?: {
    control: { paused: number | boolean; stopReason?: string | null }
    jobs: { id: string; status: string }[]
  }
  traffic: { kind: string; count: number }[]
  usage: {
    requests: number
    inputTokens: number
    outputTokens: number
    cost: number
  }[]
  events: {
    id: string
    kind: string
    createdAt: string
    detail: string | null
  }[]
  requests: {
    id: string
    provider: string
    model: string
    status: string
    inputTokens: number | null
    outputTokens: number | null
    actualMicroUsd: number | null
    reservedMicroUsd: number
    conversationId: string
    prompt: string | null
    response: string | null
  }[]
}
export function AdminOverview({ data }: { data: AdminData }) {
  const count = (kind: string) =>
      data.traffic.find((x) => x.kind === kind)?.count ?? 0,
    usage = data.usage[0]
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div className="grid gap-3 sm:grid-cols-2">
        <Card size="sm">
          <CardHeader>
            <CardDescription>Successful logins</CardDescription>
            <CardTitle>{count('login_success')}</CardTitle>
          </CardHeader>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardDescription>Failed / throttled logins</CardDescription>
            <CardTitle>
              {count('login_failed')} / {count('login_throttled')}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardDescription>Authenticated library views</CardDescription>
            <CardTitle>{count('library_view')}</CardTitle>
          </CardHeader>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardDescription>AI charged / reserved cost</CardDescription>
            <CardTitle>
              ${(Number(usage?.cost ?? 0) / 1000000).toFixed(4)}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>
      {data.featurePolicy?.flags.debugTools !== false && (
        <CaptureDebugLog initial={data} />
      )}
      <section aria-label="AI usage">
        <h3 className="mb-3 font-medium">AI usage & conversations</h3>
        <p className="mb-3 text-sm text-muted-foreground">
          {usage?.requests ?? 0} requests · {usage?.inputTokens ?? 0} input
          tokens · {usage?.outputTokens ?? 0} output tokens
        </p>
        {data.requests.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Provider / model</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Tokens</TableHead>
                <TableHead>Cost / reserved</TableHead>
                <TableHead>Conversation</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.requests.map((x) => (
                <TableRow key={x.id}>
                  <TableCell>
                    {x.provider}
                    <br />
                    <span className="text-muted-foreground">{x.model}</span>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{x.status}</Badge>
                  </TableCell>
                  <TableCell>
                    {x.inputTokens ?? '—'} / {x.outputTokens ?? '—'}
                  </TableCell>
                  <TableCell>
                    $
                    {(
                      Number(x.actualMicroUsd ?? x.reservedMicroUsd) / 1000000
                    ).toFixed(4)}
                  </TableCell>
                  <TableCell>
                    <details>
                      <summary className="cursor-pointer">
                        {x.conversationId.slice(0, 8)}
                      </summary>
                      <p className="mt-2 max-w-64 break-words whitespace-pre-wrap">
                        {x.prompt}
                      </p>
                      <p className="mt-2 max-w-64 break-words whitespace-pre-wrap">
                        {x.response || 'No completed response'}
                      </p>
                    </details>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <p className="text-sm text-muted-foreground">
            No AI requests yet. External AI remains disabled until a provider is
            configured.
          </p>
        )}
      </section>
      <section aria-label="Recent login and operation audit">
        <h3 className="mb-3 font-medium">Recent login & operation audit</h3>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Time</TableHead>
              <TableHead>Event</TableHead>
              <TableHead>Details</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.events.map((x) => (
              <TableRow key={x.id}>
                <TableCell className="whitespace-nowrap">
                  {new Date(x.createdAt).toLocaleString()}
                </TableCell>
                <TableCell>{x.kind.replaceAll('_', ' ')}</TableCell>
                <TableCell className="break-words">{x.detail || '—'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
      <p className="text-sm text-muted-foreground">
        Counts cover this installation. Library views are not unique visitors;
        no third-party tracking scripts are installed. Access is restricted to
        the authenticated owner.
      </p>
    </div>
  )
}
