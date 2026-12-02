import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(path, 'utf8');
const cargoVersion = (path) => read(path).match(/^version = "(.*)"$/m)?.[1];

const values = {
  package: JSON.parse(read('package.json')).version,
  tauri: JSON.parse(read('src-tauri/tauri.conf.json')).version,
  app: cargoVersion('src-tauri/Cargo.toml'),
  core: cargoVersion('crates/rafiq-core/Cargo.toml'),
  lock: [...read('Cargo.lock').matchAll(/name = "rafiq(?:-core)?"\nversion = "(.*)"/g)].map(
    (match) => match[1],
  ),
};

const versions = [values.package, values.tauri, values.app, values.core, ...values.lock];
const ok = versions.length === 6 && versions.every((version) => version === versions[0]);

console.log(JSON.stringify({ ...values, ok }));
process.exit(ok ? 0 : 1);
