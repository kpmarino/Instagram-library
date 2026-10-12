import { postDelayInput, swatchDelayInput } from './pacing'
import { z } from 'zod'
import { capturePauseInput, defaultCapturePause } from './capture'
import { contrast } from '../colors/color'
export const preferencesInput = z
  .object({
    postDelay: postDelayInput.default(() => postDelayInput.parse({})),
    swatchDelay: swatchDelayInput.default(() => swatchDelayInput.parse({})),
    capturePauseMinutes: capturePauseInput.default(defaultCapturePause),
    mode: z.enum(['light', 'dark', 'system']).default('system'),
    palette: z.enum(['sage', 'sand', 'slate']).default('sage'),
    accent: z
      .string()
      .regex(/^#[a-f\d]{6}$/i)
      .default('#42665B'),
    background: z
      .string()
      .regex(/^#[a-f\d]{6}$/i)
      .default('#F4F6F2'),
    text: z
      .string()
      .regex(/^#[a-f\d]{6}$/i)
      .default('#27332E'),
    custom: z.boolean().default(false),
    largeText: z.boolean().default(false),
    reduceMotion: z.boolean().default(false),
    highContrast: z.boolean().default(false),
  })
  .strict()
  .refine(
    (x) =>
      !x.custom ||
      (contrast(x.background, x.text) >= 4.5 &&
        Math.max(
          contrast(x.accent, '#FFFFFF'),
          contrast(x.accent, '#17211D'),
        ) >= 4.5),
    {
      message:
        'Choose background/text and button colors with at least 4.5:1 contrast.',
    },
  )
export type Preferences = z.infer<typeof preferencesInput>
export const defaultPreferences = preferencesInput.parse({})
