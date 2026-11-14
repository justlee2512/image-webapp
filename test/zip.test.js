const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { inflateRawSync } = require('node:zlib');
const { createZipArchive } = require('../src/zip');

test('ZIP export preserves filenames and image bytes with Archiver 8', async () => {
  const archive = await createZipArchive();
  const chunks = [];
  archive.on('data', (chunk) => chunks.push(chunk));
  const ended = once(archive, 'end');
  const files = [
    { name: 'anh.png', bytes: Buffer.from([137, 80, 78, 71, 0, 255, 10]) },
    { name: '1-anh.png', bytes: Buffer.from('second image') }
  ];
  for (const file of files) {
    const entry = once(archive, 'entry');
    archive.append(file.bytes, { name: file.name });
    await entry;
  }
  await archive.finalize();
  await ended;
  const zip = Buffer.concat(chunks);
  const end = zip.length - 22;
  assert.equal(zip.readUInt32LE(end), 0x06054b50);
  assert.equal(zip.readUInt16LE(end + 10), files.length);
  let offset = zip.readUInt32LE(end + 16);
  for (const file of files) {
    assert.equal(zip.readUInt32LE(offset), 0x02014b50);
    const size = zip.readUInt32LE(offset + 20);
    const nameLength = zip.readUInt16LE(offset + 28);
    assert.equal(zip.subarray(offset + 46, offset + 46 + nameLength).toString(), file.name);
    const local = zip.readUInt32LE(offset + 42);
    const data = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    assert.deepEqual(inflateRawSync(zip.subarray(data, data + size)), file.bytes);
    offset += 46 + nameLength + zip.readUInt16LE(offset + 30) + zip.readUInt16LE(offset + 32);
  }
});
