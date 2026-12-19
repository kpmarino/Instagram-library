import { z } from 'zod'

const relatedLinkInput = z
  .object({
    url: z
      .string()
      .trim()
      .max(4096)
      .regex(/^https?:\/\//i, 'Use a URL starting with https:// or http://.')
      .pipe(z.url({ protocol: /^https?$/, error: 'Enter a valid web URL.' })),
    label: z.string().trim().max(100),
    showInQuickView: z.boolean(),
  })
  .strict()

export const relatedLinksInput = z
  .array(relatedLinkInput)
  .refine(
    (links) => links.filter((link) => link.showInQuickView).length <= 1,
    'Choose at most one link for Quick View.',
  )

export type RelatedLink = z.infer<typeof relatedLinkInput>
