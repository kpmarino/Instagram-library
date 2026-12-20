import { Badge } from '@/components/ui/badge'

export function BuildBranch() {
  const branch = import.meta.env.VITE_LIBRARY_BRANCH
  if (!branch) return null

  return (
    <Badge variant="outline" className="max-w-full min-w-0" title={branch}>
      <span className="truncate">Branch: {branch}</span>
    </Badge>
  )
}
