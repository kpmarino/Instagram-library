export function pageNumbers(
  current: number,
  total: number,
): (number | 'ellipsis')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const visible = new Set([1, total, current - 1, current, current + 1])
  if (current <= 3) {
    visible.add(2)
    visible.add(3)
    visible.add(4)
  }
  if (current >= total - 2) {
    visible.add(total - 1)
    visible.add(total - 2)
    visible.add(total - 3)
  }
  const pages = [...visible]
    .filter((p) => p >= 1 && p <= total)
    .sort((a, b) => a - b)
  const result: (number | 'ellipsis')[] = []
  pages.forEach((p, i) => {
    if (i && p - pages[i - 1] > 1) result.push('ellipsis')
    result.push(p)
  })
  return result
}
