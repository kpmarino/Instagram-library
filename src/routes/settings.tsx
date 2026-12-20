import { createFileRoute } from '@tanstack/react-router'
import { SettingsPage } from '../components/library/settings-panel'
const sections = [
  'appearance',
  'accessibility',
  'capture',
  'activity',
  'colors',
  'account',
  'admin',
  'ai',
  'trash',
] as const
export const Route = createFileRoute('/settings')({
  validateSearch: (search: Record<string, unknown>) => ({
    section: sections.includes(search.section as (typeof sections)[number])
      ? (search.section as (typeof sections)[number])
      : ('appearance' as const),
  }),
  component: SettingsPage,
})
