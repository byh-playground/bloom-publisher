import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { loadConfig, resolveVersion } from './core/config.mjs';
import { copyReleaseSources } from './core/copy.mjs';
import { vendorJsdelivrImportMap } from './core/vendor.mjs';
import { writeZip } from './core/zip.mjs';
import { inspectZip } from './core/inspect-zip.mjs';
import { itch, inspectItch } from './platforms/itch.mjs';

export async function build({ root, configFile = 'bloom-publisher.json', platform = 'itch', fetchImpl } = {}) {
  if (!root) throw Error('Project root is required');
  const project = path.resolve(root);
  const config = loadConfig(project, configFile);
  if (platform !== 'itch') throw Error(`Platform not implemented: ${platform}`);
  const p = config.itch;
  const version = resolveVersion(project, config);
  // The publish output is isolated. No game runtime, source or Pages output is changed.
  const dist = path.join(project, 'dist', 'bloom-publisher');
  const staging = path.join(dist, platform);
  fs.rmSync(staging, { recursive: true, force: true });
  fs.mkdirSync(staging, { recursive: true });
  copyReleaseSources(project, staging, p.include);
  const warnings = inspectItch(staging);
  let vendored = 0;
  if (p.vendor?.mode === 'jsdelivr-importmap') {
    const result = await vendorJsdelivrImportMap({ root: project, staging, lockFile: p.vendor.lock, fetchImpl });
    warnings.push(...result.warnings);
    vendored = result.vendored;
  }
  const zip = path.join(dist, `${config.name}-${platform}-${version}.zip`);
  const result = writeZip(staging, zip, itch.limits);
  const entries = inspectZip(zip, itch.limits);
  const report = {
    platform, name: config.name, version,
    source: configFile, generatedAt: new Date().toISOString(),
    zip: path.relative(project, zip),
    zipSha256: crypto.createHash('sha256').update(fs.readFileSync(zip)).digest('hex'),
    ...result, vendored, warnings, entries,
  };
  fs.writeFileSync(path.join(dist, `${config.name}-${platform}-${version}.report.json`), JSON.stringify(report, null, 2) + '\n');
  return { zip, staging, report };
}
