import { execFile } from 'node:child_process';

export const AppleReadError = {
  Denied: 'ACCESS_DENIED',
  Missing: 'MAIL_NOT_FOUND',
  Timeout: 'TIMEOUT',
  Failed: 'READ_FAILED',
} as const;

// Only the bundled function body is code. Queries and message IDs travel over stdin.
export function runJxa(script: string, input: unknown, signal: AbortSignal): Promise<unknown> {
  if (signal.aborted) return Promise.reject(new Error(AppleReadError.Failed));

  const source = `
    ObjC.import('Foundation');
    function execute(input) {
      ${script}
    }
    function run() {
      try {
        const data = $.NSFileHandle.fileHandleWithStandardInput.readDataToEndOfFile;
        const text = ObjC.unwrap($.NSString.alloc.initWithDataEncoding(data, $.NSUTF8StringEncoding));
        return JSON.stringify({ result: execute(JSON.parse(text)) });
      } catch (error) {
        const number = Number(error.errorNumber);
        let code = error.message;
        if (number === -1743 || number === -1744) code = '${AppleReadError.Denied}';
        if (number === -1712) code = '${AppleReadError.Timeout}';
        return JSON.stringify({ error: code });
      }
    }`;

  return new Promise((resolve, reject) => {
    const child = execFile('/usr/bin/osascript', ['-l', 'JavaScript', '-e', source], {
      signal, timeout: 45_000, maxBuffer: 1024 * 1024, encoding: 'utf8',
    }, (error, stdout) => {
      // Never propagate subprocess output or command lines to MCP errors and logs.
      if (error) {
        reject(new Error(error.killed && !signal.aborted ? AppleReadError.Timeout : AppleReadError.Failed));
        return;
      }
      try {
        const response = JSON.parse(stdout);
        if (Object.hasOwn(response, 'result')) {
          resolve(response.result);
          return;
        }
        const code = Object.values(AppleReadError).find(value => value === response.error);
        reject(new Error(code ?? AppleReadError.Failed));
      } catch {
        reject(new Error(AppleReadError.Failed));
      }
    });
    child.stdin?.on('error', () => reject(new Error(AppleReadError.Failed)));
    child.stdin?.end(JSON.stringify(input));
  });
}
