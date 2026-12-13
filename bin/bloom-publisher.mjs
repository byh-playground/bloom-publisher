#!/usr/bin/env node
import path from 'node:path';
import { build } from '../src/build.mjs';
import { compareZip, inspectZip } from '../src/core/inspect-zip.mjs';

function help() {
  console.log(`BLOOM Publisher v0.1.1
Usage:
  bloom-publisher build [--project PATH] [--platform itch] [--config bloom-publisher.json]
  bloom-publisher inspect ZIP
  bloom-publisher compare BASELINE.zip CANDIDATE.zip

All commands are local-only. No platform login or upload is performed.`);
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (!command || command === 'help' || command === '--help') return help();
  if (command === 'build') {
    const opts = { root: process.cwd(), platform: 'itch', configFile: 'bloom-publisher.json' };
    for (let i = 0; i < args.length; i++) {
      const flag = args[i], value = args[++i];
      if (!value || !['--project', '--config', '--platform'].includes(flag)) throw Error(`Invalid option: ${flag}`);
      if (flag === '--project') opts.root = path.resolve(value);
      if (flag === '--platform') opts.platform = value;
      if (flag === '--config') opts.configFile = value;
    }
    const result = await build(opts);
    console.log(JSON.stringify({ zip: result.zip, fileCount: result.report.fileCount, unpackedBytes: result.report.unpackedBytes, zipBytes: result.report.zipBytes, vendored: result.report.vendored, warnings: result.report.warnings }, null, 2));
    return;
  }
  if (command === 'inspect' && args.length === 1) {
    const entries = inspectZip(args[0]);
    console.log(JSON.stringify({ fileCount: entries.length, entries }, null, 2));
    return;
  }
  if (command === 'compare' && args.length === 2) {
    const result = compareZip(args[0], args[1]);
    console.log(JSON.stringify(result, null, 2));
    if (!result.equal) process.exitCode = 1;
    return;
  }
  throw Error(`Unknown or incomplete command: ${command}. Use --help.`);
}

main().catch(error => { console.error(`bloom-publisher: ${error.message}`); process.exitCode = 1; });
