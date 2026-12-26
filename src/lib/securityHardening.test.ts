import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

test('vercel.json defines SPA rewrites excluding static/SEO files and strict security headers', () => {
  const vercelPath = path.join(ROOT, 'vercel.json');
  assert.ok(fs.existsSync(vercelPath), 'vercel.json must exist');
  const config = JSON.parse(fs.readFileSync(vercelPath, 'utf8')) as {
    rewrites?: Array<{ source: string; destination: string }>;
    headers?: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
  };

  assert.ok(Array.isArray(config.rewrites) && config.rewrites.length > 0, 'vercel.json must define SPA fallback rewrite');
  const spaRewrite = config.rewrites[0];
  for (const excluded of ['api/', 'assets/', 'robots\\.txt', 'sitemap\\.xml', 'sw\\.js', 'precache-manifest\\.json']) {
    assert.ok(spaRewrite.source.includes(excluded), `SPA rewrite must exclude ${excluded}`);
  }

  const allHeaders = new Map<string, string>();
  for (const block of config.headers ?? []) {
    if (block.source === '/(.*)') {
      for (const h of block.headers) {
        allHeaders.set(h.key.toLowerCase(), h.value);
      }
    }
  }

  assert.ok(allHeaders.get('strict-transport-security')?.includes('max-age='), 'HSTS header required');
  assert.equal(allHeaders.get('x-content-type-options'), 'nosniff');
  assert.equal(allHeaders.get('x-frame-options'), 'DENY');
  assert.equal(allHeaders.get('referrer-policy'), 'strict-origin-when-cross-origin');
  assert.equal(allHeaders.get('cross-origin-opener-policy'), 'same-origin');
  assert.ok(allHeaders.get('permissions-policy')?.includes('camera=()'), 'Permissions-Policy required');

  const csp = allHeaders.get('content-security-policy') ?? '';
  assert.ok(csp.includes("default-src 'self'"), 'CSP must restrict default-src');
  assert.ok(csp.includes("script-src 'self'"), 'CSP script-src must restrict to self');
  assert.ok(csp.includes("frame-ancestors 'none'"), 'CSP must set frame-ancestors none');
  assert.equal(csp.includes('unsafe-eval'), false, 'CSP must never allow unsafe-eval');
  assert.equal(csp.includes("'unsafe-inline'") && /script-src[^;]*'unsafe-inline'/.test(csp), false, 'CSP script-src must never allow unsafe-inline');
});

test('service worker path sanitizer and manifest loader fail closed on missing, empty, or unsafe manifests', () => {
  const sw = fs.readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8');

  // Ensure the old fail-open condition never returns
  assert.equal(/\(!manifest\.ok\s*\|\|/.test(sw), false, 'SW must not fail open when manifest.ok is false');
  assert.ok(sw.includes("if (!res.ok) return { ok: false, urls: [], reason: `manifest-http-${res.status}` }"));
  assert.ok(sw.includes("if (!hasJs || !hasCss)"));
  assert.ok(sw.includes("if (url.startsWith('/api/') || url === '/api') return false;"));
  assert.ok(sw.includes("if (url.includes('..') || url.includes('\\\\')) return false;"));
  assert.ok(sw.includes("if (!url.startsWith('/') || url.startsWith('//')) return false;"));
});

test('index.html exposes valid JSON-LD, canonical URL, crawlable static landing fallback, and robots/sitemap alignment', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(html.includes('rel="canonical" href="https://stryven.vercel.app/"'), 'Canonical URL required');
  assert.ok(html.includes('<title>STRYVEN — Your Personal Hunter Operating System</title>'), 'Consistent HTML title required');

  // Every JSON-LD script must parse cleanly as JSON
  const ldMatches = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  assert.ok(ldMatches.length > 0, 'At least one JSON-LD block is required');
  for (const m of ldMatches) {
    const parsed = JSON.parse(m[1]) as Record<string, unknown>;
    assert.equal(parsed['@context'], 'https://schema.org');
  }

  // Static crawlable fallback inside #root
  const rootMatch = html.match(/<div id="root">([\s\S]*?)<\/div>\s*<noscript>/i);
  assert.ok(rootMatch, 'Could not locate #root fallback markup');
  assert.ok(/<h1[\s>]/i.test(rootMatch[1]), 'Static landing fallback must contain an <h1>');
  assert.ok(/<h2[\s>]/i.test(rootMatch[1]), 'Static landing fallback must contain an <h2>');
  assert.ok(rootMatch[1].includes('THE RULES'), 'Static fallback should mention THE RULES');

  // robots.txt & sitemap.xml
  const robots = fs.readFileSync(path.join(ROOT, 'public', 'robots.txt'), 'utf8');
  assert.ok(robots.includes('Allow: /'));
  assert.ok(robots.includes('Sitemap: https://stryven.vercel.app/sitemap.xml'));

  const sitemap = fs.readFileSync(path.join(ROOT, 'public', 'sitemap.xml'), 'utf8');
  assert.ok(sitemap.includes('<loc>https://stryven.vercel.app/</loc>'));
  assert.ok(sitemap.includes('STRYVEN — Your Personal Hunter Operating System'));
});

test('Settings restore UI avoids warm amber/yellow/emerald accents', () => {
  const settings = fs.readFileSync(path.join(ROOT, 'src', 'views', 'Settings.tsx'), 'utf8');
  assert.equal(/\b(?:amber|yellow|emerald)-\d{2,3}\b/.test(settings), false, 'Settings.tsx must adhere to Dark Hunter OS palette');
});
