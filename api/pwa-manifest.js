import { serveTenantManifest } from '../pwa/manifest.mjs';

export default function handler(req, res) {
  serveTenantManifest(req, res, process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL);
}
