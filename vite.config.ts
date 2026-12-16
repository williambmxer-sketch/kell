import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { serveTenantManifest } from './pwa/manifest.mjs';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const manifestMiddleware = (server: { middlewares: { use: (path: string, handler: any) => void } }) => {
    server.middlewares.use('/api/pwa-manifest', (req: any, res: any) =>
      serveTenantManifest(req, res, env.VITE_SUPABASE_URL || env.SUPABASE_URL));
  };
  return {
    server: {
      port: 3002,
      host: '0.0.0.0',
    },
    plugins: [react(), {
      name: 'tenant-pwa-manifest',
      configureServer: manifestMiddleware,
      configurePreviewServer: manifestMiddleware
    }],
    define: {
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
