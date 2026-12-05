#!/usr/bin/env bash
# Builds a signed App Store IPA on a Mac that is signed into Xcode with an
# Apple Developer team. Run: APPLE_TEAM_ID=ABCDE12345 npm run ios:export
set -euo pipefail

cd "$(dirname "$0")/.."

if [ -z "${APPLE_TEAM_ID:-}" ]; then
  echo "Set APPLE_TEAM_ID to your Apple Developer team id, e.g. APPLE_TEAM_ID=ABCDE12345 npm run ios:export" >&2
  exit 1
fi

npm run sync:ios

cd ios/App
rm -rf build/Pawsitive.xcarchive build/ipa

xcodebuild \
  -project App.xcodeproj \
  -scheme App \
  -configuration Release \
  -sdk iphoneos \
  -destination 'generic/platform=iOS' \
  -archivePath build/Pawsitive.xcarchive \
  -allowProvisioningUpdates \
  DEVELOPMENT_TEAM="$APPLE_TEAM_ID" \
  archive

xcodebuild \
  -exportArchive \
  -archivePath build/Pawsitive.xcarchive \
  -exportOptionsPlist ../../ExportOptions.plist \
  -exportPath build/ipa \
  -allowProvisioningUpdates

ls -lh build/ipa
echo "Signed IPA: mobile/ios/App/build/ipa/Pawsitive.ipa"
