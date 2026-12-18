#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 3 || ! $1 =~ ^[0-9]+\.[0-9]+\.[0-9]+$ || ! $2 =~ ^[1-9][0-9]*$ || -z $3 ]]; then
  echo "Usage: $0 VERSION BUILD_NUMBER OUTPUT_DIR" >&2
  exit 2
fi
version=$1
build_number=$2
mkdir -p -- "$3"
output_dir=$(cd -- "$3" && pwd -P)

cd "$(dirname "$0")/.."
export ASTER_BUILD=public
./scripts/audit_open_source.sh
if ! cmp -s Podfile.lock Pods/Manifest.lock; then
  echo 'Run ASTER_BUILD=public bundle exec pod install --deployment in apps/ios first.' >&2
  exit 1
fi

# Use only the public configuration, even on a Mac with local signing overrides.
work=$(mktemp -d "${TMPDIR:-/tmp}/aster-ios.XXXXXX")
trap 'rm -rf "$work"' EXIT
mkdir "$work/Config"
cp Config/{Shared,App-Debug,App-Release}.xcconfig "$work/Config/"
rsync -a --exclude xcuserdata --exclude .DS_Store Aster Aster.xcodeproj Aster.xcworkspace \
  LICENSE NOTICE Podfile.lock Pods "$work/"
cd "$work"

build_app() {
  local platform=$1 sdk=$2 signing=$3
  local app="$work/DerivedData/Build/Products/Release-$sdk/Aster.app"
  echo "Building Aster $version ($build_number) for $platform"
  xcodebuild -quiet -workspace Aster.xcworkspace -scheme Aster -configuration Release \
    -destination "generic/platform=$platform" -derivedDataPath "$work/DerivedData" \
    -onlyUsePackageVersionsFromResolvedFile ARCHS=arm64 \
    MARKETING_VERSION="$version" CURRENT_PROJECT_VERSION="$build_number" \
    CODE_SIGNING_ALLOWED="$signing" CODE_SIGN_IDENTITY=- DEVELOPMENT_TEAM= build

  if [[ $(plutil -extract CFBundleIdentifier raw "$app/Info.plist") != com.example.aster ||
        $(plutil -extract CFBundleShortVersionString raw "$app/Info.plist") != "$version" ||
        $(plutil -extract CFBundleVersion raw "$app/Info.plist") != "$build_number" ||
        $(plutil -extract DTPlatformName raw "$app/Info.plist") != "$sdk" ||
        $(xcrun lipo -archs "$app/Aster") != arm64 || -e "$app/embedded.mobileprovision" ]]; then
    echo "Unexpected $platform application metadata, architecture or provisioning profile." >&2
    exit 1
  fi
}

ipa="Aster-$version-ios-arm64-unsigned.ipa"
sim_zip="Aster-$version-ios-simulator-arm64.zip"
products="$work/DerivedData/Build/Products"
build_app iOS iphoneos NO
mkdir Payload
mv "$products/Release-iphoneos/Aster.app" Payload/
if [[ -e Payload/Aster.app/_CodeSignature ]]; then
  echo 'Unexpected signature on the unsigned device build.' >&2
  exit 1
fi
ditto -c -k --norsrc --keepParent Payload "$ipa"

build_app 'iOS Simulator' iphonesimulator YES
sim_app="$products/Release-iphonesimulator/Aster.app"
codesign --verify --deep --strict "$sim_app"
ditto -c -k --norsrc --keepParent "$sim_app" "$sim_zip"
unzip -tq "$ipa"
unzip -tq "$sim_zip"
mv "$ipa" "$sim_zip" "$output_dir/"
