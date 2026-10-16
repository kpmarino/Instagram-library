// Explicit worker waits are at least one second. Source restriction stops are
// independent of these delays and never trigger automatic retries.
export const captureTiming = {
  pollMs: 1000,
  imageStableMs: 1000,
  terminalStableMs: 2000,
  navigationMinMs: 6000,
  navigationMaxMs: 10000,
  mediaGapMs: 1000,
  slideTimeoutMs: 10000,
  walkTimeoutMs: 8 * 60000,
  operationTimeoutMs: 10 * 60000,
} as const
