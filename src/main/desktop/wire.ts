// Wry and the Node service exchange JSON. Preserve binary payloads in file,
// clipboard and Office calls, including the exact range of a Buffer slice.
const WireType = { Buffer: 'buffer', Bytes: 'bytes', Object: 'object' } as const;
const tag = '$asterWire';

function toBase64(bytes: Uint8Array): string {
  const chunks: string[] = [];
  // Complete base64 triples per chunk, below the JS argument count limit.
  const chunkSize = 24 * 1024;
  for (let offset = 0; offset < bytes.byteLength; offset += chunkSize) {
    chunks.push(btoa(String.fromCharCode(...bytes.subarray(offset, offset + chunkSize))));
  }
  return chunks.join('');
}

export function encodeWire(value: unknown): unknown {
  if (value instanceof ArrayBuffer) return { [tag]: WireType.Buffer, data: toBase64(new Uint8Array(value)) };
  if (ArrayBuffer.isView(value)) {
    const bytes = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    return { [tag]: WireType.Bytes, data: toBase64(bytes) };
  }
  if (Array.isArray(value)) return value.map(encodeWire);
  if (!value || typeof value !== 'object' || value instanceof Date) return value;
  const entries = Object.entries(value).map(([key, item]) => [key, encodeWire(item)]);
  if (Object.hasOwn(value, tag)) return { [tag]: WireType.Object, data: entries };
  return Object.fromEntries(entries);
}

export function decodeWire(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(decodeWire);
  if (!value || typeof value !== 'object') return value;
  const record = value as Record<string, unknown>;
  if (record[tag] === WireType.Buffer || record[tag] === WireType.Bytes) {
    if (typeof record.data !== 'string') throw new Error('Invalid binary IPC payload');
    const binary = atob(record.data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return record[tag] === WireType.Buffer ? bytes.buffer : bytes;
  }
  const entries = record[tag] === WireType.Object && Array.isArray(record.data)
    ? record.data : Object.entries(record);
  return Object.fromEntries(entries.map(([key, item]) => [key, decodeWire(item)]));
}
