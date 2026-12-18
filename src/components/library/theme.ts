import { applyAppearance, appearanceCacheKey } from './appearance-bootstrap'
import type { Preferences } from '@/domain/settings/preferences'
import { contrast } from '@/domain/colors/color'
const palettes = {
  sage: ['#F4F6F2', '#27332E', '#42665B'],
  sand: ['#FAF6EE', '#3E352C', '#765B40'],
  slate: ['#F2F5F8', '#293541', '#4B6178'],
}
export function applyPreferences(p: Preferences, persist = false) {
  const colors = p.custom
    ? [p.background, p.text, p.accent]
    : palettes[p.palette]
  const lightStyles: Record<string, string> = {
    background: colors[0],
    foreground: colors[1],
    primary: colors[2],
    'primary-foreground':
      contrast(colors[2], '#FFFFFF') >= 4.5 ? '#FFFFFF' : '#17211D',
  }
  if (p.custom) {
    for (const token of ['card', 'popover']) lightStyles[token] = colors[0]
    for (const token of ['card-foreground', 'popover-foreground'])
      lightStyles[token] = colors[1]
  }
  const snapshot = {
    mode: p.mode,
    palette: p.palette,
    largeText: p.largeText,
    reduceMotion: p.reduceMotion,
    highContrast: p.highContrast,
    lightStyles,
  }
  applyAppearance(snapshot)
  if (persist) {
    try {
      localStorage.setItem(appearanceCacheKey, JSON.stringify(snapshot))
    } catch {
      /* Appearance still applies when storage is unavailable. */
    }
  }
}
