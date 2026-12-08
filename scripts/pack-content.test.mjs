import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import zlib from 'node:zlib';

import {
  buildPack,
  buildZip,
  crc32,
  fixturePayload,
  generateKeyPair,
  minisignSignature,
  sha256Hex,
} from './pack-content.mjs';

function readLocalEntries(buffer) {
  const entries = new Map();
  let offset = 0;
  while (buffer.readUInt32LE(offset) === 0x04034b50) {
    const method = buffer.readUInt16LE(offset + 8);
    const checksum = buffer.readUInt32LE(offset + 14);
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const size = buffer.readUInt32LE(offset + 22);
    const nameLength = buffer.readUInt16LE(offset + 26);
    const extraLength = buffer.readUInt16LE(offset + 28);
    const name = buffer.subarray(offset + 30, offset + 30 + nameLength).toString('utf8');
    const start = offset + 30 + nameLength + extraLength;
    const compressed = buffer.subarray(start, start + compressedSize);
    const bytes = method === 0 ? compressed : zlib.inflateRawSync(compressed);
    assert.equal(bytes.length, size);
    assert.equal(crc32(bytes), checksum);
    entries.set(name, bytes);
    offset = start + compressedSize;
  }
  assert.equal(buffer.readUInt32LE(offset), 0x02014b50);
  return entries;
}

const SIGNING_KEY = generateKeyPair();

test('generated public key uses the standard minisign Ed format', () => {
  const decoded = Buffer.from(SIGNING_KEY.publicKeyBase64, 'base64');
  assert.equal(decoded.length, 42);
  assert.equal(decoded.subarray(0, 2).toString('ascii'), 'Ed');
  assert.ok(SIGNING_KEY.publicKeyBase64.startsWith('RW'));
  assert.equal(Buffer.from(SIGNING_KEY.secretKeyBase64, 'base64').length, 74);
});

test('buildZip produces deterministic stored/deflated entries', () => {
  const entries = [
    { name: 'manifest.json', bytes: Buffer.from('{"format_version":1}'), compress: false },
    { name: 'quran.json', bytes: Buffer.from('payload'.repeat(40)), compress: true },
  ];
  const first = buildZip(entries);
  assert.deepEqual(first, buildZip(entries));
  const parsed = readLocalEntries(first);
  assert.deepEqual(parsed.get('manifest.json'), Buffer.from('{"format_version":1}'));
  assert.deepEqual(parsed.get('quran.json'), Buffer.from('payload'.repeat(40)));
});

test('signature covers the exact manifest bytes and trusted comment', () => {
  const manifest = Buffer.from('{"format_version":1,"pack_id":"quran"}');
  const signatureText = minisignSignature(manifest, SIGNING_KEY, 'trusted text');
  const lines = signatureText.trimEnd().split('\n');
  assert.equal(lines.length, 4);
  assert.match(lines[0], /^untrusted comment: /);
  const signed = Buffer.from(lines[1], 'base64');
  assert.equal(signed.length, 74);
  assert.equal(signed.subarray(0, 2).toString('ascii'), 'Ed');
  assert.deepEqual(
    signed.subarray(2, 10),
    Buffer.from(SIGNING_KEY.publicKeyBase64, 'base64').subarray(2, 10),
  );
  assert.equal(lines[2], 'trusted comment: trusted text');
  const global = Buffer.from(lines[3], 'base64');
  assert.equal(global.length, 64);

  const publicKey = crypto.createPublicKey({
    key: Buffer.concat([
      Buffer.from('302a300506032b6570032100', 'hex'),
      Buffer.from(SIGNING_KEY.publicKeyBase64, 'base64').subarray(10),
    ]),
    format: 'der',
    type: 'spki',
  });
  assert.ok(crypto.verify(null, manifest, publicKey, signed.subarray(10)));
  assert.ok(
    crypto.verify(null, Buffer.concat([signed.subarray(10), Buffer.from('trusted text')]), publicKey, global),
  );
  assert.ok(!crypto.verify(null, Buffer.from('tampered'), publicKey, signed.subarray(10)));
});

test('buildPack writes a signed, checksummed manifest', () => {
  const payload = Buffer.from('[{"id":"jakarta"}]');
  const key = generateKeyPair();
  const pack = buildPack({
    payload,
    packId: 'cities',
    version: '1.2.3',
    minAppVersion: '1.6.0',
    license: 'MIT',
    createdAt: '2026-12-07T00:00:00Z',
    key,
  });
  const entries = readLocalEntries(pack);
  assert.deepEqual([...entries.keys()], ['manifest.json', 'manifest.json.minisig', 'cities.json']);
  const manifest = JSON.parse(entries.get('manifest.json').toString('utf8'));
  assert.equal(manifest.format_version, 1);
  assert.equal(manifest.pack_id, 'cities');
  assert.equal(manifest.payload_file, 'cities.json');
  assert.equal(manifest.payload_sha256, sha256Hex(payload));
  assert.equal(manifest.payload_bytes, payload.length);
  assert.match(entries.get('manifest.json.minisig').toString('utf8'), /^untrusted comment: /);
});

test('buildPack writes a signed daily-hijri pack over the aggregate payload', () => {
  const payload = fixturePayload('daily-hijri');
  const key = generateKeyPair();
  const pack = buildPack({
    payload,
    packId: 'daily-hijri',
    version: '1.0.0',
    minAppVersion: '1.6.1',
    license: 'MIT',
    key,
  });
  const entries = readLocalEntries(pack);
  assert.deepEqual([...entries.keys()], ['manifest.json', 'manifest.json.minisig', 'daily-hijri.json']);
  const manifest = JSON.parse(entries.get('manifest.json').toString('utf8'));
  assert.equal(manifest.pack_id, 'daily_hijri');
  assert.equal(manifest.payload_file, 'daily-hijri.json');
  assert.equal(manifest.payload_sha256, sha256Hex(payload));
  const aggregate = JSON.parse(entries.get('daily-hijri.json').toString('utf8'));
  assert.deepEqual(Object.keys(aggregate).sort(), ['ayahs', 'content', 'events', 'hadiths']);
  assert.equal(aggregate.hadiths.length, 40);
  assert.equal(aggregate.ayahs.length, 365);
  assert.equal(aggregate.events.length, 8);
  assert.equal(aggregate.content.length, 8);
});

test('fixture payloads satisfy the Rust domain invariants', () => {
  const quran = JSON.parse(fixturePayload('quran').toString('utf8'));
  assert.equal(quran.surahs.length, 114);
  assert.equal(quran.surahs.reduce((sum, surah) => sum + surah.ayahs.length, 0), 6236);
  assert.deepEqual(
    quran.surahs.map((surah) => surah.id),
    Array.from({ length: 114 }, (_, index) => index + 1),
  );
  const cities = JSON.parse(fixturePayload('cities').toString('utf8'));
  assert.ok(cities.length > 0);
  assert.equal(new Set(cities.map((city) => city.id)).size, cities.length);
});

test('unknown pack ids and fixtures are rejected', () => {
  assert.throws(() => fixturePayload('nope'), /unknown fixture/);
  assert.throws(
    () => buildPack({ payload: Buffer.from('[]'), packId: 'nope', key: SIGNING_KEY }),
    /unknown pack id/,
  );
});
