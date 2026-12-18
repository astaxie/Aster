#!/usr/bin/env bash
set -euo pipefail

# Run from the repository root after downloading this build's artifacts.
tag="v$VERSION"
notes="$RUNNER_TEMP/aster-notes.md"
intro=".github/release-notes/$tag.md"
base="$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/releases/download/$tag"
mac="Aster-darwin-arm64-$VERSION-official.dmg"
windows="Aster-Setup-x64-$VERSION-official.exe"
linux="Aster-linux-x64-$VERSION-official.tar.gz"
android="Aster-$VERSION-android.apk"
iphone="Aster-$MOBILE_VERSION-ios-arm64-unsigned.ipa"
simulator="Aster-$MOBILE_VERSION-ios-simulator-arm64.zip"
files=("$mac" "$windows" "$linux" "$android" "$iphone" "$simulator")

for file in "${files[@]}"; do
  if [[ ! -s "artifacts/$file" ]]; then
    echo "Missing or empty release file: $file" >&2
    exit 1
  fi
done
(
  cd artifacts
  sha256sum "${files[@]}" > SHA256SUMS.txt
)
files+=(SHA256SUMS.txt)

# Resume only a draft created for this commit. Never overwrite a public release.
if gh release view "$tag" --json isDraft,targetCommitish > "$RUNNER_TEMP/release.json" 2>/dev/null; then
  if ! jq -e '.isDraft' "$RUNNER_TEMP/release.json" > /dev/null; then
    echo "$tag is already published."
    exit 0
  fi
  jq -e --arg sha "$GITHUB_SHA" '.targetCommitish == $sha' "$RUNNER_TEMP/release.json" > /dev/null
else
  if git ls-remote --exit-code --tags origin "refs/tags/$tag" > /dev/null; then
    actual=$(gh api "repos/$GITHUB_REPOSITORY/commits/$tag" --jq .sha)
    if [[ "$actual" != "$GITHUB_SHA" ]]; then
      echo "$tag already points to another commit" >&2
      exit 1
    fi
  fi
  {
    if [[ -s "$intro" ]]; then
      cat "$intro"
      echo
    fi
    cat <<MARKDOWN
## 下载与安装

| 平台 | 下载 | 使用说明 |
| --- | --- | --- |
| macOS · Apple Silicon | [DMG]($base/$mac) | 打开后将 Aster 拖入“应用程序”。此版本使用临时签名，未经 Apple 公证。 |
| Windows · x64 | [EXE]($base/$windows) | 运行离线安装程序。此版本未签名，界面需要 WebView2。 |
| Linux · x64 | [tar.gz]($base/$linux) | 解压后运行 linux-x64/aster，需要 GTK 和 WebKitGTK 4.1。 |
| Android 7.0+ | [已签名 APK]($base/$android) | 下载到手机后打开安装。 |
| iPhone / iPad · iOS 15.0+ | [未签名 IPA]($base/$iphone) | 真机安装前须用自己的 Apple 开发者证书和描述文件重新签名。 |
| iOS 模拟器 · Apple Silicon | [ZIP]($base/$simulator) | 解压后将 Aster.app 拖入已启动的 Xcode 模拟器。 |

移动端采用开源访客模式。设备发现、在线会话和远程操作需要接入账号服务并获得桌面授权。

[SHA-256 校验清单]($base/SHA256SUMS.txt) · [对应源码]($GITHUB_SERVER_URL/$GITHUB_REPOSITORY/tree/$GITHUB_SHA)

MARKDOWN
    gh api "repos/$GITHUB_REPOSITORY/releases/generate-notes" -f tag_name="$tag" \
      -f target_commitish="$GITHUB_SHA" --jq .body
  } > "$notes"
  flags=()
  if [[ "$VERSION" == *-* ]]; then flags+=(--prerelease); fi
  gh release create "$tag" --draft --target "$GITHUB_SHA" --title "Aster $tag" \
    --notes-file "$notes" "${flags[@]}"
fi

gh release upload "$tag" "${files[@]/#/artifacts/}" --clobber
# Compare the complete set, including the checksum file, before making it public.
release_id=$(gh release view "$tag" --json databaseId --jq .databaseId)
gh api "repos/$GITHUB_REPOSITORY/releases/$release_id/assets" --jq '.[] | [(.digest | sub("^sha256:"; "")), .name] | join("  ")' \
  | sort > "$RUNNER_TEMP/uploaded.txt"
(
  cd artifacts
  sha256sum "${files[@]}" | sort | diff -u - "$RUNNER_TEMP/uploaded.txt"
)
gh release edit "$tag" --draft=false
