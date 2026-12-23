#!/usr/bin/env bash
# Builds the phone app for the iPhone simulator. The native part takes about half an hour and is kept between runs
# (LOOK_APP exists already); then only the app's own code is bundled into it again.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ ! -d "$LOOK_APP" ]; then
  npx expo prebuild --platform ios --no-install
  (cd ios && pod install)
  xcodebuild -workspace ios/Hevalo.xcworkspace -scheme Hevalo -configuration Release -sdk iphonesimulator \
    -destination 'generic/platform=iOS Simulator' -derivedDataPath ios/build ARCHS="arm64 x86_64" ONLY_ACTIVE_ARCH=NO \
    COMPILER_INDEX_STORE_ENABLE=NO CODE_SIGN_IDENTITY=- CODE_SIGN_STYLE=Manual DEVELOPMENT_TEAM= -quiet
  mkdir -p "$(dirname "$LOOK_APP")"
  cp -R ios/build/Build/Products/Release-iphonesimulator/Hevalo.app "$LOOK_APP"
else
  npx expo export:embed --platform ios --dev false --entry-file index.ts --bundle-output "$LOOK_APP/main.js" --assets-dest "$LOOK_APP" --reset-cache
  ../node_modules/hermes-compiler/hermesc/osx-bin/hermesc -emit-binary -O -out "$LOOK_APP/main.jsbundle" "$LOOK_APP/main.js"
  rm "$LOOK_APP/main.js"
fi
