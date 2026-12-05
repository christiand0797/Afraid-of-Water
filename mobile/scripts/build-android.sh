#!/usr/bin/env bash
# Builds an Android task without assuming the caller's shell understands "./".
# Usage: bash scripts/build-android.sh [bundleRelease|assembleDebug|...]
set -euo pipefail

cd "$(dirname "$0")/.."
TASK="${1:-bundleRelease}"
shift || true

npm run sync:android
cd android
if [ -x ./gradlew ]; then
  ./gradlew "$TASK" "$@"
else
  bash gradlew "$TASK" "$@"
fi
