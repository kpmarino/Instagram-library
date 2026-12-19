import { readFile, writeFile, chmod } from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
const content = await readFile('.env', 'utf8')
const defaults = {
  MEDIA_S3_ENDPOINT: 'http://127.0.0.1:8333',
  MEDIA_S3_BUCKET: 'library-media',
  MEDIA_S3_REGION: 'us-east-1',
  MEDIA_S3_ACCESS_KEY_ID: randomBytes(16).toString('hex'),
  MEDIA_S3_SECRET_ACCESS_KEY: randomBytes(32).toString('hex'),
}
let updated = content
for (const [key, value] of Object.entries(defaults)) {
  const line = new RegExp(`^${key}=(.*)$`, 'm')
  const match = updated.match(line)
  if (!match) updated += `\n${key}=${value}\n`
  else if (!match[1].trim()) updated = updated.replace(line, `${key}=${value}`)
}
if (updated !== content) await writeFile('.env', updated, { mode: 0o600 })
await chmod('.env', 0o600)
console.log(
  'Media configuration ready; nonempty settings preserved. No credentials printed.',
)
