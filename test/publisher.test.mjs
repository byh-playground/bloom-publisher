import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { build } from '../src/build.mjs';
import { inspectZip, compareZip } from '../src/core/inspect-zip.mjs';
import { loadConfig, resolveVersion } from '../src/core/config.mjs';

function projectFixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bloom-publisher-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'src'));
  fs.writeFileSync(path.join(root, 'index.html'), '<!doctype html><script type="importmap">{"imports":{"lib":"https://cdn.jsdelivr.net/npm/test@1.0.0/a.mjs"}}</script><script type="module" src="./src/main.mjs"></script>');
  fs.writeFileSync(path.join(root, 'src/main.mjs'), 'import "lib"; console.log("ok");');
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'test', version: '0.3.1' }));
  const bytes = 'import { x } from "./shared.mjs"; export { x };';
  const shared = 'export const x = 1;';
  const files = new Map([
    ['https://cdn.jsdelivr.net/npm/test@1.0.0/a.mjs', bytes],
    ['https://cdn.jsdelivr.net/npm/test@1.0.0/shared.mjs', shared],
  ]);
  fs.writeFileSync(path.join(root, 'gamekit.lock.json'), JSON.stringify({ modules: {
    test: { url: 'https://cdn.jsdelivr.net/npm/test@1.0.0/a.mjs', sha256: crypto.createHash('sha256').update(bytes).digest('hex') },
    shared: { url: 'https://cdn.jsdelivr.net/npm/test@1.0.0/shared.mjs', sha256: crypto.createHash('sha256').update(shared).digest('hex') },
  } }));
  fs.writeFileSync(path.join(root, 'bloom-publisher.json'), JSON.stringify({ name: 'fixture', itch: { include: ['index.html', 'src'], vendor: { mode: 'jsdelivr-importmap', lock: 'gamekit.lock.json' } } }));
  // Return an ArrayBuffer with the right offset even when the Buffer comes from a shared slab.
  const reliableFetch = async url => {
    if (!files.has(url)) return {ok:false,status:404};
    const buffer = Buffer.from(files.get(url));
    return {ok:true,arrayBuffer:async()=>buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset + buffer.byteLength)};
  };
  return { root, fetchImpl: reliableFetch };
}

test('build creates an itch ZIP with local, locked import map imports without modifying game source', async t => {
  const { root, fetchImpl } = projectFixture(t);
  const original = fs.readFileSync(path.join(root, 'index.html'));
  const { zip, report, staging } = await build({ root, fetchImpl });
  assert.equal(report.fileCount, 4);
  assert.equal(report.vendored, 2);
  assert.deepEqual(report.warnings, []);
  assert.equal(report.version, '0.3.1');
  // Match the legacy build-itch.mjs import-map formatting byte for byte.
  const originalText = original.toString('utf8');
  const [block, json] = originalText.match(/<script type="importmap">([\s\S]*?)<\/script>/) ?? [];
  const legacyMap = JSON.parse(json);
  for (const [key, url] of Object.entries(legacyMap.imports)) {
    legacyMap.imports[key] = './vendor/' + url.slice('https://cdn.jsdelivr.net/'.length);
  }
  const expectedHtml = originalText.replace(block, `<script type="importmap">\n${JSON.stringify(legacyMap, null, 2)}\n  </script>`);
  assert.equal(fs.readFileSync(path.join(staging, 'index.html'), 'utf8'), expectedHtml);
  const listed = inspectZip(zip);
  assert.deepEqual(listed.map(x => x.path).sort(), ['index.html', 'src/main.mjs', 'vendor/npm/test@1.0.0/a.mjs', 'vendor/npm/test@1.0.0/shared.mjs'].sort());
  assert.deepEqual(fs.readFileSync(path.join(root, 'index.html')), original);
  assert.match(fs.readFileSync(path.join(staging, 'index.html'), 'utf8'), /\.\/vendor\/npm\/test@1\.0\.0\/a\.mjs/);
  const { zip: again } = await build({ root, fetchImpl });
  assert.equal(compareZip(zip, again).equal, true);
});

test('compare reports a changed file when two extracted archives differ', async t => {
  const { root, fetchImpl } = projectFixture(t);
  const a = await build({root,fetchImpl});
  const baseline = path.join(root, 'baseline.zip');
  fs.copyFileSync(a.zip, baseline);
  fs.writeFileSync(path.join(root, 'src/main.mjs'), 'console.log("changed");');
  const b = await build({root,fetchImpl});
  assert.deepEqual(compareZip(baseline,b.zip).changed, ['src/main.mjs']);
});

test('safe config rejects traversal and unspecified project sources', t => {
  const { root } = projectFixture(t);
  fs.writeFileSync(path.join(root, 'bloom-publisher.json'), JSON.stringify({name:'bad',itch:{include:['index.html','../secret']}}));
  assert.throws(() => loadConfig(root), /include paths must be safe/);
});

test('build rejects an absent root index.html', async t => {
  const { root } = projectFixture(t);
  fs.writeFileSync(path.join(root, 'bloom-publisher.json'), JSON.stringify({name:'bad',itch:{include:['index.html']}}));
  fs.rmSync(path.join(root, 'index.html'));
  await assert.rejects(() => build({root}), /Required source missing/);
});

test('build rejects tampered pinned CDN modules', async t => {
  const {root,fetchImpl} = projectFixture(t);
  fs.writeFileSync(path.join(root, 'gamekit.lock.json'), JSON.stringify({modules:{test:{url:'https://cdn.jsdelivr.net/npm/test@1.0.0/a.mjs',sha256:'bad'}}}));
  await assert.rejects(() => build({root,fetchImpl}), /Integrity mismatch/);
});

test('versionFrom reads the game HTML version as the single source of truth', async t => {
  const { root, fetchImpl } = projectFixture(t);
  fs.appendFileSync(path.join(root, 'index.html'), '\n<small id="product-version" class="product-version">\n  0.12.3\n</small>\n');
  const content = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  fs.writeFileSync(path.join(root, 'bloom-publisher.json'), JSON.stringify({
    name: 'duck-fixture',
    versionFrom: { type: 'html-id', file: 'index.html', id: 'product-version' },
    itch: { include: ['index.html', 'src'], vendor: { mode: 'jsdelivr-importmap', lock: 'gamekit.lock.json' } },
  }));
  const result = await build({ root, fetchImpl });
  assert.equal(result.report.version, '0.12.3');
  assert.match(result.zip, /duck-fixture-itch-0\.12\.3\.zip$/);
  assert.equal(fs.readFileSync(path.join(root, 'index.html'), 'utf8'), content);
});

test('versionFrom rejects duplicate or missing game HTML version elements', t => {
  const { root } = projectFixture(t);
  const cfg = {name:'duck-fixture', versionFrom:{type:'html-id',file:'index.html',id:'product-version'}, itch:{include:['index.html','src']}};
  fs.writeFileSync(path.join(root, 'bloom-publisher.json'), JSON.stringify(cfg));
  assert.throws(() => resolveVersion(root, loadConfig(root)), /Expected exactly one HTML version/);
  fs.appendFileSync(path.join(root,'index.html'), '<small id="product-version">0.12.3</small><small id="product-version">0.12.4</small>');
  assert.throws(() => resolveVersion(root, loadConfig(root)), /Expected exactly one HTML version/);
});

