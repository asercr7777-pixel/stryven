import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

function parseUrlSafe(raw: string): URL | null {
  try {
    return raw ? new URL(raw) : null;
  } catch {
    return null;
  }
}

function stryvenPrecacheManifest() {
  return {
    name: 'stryven-precache-manifest',
    apply: 'build' as const,
    generateBundle(_options: unknown, bundle: Record<string, { fileName: string }>) {
      const urls = Object.values(bundle)
        .map((item) => `/${item.fileName}`)
        .filter((file) => /\.(js|css|webp|png|jpg|jpeg|svg|woff2?)$/i.test(file))
        .sort();
      this.emitFile({
        type: 'asset',
        fileName: 'precache-manifest.json',
        source: JSON.stringify({ generatedAt: new Date().toISOString(), urls }, null, 2),
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const rawSupabaseUrl = process.env.VITE_SUPABASE_URL || env.VITE_SUPABASE_URL || '';
  const supabaseUrl = rawSupabaseUrl.trim().replace(/\/+$/, '').replace(/\/rest\/v1\/?$/i, '');
  const supabaseKey = (process.env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || '').trim();

  const appUrlRaw = (process.env.APP_URL || env.APP_URL || '').trim();
  const appUrl = parseUrlSafe(appUrlRaw);
  const isHttpsProxy = appUrl?.protocol === 'https:';
  const ngAllowedHosts = (process.env.NG_ALLOWED_HOSTS || env.NG_ALLOWED_HOSTS || '')
    .split(',')
    .map((h) => h.trim())
    .filter(Boolean);
  const allowedHosts = Array.from(
    new Set([
      'localhost',
      '127.0.0.1',
      ...(appUrl?.hostname ? [appUrl.hostname] : []),
      ...ngAllowedHosts,
    ]),
  );

  return {
    plugins: [react(), stryvenPrecacheManifest()],
    server: {
      port: 3000,
      host: '0.0.0.0',
      strictPort: true,
      allowedHosts,
      hmr: process.env.DISABLE_HMR === 'true' || isHttpsProxy ? false : true,
    },
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(supabaseUrl),
      'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(supabaseKey),
    },
    build: {
      target: 'es2020',
      sourcemap: false,
      minify: 'esbuild',
      chunkSizeWarningLimit: 700,
      rollupOptions: {
        output: {
          manualChunks: {
            react: ['react', 'react-dom'],
            icons: ['lucide-react'],
            supabase: ['@supabase/supabase-js'],
          },
        },
      },
    },
  };
});
