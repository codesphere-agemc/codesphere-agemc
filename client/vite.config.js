import { execSync } from 'node:child_process'
import process from 'node:process'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The commit this build came from: Vercel sets VERCEL_GIT_COMMIT_SHA, local
// builds ask git. Used by version.json below.
function buildCommit() {
  if (process.env.VERCEL_GIT_COMMIT_SHA) return process.env.VERCEL_GIT_COMMIT_SHA
  try {
    return execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return 'unknown'
  }
}

// Publishes /version.json so the deploy check workflow
// (.github/workflows/deploy-check.yml) can tell which commit is live.
function versionFile() {
  return {
    name: 'codesphere-version-file',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ commit: buildCommit(), builtAt: new Date().toISOString() }),
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), versionFile()],
})
