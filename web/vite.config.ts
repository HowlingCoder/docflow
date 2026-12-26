import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { devEventGrid } from './dev-eventgrid'

const FUNCTIONS_HOST = 'http://localhost:7071'

export default defineConfig({
  plugins: [svelte(), tailwindcss(), devEventGrid(FUNCTIONS_HOST)],
  server: { proxy: { '/api': FUNCTIONS_HOST } },
})
