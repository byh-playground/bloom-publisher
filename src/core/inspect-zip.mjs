import fs from 'node:fs';
import zlib from 'node:zlib';
import crypto from 'node:crypto';

const sha256 = data => crypto.createHash('sha256').update(data).digest('hex');

// Only the ordinary ZIP32, stored/deflate formats used by the BLOOM builder are accepted.
// Read and verify file contents rather than comparing ZIP container metadata/timestamps.
export function inspectZip(zipPath, { maxFiles = 1000, maxTotalBytes = 500 * 1024 * 1024, maxSingleFileBytes = 200 * 1024 * 1024, maxPathBytes = 240 } = {}) {
  const zip = fs.readFileSync(zipPath);
  let eocd = -1;
  for (let i = zip.length - 22; i >= Math.max(0, zip.length - 22 - 65535); i--) {
    if (zip.readUInt32LE(i) === 0x06054b50 && i + 22 + zip.readUInt16LE(i + 20) === zip.length) { eocd = i; break; }
  }
  if (eocd < 0) throw Error(`ZIP end record not found: ${zipPath}`);
  const count = zip.readUInt16LE(eocd + 10);
  const centralSize = zip.readUInt32LE(eocd + 12);
  const centralOffset = zip.readUInt32LE(eocd + 16);
  if (count > maxFiles) throw Error(`ZIP exceeds file count limit: ${count}`);
  if (centralOffset + centralSize > eocd) throw Error('Invalid ZIP central directory bounds');
  const entries = [];
  let pos = centralOffset, totalBytes = 0;
  const names = new Set();
  for (let i = 0; i < count; i++) {
    if (pos + 46 > eocd || zip.readUInt32LE(pos) !== 0x02014b50) throw Error('Invalid ZIP central directory entry');
    const flags = zip.readUInt16LE(pos + 8);
    const method = zip.readUInt16LE(pos + 10);
    const crc = zip.readUInt32LE(pos + 16);
    const packedSize = zip.readUInt32LE(pos + 20);
    const size = zip.readUInt32LE(pos + 24);
    const nameLength = zip.readUInt16LE(pos + 28);
    const extraLength = zip.readUInt16LE(pos + 30);
    const commentLength = zip.readUInt16LE(pos + 32);
    const localOffset = zip.readUInt32LE(pos + 42);
    const start = pos + 46;
    const end = start + nameLength + extraLength + commentLength;
    if (end > eocd) throw Error('Invalid ZIP path bounds');
    const name = zip.toString('utf8', start, start + nameLength);
    pos = end;
    if (!name || name.includes('\\') || name.startsWith('/') || name.split('/').some(s => s === '..' || s === '.')) throw Error(`Invalid ZIP path: ${name}`);
    if (Buffer.byteLength(name, 'utf8') > maxPathBytes) throw Error(`ZIP path exceeds limit: ${name}`);
    if (names.has(name)) throw Error(`Duplicate ZIP entry: ${name}`);
    names.add(name);
    if (name.endsWith('/')) continue;
    if ((flags & 1) !== 0) throw Error('Encrypted ZIP entries are unsupported');
    if (![0, 8].includes(method)) throw Error(`Unsupported ZIP compression: ${method}`);
    if (size > maxSingleFileBytes) throw Error(`ZIP entry exceeds size limit: ${name}`);
    totalBytes += size;
    if (totalBytes > maxTotalBytes) throw Error(`ZIP exceeds unpacked size: ${totalBytes}`);
    if (localOffset + 30 > centralOffset || zip.readUInt32LE(localOffset) !== 0x04034b50) throw Error('Invalid ZIP local header');
    const offset = localOffset + 30 + zip.readUInt16LE(localOffset + 26) + zip.readUInt16LE(localOffset + 28);
    if (offset + packedSize > centralOffset) throw Error('ZIP entry payload exceeds bounds');
    const packed = zip.subarray(offset, offset + packedSize);
    const data = method === 8 ? zlib.inflateRawSync(packed, { maxOutputLength: Math.min(size + 1, maxSingleFileBytes + 1) }) : packed;
    if (data.length !== size || zlib.crc32(data) !== crc) throw Error(`ZIP entry integrity mismatch: ${name}`);
    entries.push({ path: name, bytes: size, sha256: sha256(data) });
  }
  if (pos !== centralOffset + centralSize) throw Error('ZIP central directory size mismatch');
  if (!entries.some(entry => entry.path === 'index.html')) throw Error('ZIP root index.html is missing');
  return entries.sort((a, b) => a.path.localeCompare(b.path, 'en'));
}

export function compareZip(left, right) {
  const a = new Map(inspectZip(left).map(({ path, sha256: hash }) => [path, hash]));
  const b = new Map(inspectZip(right).map(({ path, sha256: hash }) => [path, hash]));
  const added = [...b.keys()].filter(name => !a.has(name)).sort();
  const removed = [...a.keys()].filter(name => !b.has(name)).sort();
  const changed = [...a.keys()].filter(name => b.has(name) && a.get(name) !== b.get(name)).sort();
  return { equal: !(added.length || removed.length || changed.length), added, removed, changed, baselineFiles: a.size, candidateFiles: b.size };
}
