import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const target = 'http://localhost:8787'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': target,
      '/og': target,
      // /i/:code: Markdown pro boty obsluhuje server, prohlížeč (Accept: text/html) dostane SPA.
      '/i': {
        target,
        bypass: (req) => {
          const wantsMd = req.url?.includes('format=md')
          if (!wantsMd && req.headers.accept?.includes('text/html')) return '/index.html'
        },
      },
    },
  },
})
