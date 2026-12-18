import { expect, test } from 'vitest';

import { decodeWire, encodeWire } from './wire';

function roundTrip(value: unknown) {
  return decodeWire(JSON.parse(JSON.stringify(encodeWire(value))));
}

test('round trips Office array buffers and attachment slices across the JSON bridge', () => {
  const document = Uint8Array.from({ length: 90_001 }, (_, index) => index % 256);
  const slice = Buffer.from([0, 255, 1, 2, 3]).subarray(1, 3);
  const result = roundTrip({ args: [document.buffer, slice, new Uint8Array()] }) as { args: unknown[] };
  expect(result.args[0]).toBeInstanceOf(ArrayBuffer);
  expect(result.args[0]).toEqual(document.buffer);
  expect(result.args[1]).toEqual(new Uint8Array([255, 1]));
  expect(result.args[2]).toEqual(new Uint8Array());
});

test('preserves documents containing the bridge tag as an ordinary key', () => {
  const value = { $asterWire: 'bytes', data: 'text', nested: { $asterWire: 'object', data: null } };
  expect(roundTrip(value)).toEqual(value);
});
