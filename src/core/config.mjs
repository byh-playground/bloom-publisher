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
  if (config.versionFrom !== undefined) {
    const source = config.versionFrom;
    if (config.version || !source || source.type !== 'html-id' || !allowedPath(source.file) ||
        typeof source.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]*$/.test(source.id)) {
      throw Error('Config: versionFrom requires {type:"html-id",file:"index.html",id:"..."} and no version');
    }
  }
  return config;
}

export function resolveVersion(root, config) {
  if (config.version) return config.version;
  if (config.versionFrom) {
    const { file, id } = config.versionFrom;
    const html = fs.readFileSync(safeSourcePath(root, file), 'utf8');
    const values = [];
    const openTag = /<([A-Za-z][A-Za-z0-9-]*)\b([^>]*)>/g;
    for (const tag of html.matchAll(openTag)) {
      const attribute = tag[2].match(/(?:^|\s)id\s*=\s*(["'])(.*?)\1/i);
      if (attribute?.[2] !== id) continue;
      const start = tag.index + tag[0].length;
      const closing = new RegExp('</' + tag[1] + '\\s*>', 'i').exec(html.slice(start));
      if (!closing) throw Error('Unclosed version element: ' + id);
      const value = html.slice(start, start + closing.index).trim();
      if (!/^[A-Za-z0-9._+-]+$/.test(value)) throw Error('Invalid version text in ' + file + '#' + id);
      values.push(value);
    }
    if (values.length !== 1) throw Error('Expected exactly one HTML version element: ' + file + '#' + id);
    return values[0];
  }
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
