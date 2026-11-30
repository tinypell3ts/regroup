#!/bin/sh
# Cargo's runner on macOS (src-tauri/.cargo/config.toml): signs the
# binary it just built with the same identity every time, under the
# development build's id (`cargo run` only ever runs the development
# build), then runs it. Without an identity it runs it as it is.
binary="$1"
shift
identity="$("$(dirname "$0")/signing-identity.sh")"
if [ -n "$identity" ]; then
  codesign --force --sign "$identity" --identifier local.regroup.planner.dev "$binary" >/dev/null 2>&1 ||
    echo "run-signed: couldn't sign $binary with $identity; running it unsigned" >&2
fi
exec "$binary" "$@"
