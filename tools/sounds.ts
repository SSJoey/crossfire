// Stage 3e: copies the sound files named in TUNING.client.sound.files from the Kenney packs
// (CC0, unzipped by hand into assets/kenney/<pack>/, git-ignored) into client/public/sounds/,
// with each pack's License.txt, and removes files no longer listed. It fails over the budget.
//   npm run sounds                 copy, then print each file's length and the total
//   npm run sounds -- --list <pack> list a pack's .ogg files with their lengths (for picking)
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TUNING } from '../shared/tuning';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'assets', 'kenney');
const OUT = join(ROOT, 'client', 'public', 'sounds');
const S = TUNING.client.sound;

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );
}

/** An Ogg file's length (s): the last page's granule position over the stream's sample rate. */
export function oggSeconds(b: Buffer): number {
  if (b.toString('ascii', 0, 4) !== 'OggS') return NaN;
  let rate = 0;
  const vorbis = b.indexOf('\x01vorbis', 0, 'latin1');
  if (vorbis >= 0) rate = b.readUInt32LE(vorbis + 12);
  else if (b.indexOf('OpusHead', 0, 'latin1') >= 0) rate = 48000;
  const last = b.lastIndexOf('OggS', b.length, 'latin1');
  if (!rate || last < 0) return NaN;
  return Number(b.readBigInt64LE(last + 6)) / rate;
}

function packFiles(pack: string): string[] {
  return walk(join(SRC, pack)).filter((f) => f.endsWith('.ogg'));
}

function list(pack: string): void {
  const files = packFiles(pack);
  if (files.length === 0) throw new Error(`no .ogg files under assets/kenney/${pack}/`);
  for (const f of files.sort()) {
    const b = readFileSync(f);
    console.log(
      `${basename(f).padEnd(40)} ${oggSeconds(b).toFixed(2).padStart(6)} s ${String(b.length).padStart(7)} B`,
    );
  }
}

function build(): void {
  const wanted = new Set<string>();
  const packs = new Set<string>();
  for (const [name, entry] of Object.entries(S.files)) {
    for (const rel of entry!.files) {
      const [pack, file] = rel.split('/');
      if (!pack || !file) throw new Error(`${name}: "${rel}" is not <pack>/<file>.ogg`);
      const src = packFiles(pack).find((f) => basename(f) === file);
      if (!src) throw new Error(`${name}: ${file} not found under assets/kenney/${pack}/`);
      const buf = readFileSync(src);
      if (buf.toString('ascii', 0, 4) !== 'OggS') throw new Error(`${src} is not an Ogg file`);
      mkdirSync(join(OUT, pack), { recursive: true });
      copyFileSync(src, join(OUT, rel));
      wanted.add(rel);
      packs.add(pack);
      console.log(`${name.padEnd(22)} ${rel.padEnd(52)} ${oggSeconds(buf).toFixed(2)} s`);
    }
  }
  for (const pack of packs) {
    const lic = walk(join(SRC, pack)).find((f) => /^licen[cs]e\.txt$/i.test(basename(f)));
    if (!lic) throw new Error(`no License.txt in assets/kenney/${pack}/`);
    copyFileSync(lic, join(OUT, pack, 'License.txt'));
    wanted.add(`${pack}/License.txt`);
  }
  for (const f of walk(OUT)) {
    const rel = relative(OUT, f);
    if (!wanted.has(rel)) {
      rmSync(f);
      console.log(`removed ${rel}`);
    }
  }
  for (const d of existsSync(OUT) ? readdirSync(OUT) : [])
    if (statSync(join(OUT, d)).isDirectory() && readdirSync(join(OUT, d)).length === 0)
      rmSync(join(OUT, d), { recursive: true });
  const total = walk(OUT).reduce((n, f) => n + statSync(f).size, 0);
  console.log(
    `${wanted.size} files, ${(total / 1e6).toFixed(2)} MB (budget ${(S.filesBudgetBytes / 1e6).toFixed(2)} MB)`,
  );
  if (total > S.filesBudgetBytes) throw new Error('the sound files are over budget');
}

const i = process.argv.indexOf('--list');
if (i >= 0) list(process.argv[i + 1] ?? '');
else build();
