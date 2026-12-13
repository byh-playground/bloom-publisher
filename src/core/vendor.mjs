import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { safeSourcePath } from './config.mjs';

const cdn = 'cdn.jsdelivr.net';
const importMapRe = /<script\b([^>]*\btype\s*=\s*["']importmap["'][^>]*)>([\s\S]*?)<\/script\s*>/i;
const codeImportsRe = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)["'](\.{1,2}\/[^"']+)["']/g;

function vendorPath(urlText) {
  const u = new URL(urlText);
  if (u.protocol !== 'https:' || u.hostname !== cdn || u.username || u.password || u.search || u.hash) {
    throw Error(`Unsupported CDN dependency: ${urlText}`);
  }
  const parts = decodeURIComponent(u.pathname).slice(1).split('/');
  if (!parts.length || parts.some(p => !p || p === '.' || p === '..' || p.includes('\\'))) {
    throw Error(`Unsafe CDN dependency: ${urlText}`);
  }
  return 'vendor/' + parts.join('/');
}

export async function vendorJsdelivrImportMap({ root, staging, lockFile, fetchImpl = fetch }) {
  const htmlPath = path.join(staging, 'index.html');
  let html = fs.readFileSync(htmlPath, 'utf8');
  const match = html.match(importMapRe);
  if (!match) throw Error('index.html: import map is required for jsdelivr-importmap vendoring');
  const map = JSON.parse(match[2]);
  const pinned = new Map();
  if (lockFile) {
    const lock = JSON.parse(fs.readFileSync(safeSourcePath(root, lockFile), 'utf8'));
    for (const entry of Object.values(lock.modules ?? {})) {
      if (entry.url && entry.sha256) pinned.set(entry.url, entry.sha256);
    }
  }
  const visited = new Map();
  const warnings = [];
  const download = async url => {
    if (visited.has(url)) return visited.get(url);
    const local = vendorPath(url);
    visited.set(url, local);
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(60_000) });
    if (!response.ok) throw Error(`Could not vendor ${url}: HTTP ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    const actual = crypto.createHash('sha256').update(bytes).digest('hex');
    if (pinned.has(url) && pinned.get(url) !== actual) throw Error(`Integrity mismatch: ${url}`);
    if (!pinned.has(url)) warnings.push(`Unpinned CDN dependency: ${url}`);
    const target = path.join(staging, local);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, bytes);
    const text = bytes.toString('utf8');
    const source = text.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, specifier] of source.matchAll(codeImportsRe)) {
      await download(new URL(specifier, url).href);
    }
    if (/https:\/\/cdn\.jsdelivr\.net\//.test(text)) throw Error(`Unhandled CDN URL inside module: ${url}`);
    return './' + local;
  };
  for (const [name, url] of Object.entries(map.imports ?? {})) {
    if (typeof url === 'string' && url.startsWith(`https://${cdn}/`)) {
      map.imports[name] = await download(url);
    } else if (typeof url === 'string' && /^https?:\/\//.test(url)) {
      throw Error(`External import map dependency cannot be bundled: ${name} = ${url}`);
    }
  }
  for (const scope of Object.values(map.scopes ?? {})) {
    for (const [name, url] of Object.entries(scope)) {
      if (typeof url === 'string' && url.startsWith(`https://${cdn}/`)) scope[name] = await download(url);
      else if (typeof url === 'string' && /^https?:\/\//.test(url)) throw Error(`External scoped dependency cannot be bundled: ${name} = ${url}`);
    }
  }
  html = html.replace(match[0], `<script${match[1]}>\n${JSON.stringify(map, null, 2)}\n  </script>`);
  fs.writeFileSync(htmlPath, html);
  return { vendored: visited.size, warnings };
}
