#!/usr/bin/env node
//
// Cut the homepage's photographs to the sizes a browser picks from.
//
//   npm run home:images
//
// The originals are in src/assets/home/. Each comes out at a few widths in
// public/assets/home/, and src/lib/home-images.json lists what was made, which is
// what src/lib/home-images.ts builds every srcset from. Commit all of it.
//
// Run by hand for the reason build-og-images.mjs gives: sharp is only here because
// Astro brings it, and a deploy should not depend on it.
//
// Caddy lets browsers keep /assets/* for 30 days, so give a replacement picture a
// new file name or returning visitors go on seeing the old one.

import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const FROM = join(ROOT, "src/assets/home");
const TO = join(ROOT, "public/assets/home");
const MANIFEST = join(ROOT, "src/lib/home-images.json");

/** Thumbnails at one end, the portrait on a wide screen at the other. An original
    narrower than a step stops at its own width: nothing is scaled up. */
const WIDTHS = [240, 400, 640, 960, 1200, 1600];

/** The portrait is the one picture shown large enough for compression to show. */
const QUALITY = { "kastriot-chess": 88 };

mkdirSync(TO, { recursive: true });
for (const file of readdirSync(TO)) if (file.endsWith(".webp")) rmSync(join(TO, file));

const manifest = {};
for (const file of readdirSync(FROM).filter((f) => f.endsWith(".webp")).sort()) {
  const name = basename(file, ".webp");
  const { width, height } = await sharp(join(FROM, file)).metadata();
  const widths = [...WIDTHS.filter((w) => w < width), width];

  for (const w of widths) {
    const { size } = await sharp(join(FROM, file))
      .resize(w, null, { kernel: "lanczos3" })
      .webp({ quality: QUALITY[name] ?? 80, effort: 6, smartSubsample: true })
      .toFile(join(TO, `${name}-${w}.webp`));
    console.log(`  ${String(Math.round(size / 1024)).padStart(4)} KB  ${name}-${w}.webp`);
  }
  manifest[name] = { width, height, widths };
}

writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + "\n");
console.log(`\n${Object.keys(manifest).length} pictures cut. Commit public/assets/home/ and src/lib/home-images.json.`);
