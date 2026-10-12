import { z } from 'zod'
export const capturePausePresets = [10, 20, 30] as const
export const capturePauseInput = z.number().int().min(10).max(1440)
export const defaultCapturePause = 20
