/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import { configDefaults } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    environment: 'jsdom',
    // node_modules is a link to node_modules.nosync (kept out of iCloud), which the default
    // exclude list misses, so Vitest would also run the tests shipped inside dependencies
    exclude: [...configDefaults.exclude, '**/node_modules.nosync/**'],
    setupFiles: './src/test/setup.ts',
  },
})
