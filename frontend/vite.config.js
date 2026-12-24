import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'

const demoTarget = process.env.DEMO_API_TARGET
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '127.0.0.1',
    port: 5179,
    strictPort: true,
    ...(demoTarget ? {
      proxy: {
        '^/demo-api/': {
          target: demoTarget,
          changeOrigin: true,
          cookiePathRewrite: { '/auth': '/demo-api/auth' },
          rewrite: path => path.replace(/^\/demo-api/, ''),
        },
      },
    } : {}),
  },
  ...(demoTarget ? {
    cacheDir: '.vite-presentation-cache',
  } : {}),
})
