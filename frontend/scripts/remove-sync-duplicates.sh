#!/bin/bash
# iCloud Drive (Desktop & Documents sync) leaves conflict copies such as
# "index 2.html" or "config 3.xml" when the build rewrites files quickly.
# Android refuses to build with them, so delete them from build output and the
# generated native web folders. Real project files never contain " <digit>".
cd "$(dirname "$0")/.." || exit 1

for dir in out .next android/app/src/main/assets/public android/app/src/main/res/xml \
  android/capacitor-cordova-android-plugins ios/App/App/public ios/App/App; do
  [ -d "$dir" ] && find "$dir" -maxdepth 6 -depth -name '* [0-9]*' -exec rm -rf {} +
done
exit 0
