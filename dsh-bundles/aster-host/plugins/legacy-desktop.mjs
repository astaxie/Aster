// The host bundle runs independently of the desktop TypeScript modules.
// These identifiers are only used to read existing profiles and journals.
export const LegacyDesktop = {
  Id: 'lobsterai',
  ToolResult: 'lobsterToolResult',
};

const legacyPrefix = 'plugin:' + LegacyDesktop.Id + '/';

export function desktopRecordType(type) {
  return typeof type === 'string' && type.startsWith(legacyPrefix)
    ? 'plugin:aster/' + type.slice(legacyPrefix.length)
    : type;
}
