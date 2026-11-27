import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { offlineBuild } from './offlineBuild'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'BACKEND_')
  return {
    resolve: { alias: { '@': new URL('./src', import.meta.url).pathname } },
    plugins: [react(), tailwindcss(), offlineBuild()],
    build: {
      rollupOptions: {
        output: {
          manualChunks: (id) => {
            if (id.includes('/@firebase/auth/')) return 'firebase-auth'
            if (id.includes('/@firebase/ai/')) return 'firebase-ai'
            return undefined
          },
        },
      },
    },
    server: { proxy: { '/api': env.BACKEND_ORIGIN || 'http://127.0.0.1:8000' } },
  }
})
