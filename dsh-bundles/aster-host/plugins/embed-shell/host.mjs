// Host-side anchor for `@aster/dsh-embed-shell`.
// Mounting this row allows `@deepseek-ai/dsh-client-modules` to discover and
// serve `./client.js` to DSH web surfaces without touching other `@aster/dsh-bundle`
// host rows.

export const name = 'aster-embed-shell';

export function apply() {
  // No host-side side effects; all chromeless embed logic runs in `./client.js`
  // and activates only when the browser URL carries `#aster-embed=1`.
}
