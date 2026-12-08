// Builds the bundled exercise library from free-exercise-db (public domain, Unlicense):
// https://github.com/yuhonas/free-exercise-db
//
// Usage: node scripts/import-exercises.mjs <path-to-downloaded-dataset>
//   where the folder holds exercises.json and exercises/<id>/<n>.jpg
//   (a checkout of the repo, or the same layout downloaded file by file).
//
// Output:
//   src/data/exercise-library.json   compact metadata (bundled, works offline)
//   public/exercise-media/<id>/<n>.webp  two animation frames per exercise, 480px wide
import sharp from 'sharp';
import { mkdir, readFile, writeFile, rm, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SOURCE_COMMIT = '1932bd844ae839ec2d9bcdc95be43f49636ee0d4';

const src = process.argv[2];
if (!src) {
  console.error('Usage: node scripts/import-exercises.mjs <dataset-folder>');
  process.exit(1);
}
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mediaDir = path.join(root, 'public', 'exercise-media');
const dataFile = path.join(root, 'src', 'data', 'exercise-library.json');

const raw = JSON.parse(await readFile(path.join(src, 'exercises.json'), 'utf8'));
const safeId = /^[A-Za-z0-9_-]+$/;
const exists = (p) => access(p).then(() => true, () => false);

await rm(mediaDir, { recursive: true, force: true });
await mkdir(mediaDir, { recursive: true });
await mkdir(path.dirname(dataFile), { recursive: true });

const out = [];
let frames = 0;
const queue = [...raw];
async function worker() {
  for (let e = queue.shift(); e; e = queue.shift()) {
    if (!safeId.test(e.id) || typeof e.name !== 'string') continue;
    let n = 0;
    for (const img of e.images ?? []) {
      // Image paths look like "<id>/0.jpg"; anything else is skipped.
      const m = /^([A-Za-z0-9_-]+)\/(\d)\.jpg$/.exec(img);
      if (!m || m[1] !== e.id) continue;
      const file = path.join(src, 'exercises', img);
      const alt = path.join(src, img);
      const input = (await exists(file)) ? file : (await exists(alt)) ? alt : null;
      if (!input) continue;
      await mkdir(path.join(mediaDir, e.id), { recursive: true });
      await sharp(input).resize({ width: 480, withoutEnlargement: true }).webp({ quality: 62 }).toFile(path.join(mediaDir, e.id, `${n}.webp`));
      n++;
      frames++;
    }
    out.push({
      id: e.id,
      name: e.name.trim(),
      category: e.category ?? null,
      equipment: e.equipment ?? null,
      level: e.level ?? null,
      force: e.force ?? null,
      mechanic: e.mechanic ?? null,
      primary: e.primaryMuscles ?? [],
      secondary: e.secondaryMuscles ?? [],
      steps: (e.instructions ?? []).map((s) => String(s).trim()).filter(Boolean),
      frames: n,
    });
  }
}
await Promise.all(Array.from({ length: 8 }, worker));
out.sort((a, b) => a.name.localeCompare(b.name));
await writeFile(dataFile, JSON.stringify({ source: `free-exercise-db@${SOURCE_COMMIT}`, license: 'Unlicense', exercises: out }));
console.log(`Imported ${out.length} exercises with ${frames} animation frames.`);
