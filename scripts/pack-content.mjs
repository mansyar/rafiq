#!/usr/bin/env node
// Builds and signs a .rafiqpack using only Node.js built-ins.
//
//   node scripts/pack-content.mjs --gen-key <path>
//   node scripts/pack-content.mjs --payload <file> --pack-id quran \
//     --version 1.0.0 --min-app-version 1.6.0 --license MIT \
//     --key <path> --out <path>
//
// The signing key may also be supplied via RAFIQ_PACK_SIGNING_KEY (a path to a
// key file or the key blob itself, base64 encoded). Fixture generation with
// `--fixture quran|cities|daily-hijri` is used by the Rust tests.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const ALGORITHM = Buffer.from([0x45, 0x64]); // "Ed": legacy minisign signatures
const PUBLIC_KEY_BYTES = 42; // algorithm(2) + key id(8) + raw Ed25519 public key(32)
const SECRET_KEY_BYTES = 74; // public key + raw Ed25519 seed(32)
const PKCS8_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex');
const SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');
const DOS_TIME = 0;
const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;

export function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    if (!flag.startsWith('--')) {
      throw new Error(`unexpected argument: ${flag}`);
    }
    const key = flag.slice(2);
    const next = argv[index + 1];
    if (next === undefined || next.startsWith('--')) {
      throw new Error(`--${key} requires a value`);
    }
    args[key] = next;
    index += 1;
  }
  return args;
}

export function generateKeyPair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const publicDer = publicKey.export({ format: 'der', type: 'spki' });
  const privateDer = privateKey.export({ format: 'der', type: 'pkcs8' });
  if (!publicDer.subarray(0, SPKI_PREFIX.length).equals(SPKI_PREFIX)) {
    throw new Error('unexpected Ed25519 SPKI prefix');
  }
  if (!privateDer.subarray(0, PKCS8_PREFIX.length).equals(PKCS8_PREFIX)) {
    throw new Error('unexpected Ed25519 PKCS8 prefix');
  }
  const rawPublic = publicDer.subarray(SPKI_PREFIX.length);
  const rawSeed = privateDer.subarray(PKCS8_PREFIX.length);
  const id = crypto.randomBytes(8);
  return {
    id,
    publicKeyBase64: Buffer.concat([ALGORITHM, id, rawPublic]).toString('base64'),
    secretKeyBase64: Buffer.concat([ALGORITHM, id, rawPublic, rawSeed]).toString('base64'),
    privateKey,
  };
}

export function readSigningKey(args) {
  const supplied = args.key ?? process.env.RAFIQ_PACK_SIGNING_KEY;
  if (!supplied) {
    throw new Error('a signing key is required (--key or RAFIQ_PACK_SIGNING_KEY)');
  }
  const blob = fs.existsSync(supplied) ? fs.readFileSync(supplied, 'utf8').trim() : supplied;
  const bytes = Buffer.from(blob, 'base64');
  if (bytes.length !== SECRET_KEY_BYTES) {
    throw new Error(`invalid signing key: expected ${SECRET_KEY_BYTES} decoded bytes`);
  }
  if (!bytes.subarray(0, 2).equals(ALGORITHM)) {
    throw new Error('invalid signing key: expected the Ed minisign algorithm');
  }
  const seed = bytes.subarray(PUBLIC_KEY_BYTES);
  return {
    id: bytes.subarray(2, 10),
    publicKeyBase64: bytes.subarray(0, PUBLIC_KEY_BYTES).toString('base64'),
    privateKey: crypto.createPrivateKey({
      key: Buffer.concat([PKCS8_PREFIX, seed]),
      format: 'der',
      type: 'pkcs8',
    }),
  };
}

export function minisignSignature(manifestBytes, key, trustedComment = 'rafiq content pack') {
  const signature = crypto.sign(null, manifestBytes, key.privateKey);
  const global = crypto.sign(null, Buffer.concat([signature, Buffer.from(trustedComment)]), key.privateKey);
  const untrusted = Buffer.concat([ALGORITHM, key.id, signature]).toString('base64');
  const trusted = global.toString('base64');
  return `untrusted comment: rafiq content pack signature\n${untrusted}\ntrusted comment: ${trustedComment}\n${trusted}\n`;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
})();

export function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTimeBuffer() {
  const buffer = Buffer.alloc(4);
  buffer.writeUInt16LE(DOS_TIME, 0);
  buffer.writeUInt16LE(DOS_DATE, 2);
  return buffer;
}

/** Minimal, deterministic zip writer: Stored or raw Deflate entries only. */
export function buildZip(entries) {
  const locals = [];
  const central = [];
  let offset = 0;

  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const original = Buffer.from(entry.bytes);
    const compressed = entry.compress === false ? original : zlib.deflateRawSync(original);
    const method = entry.compress === false ? 0 : 8;
    const checksum = crc32(original);
    const dateTime = dosDateTimeBuffer();

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 filename
    local.writeUInt16LE(method, 8);
    dateTime.copy(local, 10);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(original.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, name, compressed);

    const header = Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(20, 6);
    header.writeUInt16LE(0x0800, 8);
    header.writeUInt16LE(method, 10);
    dateTime.copy(header, 12);
    header.writeUInt32LE(checksum, 16);
    header.writeUInt32LE(compressed.length, 20);
    header.writeUInt32LE(original.length, 24);
    header.writeUInt16LE(name.length, 28);
    header.writeUInt16LE(0, 30);
    header.writeUInt16LE(0, 32);
    header.writeUInt16LE(0, 34);
    header.writeUInt16LE(0, 36);
    header.writeUInt32LE((0o100644 << 16) >>> 0, 38);
    header.writeUInt32LE(offset, 42);
    central.push(header, name);

    offset += local.length + name.length + compressed.length;
  }

  const centralSize = central.reduce((sum, part) => sum + part.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);

  return Buffer.concat([...locals, ...central, end]);
}

export function sha256Hex(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

export function buildPack({ payload, packId, version, minAppVersion, license, createdAt, key }) {
  if (packId !== 'quran' && packId !== 'cities' && packId !== 'daily-hijri') {
    throw new Error(`unknown pack id: ${packId}`);
  }
  const payloadName = `${packId}.json`;
  // Manifest ids are the serde snake_case names; CLI/fixture ids and payload
  // file names use the hyphenated form (`daily-hijri` vs `daily_hijri`).
  const manifestPackId = packId === 'daily-hijri' ? 'daily_hijri' : packId;
  const manifest = {
    format_version: 1,
    pack_id: manifestPackId,
    version,
    created_at: createdAt ?? new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
    payload_file: payloadName,
    payload_sha256: sha256Hex(payload),
    payload_bytes: payload.length,
    min_app_version: minAppVersion,
    license,
  };
  const manifestBytes = Buffer.from(JSON.stringify(manifest), 'utf8');
  const signatureBytes = Buffer.from(minisignSignature(manifestBytes, key), 'utf8');
  return buildZip([
    { name: 'manifest.json', bytes: manifestBytes, compress: false },
    { name: 'manifest.json.minisig', bytes: signatureBytes },
    { name: payloadName, bytes: payload },
  ]);
}

export function fixturePayload(kind) {
  if (kind === 'quran') {
    const ayah = (number) => ({
      number,
      arabic: 'آية',
      sahih: 'sahih',
      clear: 'clear',
      kemenag: 'kemenag',
    });
    const surahs = Array.from({ length: 114 }, (_, index) => {
      const id = index + 1;
      const count = id === 1 ? 6123 : 1;
      return {
        id,
        name_ar: 'سورة',
        name_transliteration: 'surah',
        name_id: 'surah',
        name_en: 'surah',
        ayah_count: count,
        revelation_type: 'meccan',
        ayahs: Array.from({ length: count }, (_, ayahIndex) => ayah(ayahIndex + 1)),
      };
    });
    // 6123 + 113 = 6236 ayahs across 114 surahs in Mushaf order.
    return Buffer.from(JSON.stringify({ surahs }), 'utf8');
  }
  if (kind === 'cities') {
    return Buffer.from(
      JSON.stringify([
        {
          id: 'jakarta',
          name: 'Jakarta',
          country: 'Indonesia',
          country_code: 'ID',
          latitude: -6.2,
          longitude: 106.8,
          timezone: 'Asia/Jakarta',
        },
        {
          id: 'surabaya',
          name: 'Surabaya',
          country: 'Indonesia',
          country_code: 'ID',
          latitude: -7.25,
          longitude: 112.75,
          timezone: 'Asia/Jakarta',
        },
      ]),
      'utf8',
    );
  }
  if (kind === 'daily-hijri') {
    const readAsset = (relative) =>
      JSON.parse(fs.readFileSync(new URL(relative, import.meta.url), 'utf8'));
    const aggregate = {
      hadiths: readAsset('../src-tauri/assets/daily/hadiths.json'),
      ayahs: readAsset('../src-tauri/assets/daily/ayahs.json'),
      events: readAsset('../src-tauri/assets/hijri-events/events.json'),
      content: readAsset('../src-tauri/assets/hijri-events/content.json'),
    };
    return Buffer.from(JSON.stringify(aggregate), 'utf8');
  }
  throw new Error(`unknown fixture: ${kind}`);
}

function required(args, name) {
  const value = args[name];
  if (!value) {
    throw new Error(`--${name} is required`);
  }
  return value;
}

export function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);

  if (args['gen-key']) {
    const target = path.resolve(args['gen-key']);
    const key = generateKeyPair();
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, `${key.secretKeyBase64}\n`, 'utf8');
    fs.writeFileSync(`${target}.pub`, `${key.publicKeyBase64}\n`, 'utf8');
    process.stdout.write(`wrote ${target} and ${target}.pub\n`);
    return;
  }

  const packId = required(args, 'pack-id');
  const out = path.resolve(required(args, 'out'));
  const payload = args.fixture
    ? fixturePayload(args.fixture)
    : fs.readFileSync(path.resolve(required(args, 'payload')));
  const pack = buildPack({
    payload,
    packId,
    version: args.version ?? '1.0.0',
    minAppVersion: args['min-app-version'] ?? '1.6.0',
    license: args.license ?? 'MIT OR Apache-2.0',
    createdAt: args['created-at'],
    key: readSigningKey(args),
  });
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, pack);
  process.stdout.write(`wrote ${out} (${pack.length} bytes)\n`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`pack-content: ${error.message}\n`);
    process.exitCode = 1;
  }
}
