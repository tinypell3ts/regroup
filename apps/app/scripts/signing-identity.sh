#!/bin/sh
# Prints the code-signing identity to sign macOS builds with:
# REGROUP_SIGNING_IDENTITY if it's set, otherwise an Apple Development
# certificate if there is one, otherwise the first code-signing
# certificate in the keychain. Prints nothing if there isn't one.
#
# The keychain only lets the app that saved the session token read it
# without asking. It knows an app by its signature, and for an app whose
# certificate has an Apple team (an Apple Development certificate, free
# with any Apple ID, has one) by that team, which stays the same across
# rebuilds. With no team (unsigned, or a self-signed certificate) it goes
# by the exact build, so macOS asks again after a rebuild.
if [ -n "$REGROUP_SIGNING_IDENTITY" ]; then
  echo "$REGROUP_SIGNING_IDENTITY"
else
  identities="$(security find-identity -p codesigning 2>/dev/null | grep -E '^ *[0-9]+\) [0-9A-F]{40} ')"
  { echo "$identities" | grep '"Apple Development: '; echo "$identities"; } | awk 'NF { print $2; exit }'
fi
