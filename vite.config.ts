import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const ngrokHost = process.env.NGROK_HOST
const useNgrokHmr = process.env.NGROK === '1' || !!ngrokHost

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    strictPort: true,
    allowedHosts: true,
    ...(useNgrokHmr
      ? {
          hmr: {
            ...(ngrokHost ? { host: ngrokHost } : {}),
            clientPort: 443,
            protocol: 'wss',
          },
        }
      : {}),
  },
  preview: {
    host: true,
    port: 5173,
    strictPort: true,
  },
})
