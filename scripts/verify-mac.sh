#!/bin/bash
# Inspect and launch the exact app that a user would copy from the disk image.
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(node -p "require('./package.json').version")
arch=$(node -p "process.arch")
dmg="outputs/weeklight-$version/OrangeSchedule-$version-mac-$arch.dmg"
test -s "$dmg"
hdiutil verify "$dmg"
mkdir -p _work
mount=$(mktemp -d "$PWD/_work/_verify_disk.XXXXXX")
hdiutil attach -readonly -nobrowse -noautoopen -mountpoint "$mount" "$dmg"
trap 'hdiutil detach "$mount"' EXIT
bundle="$mount/橙子日程.app"
plist="$bundle/Contents/Info.plist"
exe=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleExecutable' "$plist")
test "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$plist")" = "$version"
test "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$plist")" = 'local.weeklight.planner'
test ! -e "$bundle/Contents/Resources/native/WeeklightLayer.exe"
test -L "$mount/Applications"
echo "Minimum OS in built app:"
/usr/libexec/PlistBuddy -c 'Print :LSMinimumSystemVersion' "$plist" || true
codesign --verify --deep --strict --verbose=2 "$bundle"
codesign -dv "$bundle"
export WEEKLIGHT_EXECUTABLE="$bundle/Contents/MacOS/$exe"
test "$(lipo -archs "$WEEKLIGHT_EXECUTABLE")" = "$(uname -m)"
node scripts/verify-package-source.cjs "$bundle/Contents/Resources/app.asar"
npm run test:mac
npm run test:journal
npm run test:updates
