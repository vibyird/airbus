import { cloudflare } from '@cloudflare/vite-plugin'
import vue from '@vitejs/plugin-vue'
import path from 'node:path'
import type { Plugin } from 'vite'
import { defineConfig } from 'vite'
import vueDevTools from 'vite-plugin-vue-devtools'
import vuetify from 'vite-plugin-vuetify'

function string(extensions: string[]): Plugin {
  return {
    name: 'string-plugin',
    transform(code, id) {
      for (const extension of extensions) {
        if (id.endsWith(extension)) {
          return {
            code: `export default ${JSON.stringify(code)};`,
            map: { mappings: '' },
          }
        }
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
      '@server': path.resolve(import.meta.dirname, 'server'),
    },
  },
  plugins: [vue(), vuetify(), vueDevTools(), string(['.yaml', '.conf']), cloudflare()],
  build: {
    cssMinify: 'esbuild',
  },
})
