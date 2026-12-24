import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'

// The shared content seed lives one level up so the backend can use the same file.
const sharedDir = fileURLToPath(new URL('../shared', import.meta.url))
const rootDir = fileURLToPath(new URL('..', import.meta.url))

export default defineConfig(({ mode }) => {
  // The single project .env lives at the repo root; only VITE_* values ever reach the browser bundle.
  const env = loadEnv(mode, rootDir, '')
  const devApi = env.DEV_API_PROXY || 'http://127.0.0.1:8000'

  return {
    plugins: [react()],
    envDir: rootDir,
    resolve: {
      alias: { '@shared': sharedDir },
    },
    server: {
      port: 5173,
      fs: { allow: ['..'] },
      // In development, /api is proxied to the local FastAPI server.
      proxy: { '/api': { target: devApi, changeOrigin: true } },
    },
    preview: { port: 4173 },
    build: {
      target: 'es2022',
      sourcemap: false,
      // three.js + R3F form one ~1.2 MB (≈340 kB gzip) chunk that only loads with the 3D world.
      chunkSizeWarningLimit: 1400,
    },
  }
})
