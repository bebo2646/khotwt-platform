import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'
import fs from 'fs'
import crypto from 'crypto'

function stampServiceWorkerVersion(): Plugin {
  return {
    name: 'stamp-sw-build-version',
    apply: 'build',
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist')
      const swPath = path.join(distDir, 'sw.js')
      const indexPath = path.join(distDir, 'index.html')
      if (!fs.existsSync(swPath)) return

      const indexContent = fs.existsSync(indexPath) ? fs.readFileSync(indexPath, 'utf8') : String(Date.now())
      const contentHash = crypto.createHash('sha256').update(indexContent).digest('hex').slice(0, 10)
      const commitSha = (process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || '').slice(0, 7)
      const version = commitSha ? `${commitSha}-${contentHash}` : `b-${contentHash}`

      const rawSw = fs.readFileSync(swPath, 'utf8')
      const stamped = rawSw.replace(/__SW_BUILD_VERSION__/g, version)
      fs.writeFileSync(swPath, stamped, 'utf8')
      console.log(`[SW] Stamped dist/sw.js cache version -> khotwatok-cache-${version}`)
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), stampServiceWorkerVersion()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    modulePreload: {
      resolveDependencies: (_filename, deps) => {
        // Only preload essential chunks on initial entry, defer vendor-framer and vendor-recharts
        return deps.filter(dep => !dep.includes('vendor-framer') && !dep.includes('vendor-recharts'));
      }
    },
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (
              id.includes('/react/') ||
              id.includes('\\react\\') ||
              id.includes('/react-dom/') ||
              id.includes('\\react-dom\\') ||
              id.includes('/react-router/') ||
              id.includes('\\react-router\\') ||
              id.includes('/react-router-dom/') ||
              id.includes('\\react-router-dom\\') ||
              id.includes('/scheduler/') ||
              id.includes('\\scheduler\\')
            ) {
              return 'vendor-react';
            }
            if (id.includes('recharts')) {
              return 'vendor-recharts';
            }
            if (id.includes('framer-motion')) {
              return 'vendor-framer';
            }
            if (id.includes('lucide-react')) {
              return 'vendor-icons';
            }
          }
        }
      }
    }
  }
})
