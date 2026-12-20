import { defineConfig } from 'vite'
import path from 'node:path'
import fs from 'node:fs'
import electron from 'vite-plugin-electron'
import renderer from 'vite-plugin-electron-renderer'
import react from '@vitejs/plugin-react'

export default defineConfig({
  assetsInclude: ['**/*.glb', '**/*.gltf'],
  plugins: [
    // Copy src/assets to dist/assets after build, serve in dev
    {
      name: 'copy-assets',
      configureServer(server) {
        server.middlewares.use('/assets', (req: any, res: any, next) => {
          const filePath = path.join(__dirname, 'src', 'assets', req.url);
          if (fs.existsSync(filePath)) {
            const ext = path.extname(filePath).toLowerCase();
            const mime: Record<string, string> = { '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg' };
            res.setHeader('Content-Type', mime[ext] || 'application/octet-stream');
            res.end(fs.readFileSync(filePath));
          } else {
            next();
          }
        });
      },
      closeBundle() {
        const src = path.join(__dirname, 'src', 'assets');
        const dest = path.join(__dirname, 'dist', 'assets');
        if (fs.existsSync(src)) {
          fs.cpSync(src, dest, { recursive: true, force: true });
        }
      }
    },
    react(),
    electron([
      {
        // Main-process entry point of the Electron App.
        entry: 'electron/main.ts',
        vite: {
          resolve: {
            conditions: ['node'],
            mainFields: ['module', 'jsnext:main', 'jsnext']
          },
          build: {
            rollupOptions: {
              external: [],
              output: {
                inlineDynamicImports: true
              }
            }
          }
        }
      },
      {
        entry: 'electron/preload.ts',
        onstart(options) {
          // Notify the Renderer-Process to reload the page when the Preload-Script build is complete, 
          // instead of restarting the entire Electron App.
          options.reload()
        },
      },
    ]),
    renderer(),
  ],
  server: {
    watch: {
      ignored: ['**/build-dir/**', '**/.flatpak-builder/**'],
    },
  },
})
