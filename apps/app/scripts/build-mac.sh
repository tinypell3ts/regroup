#!/bin/sh
# Builds the macOS app, signed with the same identity as `tauri dev`
# (see signing-identity.sh), so it reads the same keychain item without
# asking. Extra arguments go to `tauri build`, for example --debug.
set -e
identity="$("$(dirname "$0")/signing-identity.sh")"
if [ -z "$identity" ]; then
  echo "build-mac: no code-signing certificate found; the app will be signed ad hoc" >&2
else
  export APPLE_SIGNING_IDENTITY="$identity"
fi
exec bunx tauri build --bundles app "$@"
