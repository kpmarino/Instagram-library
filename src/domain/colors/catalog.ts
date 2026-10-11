import { parseColor } from './color'
export type SwatchInput = {
  brand: string
  name: string
  color: string
  productUrl?: string | null
  imageItemId?: string | null
  source?: string
}
export function parseSwatchList(text: string): SwatchInput[] {
  if (text.length > 20000) throw new Error('Use at most 20,000 characters.')
  let rows: SwatchInput[]
  if (text.trim().startsWith('[')) rows = JSON.parse(text)
  else
    rows = text
      .split(/\r?\n/)
      .filter((x) => x.trim())
      .map((line, i) => {
        const parts = line.split('|').map((x) => x.trim())
        if (parts.length === 1) {
          parseColor(parts[0])
          return { brand: '', name: `Swatch ${i + 1}`, color: parts[0] }
        }
        if (parts.length < 3 || parts.length > 4)
          throw new Error(
            `Line ${i + 1}: use Brand | Product | Color | optional URL.`,
          )
        return {
          brand: parts[0],
          name: parts[1],
          color: parts[2],
          productUrl: parts[3] || null,
        }
      })
  if (!Array.isArray(rows) || !rows.length || rows.length > 100)
    throw new Error('Import 1–100 colors per list.')
  rows.forEach((x) => parseColor(x.color))
  return rows
}
