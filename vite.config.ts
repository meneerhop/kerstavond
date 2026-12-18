import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base './' zodat de site ook werkt op GitHub Pages (https://<naam>.github.io/<repo>/)
export default defineConfig({
  plugins: [react()],
  base: './',
})
