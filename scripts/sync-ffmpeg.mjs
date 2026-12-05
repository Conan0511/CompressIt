import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'node_modules', '@ffmpeg', 'core', 'dist', 'esm');
const destDir = path.join(root, 'public', 'ffmpeg');

fs.mkdirSync(destDir, { recursive: true });

for (const file of ['ffmpeg-core.js', 'ffmpeg-core.wasm']) {
  const src = path.join(srcDir, file);
  const dest = path.join(destDir, file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, dest);
  } else {
    console.warn(`[sync-ffmpeg] Missing ${src}`);
  }
}

console.log('[sync-ffmpeg] Synced @ffmpeg/core ESM assets to public/ffmpeg/');
