/** Previous releases cached remote descriptions, examples and connection settings. */
export function clearLegacyMcpMarketplaceCache(host: { localStorage: Pick<Storage, 'removeItem'> }): void {
  try {
    const storage = host.localStorage;
    storage.removeItem('mcpMarketplaceCache.v1');
    storage.removeItem('mcpMarketplaceCache.v2:prod');
    storage.removeItem('mcpMarketplaceCache.v2:test');
  } catch {
    // The bundled catalog also works when the WebView disables localStorage.
  }
}
