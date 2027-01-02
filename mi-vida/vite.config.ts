import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// El perfil personal (perfil/perfil.local.json) no se versiona y solo entra en el modo "privado".
export default defineConfig(({ mode }) => {
  const r = (p: string) => fileURLToPath(new URL(p, import.meta.url))
  const local = r('./perfil/perfil.local.json')
  if (mode === 'privado' && !existsSync(local)) throw new Error('Falta perfil/perfil.local.json')
  return {
    base: './',
    plugins: [react(), tailwind()],
    resolve: { alias: { '@perfil': mode === 'privado' ? local : r('./perfil/perfil.ejemplo.json') } },
    build: { outDir: mode === 'privado' ? 'dist-privado' : 'dist', chunkSizeWarningLimit: 900 },
    server: { proxy: { '/api': 'http://localhost:8787' } },
  }
})
