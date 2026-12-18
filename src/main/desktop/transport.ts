import { EventEmitter } from 'node:events';
import { createInterface } from 'node:readline';

export const incoming = new EventEmitter();
const pending = new Map<number, (response: { value?: unknown; error?: string }) => void>();
let sequence = 0;

// Reserve the child's stdout for framed messages. The bootstrap redirects console output to stderr.
export function send(message: object): void {
  if (!process.env.ASTER_EXECUTABLE) throw new Error('The GPUI host is unavailable');
  process.stdout.write(JSON.stringify(message) + '\n');
}

export function request<T = any>(message: object): Promise<T> {
  const request = ++sequence;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(request);
      reject(new Error('GPUI request timed out'));
    }, 120_000);
    pending.set(request, ({ value, error }) => {
      clearTimeout(timer);
      if (error) reject(new Error(error));
      else resolve(value as T);
    });
    try {
      send({ ...message, request });
    } catch (error) {
      pending.delete(request);
      clearTimeout(timer);
      reject(error);
    }
  });
}

if (process.env.ASTER_EXECUTABLE && !process.send) {
  const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
  lines.on('line', line => {
    const message = JSON.parse(line);
    if (message.type === 'result') {
      pending.get(message.request)?.(message);
      pending.delete(message.request);
      return;
    }
    incoming.emit(message.type, message);
  });
  lines.once('close', () => {
    for (const finish of pending.values()) finish({ error: 'GPUI disconnected' });
    pending.clear();
    incoming.emit('app', { event: 'quit' });
    setTimeout(() => process.exit(1), 5000).unref();
  });
}
