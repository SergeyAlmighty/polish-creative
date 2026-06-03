import { mkdirSync, existsSync, createWriteStream } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = join(root, 'public');

const ASSETS = [
  {
    url: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/studio_small_09_1k.hdr',
    dest: join(publicDir, 'env/studio_small_09_1k.hdr'),
  },
];

async function download(url, dest) {
  mkdirSync(dirname(dest), { recursive: true });
  if (existsSync(dest)) {
    console.log(`[fetch-assets] skip (exists): ${dest}`);
    return;
  }

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed ${url}: ${res.status}`);
  }

  await pipeline(Readable.fromWeb(res.body), createWriteStream(dest));
  console.log(`[fetch-assets] saved: ${dest}`);
}

mkdirSync(join(publicDir, 'models'), { recursive: true });

for (const asset of ASSETS) {
  try {
    await download(asset.url, asset.dest);
  } catch (err) {
    console.warn(`[fetch-assets] failed: ${asset.url}`);
    console.warn(err.message);
  }
}

const modelPath = join(publicDir, 'models/Polished-man.glb');
if (!existsSync(modelPath)) {
  console.warn(
    '[fetch-assets] Add Polished-man.glb to public/models/ (not distributed via script).'
  );
}
