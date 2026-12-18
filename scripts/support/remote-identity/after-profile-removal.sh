#!/bin/sh
# Run after quitting Aster and explicitly deleting its default macOS data folder.
set -eu
[ "$(uname -s)" = Darwin ] && [ "$#" = 1 ] && [ "$1" = --delete-app-data ] || exit 2
cd -P "$HOME/Library/Application Support"
if [ -e Aster ] || [ -L Aster ]; then
  echo "Aster data still exists. Remote credentials were preserved." >&2
  exit 1
fi

# Same SHA-256 of the real userData path (UTF-8, no trailing newline) as installationIdentity.ts.
profile=$(printf '%s' "$PWD/Aster" | /usr/bin/shasum -a 256)
profile=${profile%% *}
[ "${#profile}" = 64 ] || exit 1
case "$profile" in *[!0-9a-f]*) exit 1 ;; esac

remove_profile() {
  [ ! -L "$1" ] || return 1
  /bin/rm -rf -- "$1/$profile"
}

remove_profile Aster-remote-identity
[ ! -L Aster-remote-restores ] || exit 1
for namespace in Aster-remote-restores/*; do
  [ -d "$namespace" ] && [ ! -L "$namespace" ] || continue
  case "${namespace##*/}" in *[!0-9a-f-]*) continue ;; esac
  printf '%s\n' "${namespace##*/}" | /usr/bin/grep -Eq '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' || continue
  remove_profile "$namespace/Aster-remote-identity"
done
