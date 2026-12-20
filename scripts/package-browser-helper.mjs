import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../', import.meta.url)),
  output = `${root}public/browser-helper.zip`
mkdirSync(`${root}public`, { recursive: true })
rmSync(output, { force: true })
execFileSync(
  'zip',
  [
    '-q',
    output,
    'manifest.json',
    'popup.html',
    'popup.css',
    'popup.js',
    'dom.js',
    'capture-core.js',
  ],
  { cwd: `${root}extensions/instagram-capture` },
)
console.log('Packaged user-invoked browser helper at public/browser-helper.zip')
