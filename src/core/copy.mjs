import fs from 'node:fs';
import path from 'node:path';
import { safeSourcePath } from './config.mjs';

function copySafe(source, destination) {
  const stat = fs.lstatSync(source);
  if (stat.isSymbolicLink()) throw Error(`Symlinks are forbidden in release packages: ${source}`);
  if (stat.isDirectory()) {
    fs.mkdirSync(destination, { recursive: true });
    for (const child of fs.readdirSync(source).sort()) copySafe(path.join(source, child), path.join(destination, child));
  } else if (stat.isFile()) {
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(source, destination);
  } else throw Error(`Unsupported filesystem entry: ${source}`);
}

export function copyReleaseSources(root, staging, entries) {
  for (const relative of entries) {
    if (relative === 'dist' || relative.startsWith('dist/') || relative === 'node_modules' || relative.startsWith('node_modules/') || relative.startsWith('.git')) {
      throw Error(`Source selection includes forbidden build/dependency directory: ${relative}`);
    }
    const from = safeSourcePath(root, relative);
    if (!fs.existsSync(from)) throw Error(`Required source missing: ${relative}`);
    copySafe(from, path.join(staging, relative));
  }
}
