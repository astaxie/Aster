#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const { loadImage } = require('@napi-rs/canvas');
const { tile, writeIco } = require('./generate-app-icon');

function generateTrayIcons(image) {
  const dir = path.resolve(__dirname, '../resources/tray');
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, size] of [['tray-icon', 48], ['tray-icon-mac', 18], ['tray-icon-mac@2x', 36]]) {
    fs.writeFileSync(path.join(dir, `${name}.png`), tile(image, size).toBuffer('image/png'));
  }
  writeIco(path.join(dir, 'tray-icon.ico'), image, [16, 32, 48]);
}

module.exports = generateTrayIcons;
if (require.main === module) {
  const source = path.resolve(__dirname, '..', process.argv[2] || 'build/icons/aster.png');
  loadImage(source).then(generateTrayIcons).catch(error => { console.error(error); process.exitCode = 1; });
}
