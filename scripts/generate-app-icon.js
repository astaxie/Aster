#!/usr/bin/env node
// Pack the full-bleed Aster artwork for the application, Dock and desktop launchers.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createCanvas, loadImage } = require('@napi-rs/canvas');

const root = path.resolve(__dirname, '..');
const icons = path.join(root, 'build', 'icons');

function tile(image, size, inset = 0) {
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const side = size - 2 * inset;
  ctx.imageSmoothingQuality = 'high';
  ctx.beginPath();
  ctx.roundRect(inset, inset, side, side, side * 0.225);
  if (inset) {
    ctx.save();
    ctx.fillStyle = '#fff';
    ctx.shadowColor = 'rgba(21, 20, 65, 0.24)';
    ctx.shadowBlur = side * 0.035;
    ctx.shadowOffsetY = side * 0.018;
    ctx.fill();
    ctx.restore();
  }
  ctx.clip();
  ctx.drawImage(image, inset, inset, side, side);
  return canvas;
}

// ICO entries have a 16-byte directory record followed by their PNG data.
function writeIco(file, image, sizes) {
  const header = Buffer.alloc(6 + sizes.length * 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  const images = sizes.map((size, index) => {
    const png = tile(image, size).toBuffer('image/png');
    const entry = 6 + index * 16;
    header[entry] = header[entry + 1] = size === 256 ? 0 : size;
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(png.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += png.length;
    return png;
  });
  fs.writeFileSync(file, Buffer.concat([header, ...images]));
}

async function generate() {
  const source = await loadImage(path.join(icons, 'aster.png'));
  const app = tile(source, 1024);
  fs.writeFileSync(path.join(root, 'public/logo.png'), app.toBuffer('image/png'));
  const callback = tile(source, 128);
  fs.writeFileSync(path.join(root, 'public/oauth/aster-mark.png'), callback.toBuffer('image/png'));
  for (const size of [16, 24, 32, 48, 64, 128, 256, 512, 1024]) {
    const icon = tile(source, size, Math.round(size * 100 / 1024));
    fs.writeFileSync(path.join(icons, 'png', `${size}x${size}.png`), icon.toBuffer('image/png'));
  }
  writeIco(path.join(icons, 'win/icon.ico'), source, [256, 128, 64, 48, 32, 16]);
  if (process.platform === 'darwin') {
    execFileSync('bash', [path.join(__dirname, 'regenerate-mac-icon.sh')], { stdio: 'inherit' });
  }
  await require('./generate-tray-icons.js')(source);
}

module.exports = { tile, writeIco };
if (require.main === module) generate().catch(error => { console.error(error); process.exitCode = 1; });
