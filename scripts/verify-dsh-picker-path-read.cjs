'use strict';

// Guards how the directory picker reads the folder the user chose.
//
// IShellItem::GetDisplayName returns a native UTF-16 pointer. Check that
// the shipped worker copies it correctly using a real SHGetKnownFolderPath
// result, which uses the same out parameter without opening a dialog.

const fs = require('fs');
const path = require('path');

const LOG_TAG = '[verify-dsh-picker-path-read]';

function fail(message) {
  console.error(`${LOG_TAG} ${message}`);
  process.exit(1);
}

const runtimeDir = process.argv[2];
if (!runtimeDir) fail('Usage: verify-dsh-picker-path-read.cjs <runtime-dir>');
if (process.platform !== 'win32') {
  console.log(`${LOG_TAG} skipped: win32-only check (${process.platform})`);
  process.exit(0);
}

const runtimeLabel = `node ${process.versions.node}`;

// 1. A safe read must be in the runtime that actually shipped.
const workerPath = path.join(
  runtimeDir,
  'node_modules',
  '@deepseek-ai',
  'dsh-host-directory-picker-native',
  'lib',
  'worker.cjs'
);
if (!fs.existsSync(workerPath)) fail(`dialog worker missing from the runtime: ${workerPath}`);
const worker = fs.readFileSync(workerPath, 'utf8');
if (/const path = readUtf16\(koffi, nameOut\[0\]\)/.test(worker)) {
  fail('worker.cjs still reads the chosen path through koffi.view()');
}
const patchedRead = worker.includes('_Out_ str16 *name');
const upstreamRead =
  !worker.includes('koffi.view(') && worker.includes('koffi.decode(pointer.subarray(0, pointerSize), "str16")');
if (!patchedRead && !upstreamRead) {
  fail('worker.cjs reads the chosen path in a shape this check does not know — confirm it works with the bundled Node version, then add it here');
}

// 2. That shape must survive this V8.
const koffi = require(path.join(runtimeDir, 'node_modules', 'koffi'));
const shell32 = koffi.load('shell32.dll');
const getKnownFolderPath = shell32.func('__stdcall', 'SHGetKnownFolderPath', 'int32', [
  'void *',
  'uint32',
  'void *',
  patchedRead ? '_Out_ str16 *' : '_Out_ void **',
]);

// FOLDERID_Profile, as the 16 little-endian GUID bytes CoCreateInstance-style
// APIs expect.
const folderId = Buffer.from('8f856c5e220e60479afeea3317b67173', 'hex');
const out = [null];
const hr = getKnownFolderPath(folderId, 0, null, out);
if (hr < 0) fail(`SHGetKnownFolderPath failed: HRESULT 0x${(hr >>> 0).toString(16)}`);

let folder = out[0];
if (!patchedRead) {
  // Mirrors the upstream worker's readUtf16(): the address goes into a JS-heap
  // Buffer, and koffi.decode() copies the string out of native memory.
  const pointer = Buffer.alloc(8);
  pointer.writeBigUInt64LE(BigInt(out[0]));
  folder = koffi.decode(pointer.subarray(0, koffi.sizeof('void *')), 'str16');
  koffi.load('ole32.dll').func('__stdcall', 'CoTaskMemFree', 'void', ['void *'])(out[0]);
}
if (typeof folder !== 'string' || folder.length === 0) {
  fail(`the out-parameter did not read back as a string: ${JSON.stringify(folder)}`);
}

const shape = patchedRead ? 'patched str16 marshalling' : 'upstream koffi.decode read';
console.log(`${LOG_TAG} ${runtimeLabel}: picker reads native paths safely via ${shape} (got ${folder})`);
