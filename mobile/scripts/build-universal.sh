#!/usr/bin/env bash
# Build one installable APK from the signed release bundle.
#
# Needs bundletool and the same four signing variables as the Gradle release
# build. apksigner is taken from the newest Android build-tools.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BUNDLETOOL_JAR="${BUNDLETOOL_JAR:-$ROOT/bundletool.jar}"
AAB="${1:-$ROOT/android/app/build/outputs/bundle/release/app-release.aab}"
OUT="${2:-$ROOT/dist/pawsitive-1.0.0-universal.apk}"
APKS="${TMPDIR:-/tmp}/pawsitive-universal.apks"

# Java needs Windows paths under Git Bash; cygpath is a no-op elsewhere.
java_path() {
  if command -v cygpath >/dev/null 2>&1; then cygpath -m "$1"; else printf '%s\n' "$1"; fi
}

for v in PAWS_ANDROID_KEYSTORE PAWS_ANDROID_KEYSTORE_PASSWORD PAWS_ANDROID_KEY_ALIAS PAWS_ANDROID_KEY_PASSWORD; do
  if [ -z "${!v:-}" ]; then
    echo "Missing $v (see the signing section of mobile/README.md)" >&2
    exit 1
  fi
done

if [ ! -f "$BUNDLETOOL_JAR" ]; then
  echo "Set BUNDLETOOL_JAR to bundletool-all-*.jar (see mobile/README.md)" >&2
  exit 1
fi
if [ ! -f "$AAB" ]; then
  echo "Release bundle not found: $AAB" >&2
  exit 1
fi

SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-${LOCALAPPDATA:+$LOCALAPPDATA/Android/Sdk}}}"
APKSIGNER_JAR="$(ls -d "$SDK"/build-tools/*/lib/apksigner.jar 2>/dev/null | sort -V | tail -1 || true)"
if [ -z "$APKSIGNER_JAR" ]; then
  echo "apksigner.jar not found under $SDK/build-tools (set ANDROID_HOME)" >&2
  exit 1
fi

mkdir -p "$(dirname "$OUT")"
PW_DIR="$(mktemp -d)"
cleanup() { rm -rf "$APKS" "$PW_DIR"; }
trap cleanup EXIT

# bundletool accepts pass: or file: only; keep the passwords off the command line.
KS_PASS_FILE="$PW_DIR/ks-pass"
KEY_PASS_FILE="$PW_DIR/key-pass"
(umask 077; printf '%s\n' "$PAWS_ANDROID_KEYSTORE_PASSWORD" > "$KS_PASS_FILE")
(umask 077; printf '%s\n' "$PAWS_ANDROID_KEY_PASSWORD" > "$KEY_PASS_FILE")

echo "Building universal APK from $AAB"
java -jar "$BUNDLETOOL_JAR" build-apks \
  --bundle="$(java_path "$AAB")" \
  --output="$(java_path "$APKS")" \
  --mode=universal \
  --ks="$(java_path "$PAWS_ANDROID_KEYSTORE")" \
  --ks-key-alias="$PAWS_ANDROID_KEY_ALIAS" \
  --ks-pass="file:$(java_path "$KS_PASS_FILE")" \
  --key-pass="file:$(java_path "$KEY_PASS_FILE")" \
  --overwrite

unzip -p "$APKS" universal.apk > "$OUT"
java -jar "$APKSIGNER_JAR" verify --print-certs "$(java_path "$OUT")"
echo "Wrote $OUT"
