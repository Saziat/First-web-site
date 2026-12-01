import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The Express server (server/index.ts) runs Vite in middleware mode during development,
// so there is only one port and the same origin for /api and the /live WebSocket.
export default defineConfig({
  plugins: [react()],
})
