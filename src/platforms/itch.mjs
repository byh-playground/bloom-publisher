// Official HTML5 requirements: https://itch.io/docs/creators/html5
import fs from 'node:fs';
import path from 'node:path';

export const itch = Object.freeze({
  id: 'itch',
  entry: 'index.html',
  limits: {
    maxFiles: 1000,
    maxPathBytes: 240,
    maxTotalBytes: 500 * 1024 * 1024,
    maxSingleFileBytes: 200 * 1024 * 1024,
  },
});

export function inspectItch(staging) {
  const entry = path.join(staging, itch.entry);
  if (!fs.existsSync(entry) || !fs.statSync(entry).isFile()) {
    throw Error('itch HTML5 packages require index.html in the ZIP root');
  }
  const html = fs.readFileSync(entry, 'utf8');
  const warnings = [];
  if (/<base\b/i.test(html)) warnings.push('The <base> tag may affect relative file paths in the itch iframe.');
  if (/navigator\.serviceWorker\.register\(/.test(html)) {
    warnings.push('Confirm service workers are disabled inside cross-origin embedded iframes.');
  }
  return warnings;
}
