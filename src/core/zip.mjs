import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// Portable deterministic ZIP writer; standard ZIP32 with UTF-8 names and deflate.
// DOS date 1980-01-01 00:00 for stable hashes across machines.
export function writeZip(directory, destination, limits) {
  const files = [];
  const walk = folder => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
      const p = path.join(folder, entry.name);
      if (entry.isDirectory()) walk(p);
      else if (entry.isFile()) files.push(p);
      else throw Error(`Not a regular file: ${p}`);
    }
  };
  walk(directory);
  if (!files.length || files.length > limits.maxFiles) throw Error(`File count ${files.length} exceeds limit ${limits.maxFiles}`);
  let totalBytes = 0;
  const info = files.map(file => {
    const name = path.relative(directory, file).split(path.sep).join('/');
    const bytes = fs.statSync(file).size;
    if (Buffer.byteLength(name, 'utf8') > limits.maxPathBytes) throw Error(`Path too long for platform: ${name}`);
    if (bytes > limits.maxSingleFileBytes) throw Error(`File too large for platform: ${name}`);
    totalBytes += bytes;
    return {file, name, bytes};
  });
  if (totalBytes > limits.maxTotalBytes) throw Error(`Unpacked size ${totalBytes} exceeds platform limit ${limits.maxTotalBytes}`);
  const chunks = [], central = [];
  let offset = 0;
  for (const {file, name} of info) {
    const nameBytes = Buffer.from(name, 'utf8');
    const data = fs.readFileSync(file);
    const packed = zlib.deflateRawSync(data, {level: 9});
    const crc = zlib.crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(8, 8); local.writeUInt16LE(0x21, 12);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(packed.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6);
    c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10); c.writeUInt16LE(0x21, 14);
    c.writeUInt32LE(crc, 16); c.writeUInt32LE(packed.length, 20); c.writeUInt32LE(data.length, 24);
    c.writeUInt16LE(nameBytes.length, 28); c.writeUInt32LE(offset, 42);
    chunks.push(local, nameBytes, packed);
    central.push(c, nameBytes);
    offset += local.length + nameBytes.length + packed.length;
    if (offset > 0xffffffff) throw Error('ZIP32 size exceeded');
  }
  const centralSize = central.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(info.length, 8); end.writeUInt16LE(info.length, 10);
  end.writeUInt32LE(centralSize, 12); end.writeUInt32LE(offset, 16);
  fs.mkdirSync(path.dirname(destination), {recursive: true});
  fs.writeFileSync(destination, Buffer.concat([...chunks, ...central, end]));
  return {fileCount: info.length, unpackedBytes: totalBytes, zipBytes: fs.statSync(destination).size};
}
