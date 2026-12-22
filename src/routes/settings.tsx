import { z } from 'zod'
import { createFileRoute } from '@tanstack/react-router'
import { SettingsPage } from '../components/library/settings-panel'
const sections = [
  'metadata',
  'collection-general',
  'collection-types',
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
    ...(search.collectionId === undefined
      ? {}
      : { collectionId: z.uuid().parse(search.collectionId) }),
    ...(search.collectionTypeId === undefined
      ? {}
      : { collectionTypeId: z.uuid().parse(search.collectionTypeId) }),
    section: sections.includes(search.section as (typeof sections)[number])
      ? (search.section as (typeof sections)[number])
      : ('appearance' as const),
  }),
  component: SettingsPage,
})
