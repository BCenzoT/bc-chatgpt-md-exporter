import { build } from "esbuild";
import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.resolve(rootDir, "..");
const distDir = path.join(projectDir, "dist");
const iconDir = path.join(distDir, "icons");

await rm(distDir, { recursive: true, force: true });
await mkdir(iconDir, { recursive: true });

await build({
  entryPoints: [path.join(projectDir, "src/background.ts")],
  outfile: path.join(distDir, "background.js"),
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "chrome120"
});

await build({
  entryPoints: [path.join(projectDir, "src/extractor-entry.ts")],
  outfile: path.join(distDir, "extractor.js"),
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "chrome120"
});

await cp(
  path.join(projectDir, "public/manifest.json"),
  path.join(distDir, "manifest.json")
);

for (const size of [16, 32, 48, 128]) {
  await writeFile(path.join(iconDir, `icon-${size}.png`), createIconPng(size));
}

console.log(`Built extension into ${distDir}`);

function createIconPng(size) {
  const pixels = Buffer.alloc(size * size * 4, 0);
  const orange = [16, 163, 127, 255];
  const white = [248, 250, 252, 255];

  fillRoundedRect(
    pixels,
    size,
    Math.round(size * 0.08),
    Math.round(size * 0.08),
    Math.round(size * 0.84),
    Math.round(size * 0.84),
    Math.max(2, Math.round(size * 0.16)),
    orange
  );

  fillRoundedRect(
    pixels,
    size,
    Math.round(size * 0.2),
    Math.round(size * 0.22),
    Math.round(size * 0.6),
    Math.round(size * 0.4),
    Math.max(2, Math.round(size * 0.1)),
    white
  );

  fillRect(
    pixels,
    size,
    Math.round(size * 0.32),
    Math.round(size * 0.37),
    Math.round(size * 0.36),
    Math.max(1, Math.round(size * 0.06)),
    orange
  );

  fillRect(
    pixels,
    size,
    Math.round(size * 0.28),
    Math.round(size * 0.49),
    Math.round(size * 0.44),
    Math.max(1, Math.round(size * 0.06)),
    white
  );

  fillRect(
    pixels,
    size,
    Math.round(size * 0.28),
    Math.round(size * 0.61),
    Math.round(size * 0.32),
    Math.max(1, Math.round(size * 0.06)),
    white
  );

  return encodePng(size, size, pixels);
}

function fillRect(pixels, canvasSize, x, y, width, height, color) {
  for (let row = y; row < y + height; row += 1) {
    for (let column = x; column < x + width; column += 1) {
      setPixel(pixels, canvasSize, column, row, color);
    }
  }
}

function fillRoundedRect(pixels, canvasSize, x, y, width, height, radius, color) {
  for (let row = y; row < y + height; row += 1) {
    for (let column = x; column < x + width; column += 1) {
      const dx =
        column < x + radius
          ? x + radius - column
          : column > x + width - radius - 1
            ? column - (x + width - radius - 1)
            : 0;
      const dy =
        row < y + radius
          ? y + radius - row
          : row > y + height - radius - 1
            ? row - (y + height - radius - 1)
            : 0;

      if (dx === 0 || dy === 0 || dx * dx + dy * dy <= radius * radius) {
        setPixel(pixels, canvasSize, column, row, color);
      }
    }
  }
}

function setPixel(pixels, canvasSize, x, y, [r, g, b, a]) {
  if (x < 0 || y < 0 || x >= canvasSize || y >= canvasSize) {
    return;
  }

  const offset = (y * canvasSize + x) * 4;
  pixels[offset] = r;
  pixels[offset + 1] = g;
  pixels[offset + 2] = b;
  pixels[offset + 3] = a;
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);

  for (let row = 0; row < height; row += 1) {
    raw[row * (stride + 1)] = 0;
    rgba.copy(raw, row * (stride + 1) + 1, row * stride, (row + 1) * stride);
  }

  const signature = Buffer.from([
    0x89, 0x50, 0x4e, 0x47,
    0x0d, 0x0a, 0x1a, 0x0a
  ]);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  header[10] = 0;
  header[11] = 0;
  header[12] = 0;

  return Buffer.concat([
    signature,
    createChunk("IHDR", header),
    createChunk("IDAT", zlib.deflateSync(raw)),
    createChunk("IEND", Buffer.alloc(0))
  ]);
}

function createChunk(type, data) {
  const typeBuffer = Buffer.from(type, "ascii");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function crc32(buffer) {
  let crc = 0xffffffff;

  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }

  return (crc ^ 0xffffffff) >>> 0;
}
