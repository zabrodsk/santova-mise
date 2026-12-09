import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const target = process.env.API_TARGET ?? 'http://localhost:8787'

export default defineConfig({
  plugins: [react()],
  build: { chunkSizeWarningLimit: 2500 }, // mapbox-gl je ve vlastním lazy chunku
  server: {
    port: 5173,
    proxy: {
      '/api': target,
      '/og': target,
      // vstupy pro AI agenty a roboty obsluhuje server
      '/llms.txt': target,
      '/llms-full.txt': target,
      '/robots.txt': target,
      '/sitemap.xml': target,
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
