import fs from 'node:fs';
import path from 'node:path';

const allowedPath = path => typeof path === 'string' && path.length > 0 && !path.includes('\\') && !path.startsWith('/') && !/^[A-Za-z]:/.test(path) && path.split('/').every(segment => segment !== '..' && segment !== '.' && segment !== '');

export function safeSourcePath(root, relative) {
  if (!allowedPath(relative)) throw Error(`Invalid relative source path: ${relative}`);
  return path.resolve(root, ...relative.split('/'));
}

export function loadConfig(root, filename = 'bloom-publisher.json') {
  const configFile = safeSourcePath(root, filename);
  const config = JSON.parse(fs.readFileSync(configFile, 'utf8'));
  if (!config || !config.name || !/^[a-z0-9][a-z0-9-]*$/i.test(config.name)) throw Error('Config: name must be a plain slug');
  if (!config.itch || !Array.isArray(config.itch.include) || config.itch.include.length === 0) throw Error('Config: itch.include[] required');
  if (!config.itch.include.includes('index.html')) throw Error('Config: itch.include must contain root index.html');
  if (!config.itch.include.every(allowedPath)) throw Error('Config: include paths must be safe relative paths');
  if (config.itch.vendor?.mode && config.itch.vendor.mode !== 'jsdelivr-importmap') throw Error('Config: unsupported vendor.mode');
  if (config.itch.vendor?.lock && !allowedPath(config.itch.vendor.lock)) throw Error('Config: invalid lock path');
  if (config.version && !/^[a-zA-Z0-9._+-]+$/.test(config.version)) throw Error('Config: invalid version');
  return config;
}

export function resolveVersion(root, config) {
  if (config.version) return config.version;
  const packageFile = path.join(root, 'package.json');
  if (fs.existsSync(packageFile)) {
    const pkg = JSON.parse(fs.readFileSync(packageFile, 'utf8'));
    if (pkg.version) return pkg.version;
  }
  const game = path.join(root, 'bloom-game.json');
  if (fs.existsSync(game)) {
    const g = JSON.parse(fs.readFileSync(game, 'utf8'));
    if (typeof g.version === 'string') return g.version;
  }
  throw Error('No version found. Set config.version or add package.json version');
}
