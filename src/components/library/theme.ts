import type { Preferences } from '@/domain/settings/preferences'
import { contrast } from '@/domain/colors/color'
const palettes = {
  sage: ['#F4F6F2', '#27332E', '#42665B'],
  sand: ['#FAF6EE', '#3E352C', '#765B40'],
  slate: ['#F2F5F8', '#293541', '#4B6178'],
}
export function applyPreferences(p: Preferences) {
  const root = document.documentElement
  const media = matchMedia('(prefers-color-scheme: dark)')
  const dark = p.mode === 'dark' || (p.mode === 'system' && media.matches)
  root.classList.toggle('dark', dark)
  root.dataset.palette = p.palette
  root.dataset.largeText = String(p.largeText)
  root.dataset.reduceMotion = String(p.reduceMotion)
  root.dataset.highContrast = String(p.highContrast)
  ;[
    'background',
    'foreground',
    'card',
    'card-foreground',
    'popover',
    'popover-foreground',
    'primary',
    'primary-foreground',
  ].forEach((x) => root.style.removeProperty(`--${x}`))
  const colors = p.custom
    ? [p.background, p.text, p.accent]
    : palettes[p.palette]
  if (!dark) {
    root.style.setProperty('--background', colors[0])
    root.style.setProperty('--foreground', colors[1])
    root.style.setProperty('--primary', colors[2])
    root.style.setProperty(
      '--primary-foreground',
      contrast(colors[2], '#FFFFFF') >= 4.5 ? '#FFFFFF' : '#17211D',
    )
    if (p.custom) {
      for (const x of ['card', 'popover'])
        root.style.setProperty(`--${x}`, colors[0])
      for (const x of ['card-foreground', 'popover-foreground'])
        root.style.setProperty(`--${x}`, colors[1])
    }
  }
}
