import { execFileSync, spawn } from 'node:child_process'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'

function devCaptureWorker(): Plugin {
  return {
    name: 'library-dev-capture-worker',
    apply: 'serve',
    configureServer({ httpServer, config }) {
      if (
        process.env.npm_lifecycle_event !== 'dev' ||
        !process.env.DATABASE_URL
      )
        return

      httpServer?.once('listening', () => {
        const worker = spawn(
          process.execPath,
          ['--import', 'tsx', 'scripts/capture-worker.ts'],
          { stdio: 'inherit' },
        )
        const stop = () => worker.kill('SIGTERM')
        process.once('exit', stop)
        worker.once('exit', (code) => {
          process.off('exit', stop)
          if (code)
            config.logger.warn(
              'The capture worker stopped. Check the error above, then restart it with npm run capture:worker.',
            )
        })
        worker.once('error', (error) => {
          process.off('exit', stop)
          config.logger.warn(
            `Unable to start the capture worker: ${error.message}`,
          )
        })
        worker.unref()
      })
    },
  }
}

function buildBranch() {
  try {
    return (
      execFileSync('git', ['branch', '--show-current'], {
        cwd: fileURLToPath(new URL('.', import.meta.url)),
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim() ||
      process.env.GITHUB_HEAD_REF ||
      process.env.GITHUB_REF_NAME ||
      'Detached HEAD'
    )
  } catch {
    return process.env.GITHUB_HEAD_REF || process.env.GITHUB_REF_NAME
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  for (const key of [
    'DATABASE_URL',
    'INGESTION_API_TOKEN',
    'OWNER_PASSWORD_HASH',
  ]) {
    if (process.env[key] === undefined && env[key]) process.env[key] = env[key]
  }
  return {
    define: {
      'import.meta.env.VITE_LIBRARY_BRANCH': JSON.stringify(
        buildBranch() ?? '',
      ),
    },
    server: { port: 3000, host: '127.0.0.1' },
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    // The root links the complete stylesheet directly, before hydration.
    // Avoid a second development-only stylesheet and its hydration handoff.
    plugins: [
      tailwindcss(),
      tanstackStart({ dev: { ssrStyles: { enabled: false } } }),
      react(),
      devCaptureWorker(),
    ],
  }
})
