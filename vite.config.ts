import path from 'path';
import { randomUUID } from 'node:crypto';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { serveTenantManifest } from './pwa/manifest.mjs';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const buildId = randomUUID();
  const versionPlugin = {
    name: 'app-version',
    configureServer(server: { middlewares: { use: (path: string, handler: any) => void } }) {
      server.middlewares.use('/app-version.json', (_req: any, res: any) => {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify({ version: buildId }));
      });
    },
    generateBundle(this: { emitFile: (file: any) => void }) {
      this.emitFile({ type: 'asset', fileName: 'app-version.json', source: JSON.stringify({ version: buildId }) });
    }
  };
  const manifestMiddleware = (server: { middlewares: { use: (path: string, handler: any) => void } }) => {
    server.middlewares.use('/api/pwa-manifest', (req: any, res: any) =>
      serveTenantManifest(req, res, env.VITE_SUPABASE_URL || env.SUPABASE_URL));
  };
  return {
    server: {
      port: 3002,
      host: '0.0.0.0',
    },
    plugins: [react(), versionPlugin, {
      name: 'tenant-pwa-manifest',
      configureServer: manifestMiddleware,
      configurePreviewServer: manifestMiddleware
    }],
    define: {
      'import.meta.env.VITE_APP_BUILD_ID': JSON.stringify(buildId),
      'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY),
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY)
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      }
    }
  };
});
