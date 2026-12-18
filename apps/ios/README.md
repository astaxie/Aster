# Aster iOS

[简体中文](README_zh.md)

Aster iOS is the mobile companion to [Aster Desktop](../../README.md). The desktop runs the agents. The iOS client is designed to view sessions, follow task progress, and send commands to authorized computers.

**Public build availability.** You can use guest mode or sign in to your Aster account through the iOS system browser. The app opens `/login` on the configured API origin and receives the `aster://auth/callback` redirect in the authentication session. Device discovery and remote sessions require a backend that implements the remote APIs. Client telemetry is off by default.

## Quick start

1. Install Xcode with the **iOS 27.1 SDK or later**. The project has been verified with **Xcode 27.2**. The app deployment target is **iOS 15.0**.
2. Install Ruby and Bundler. The lockfile uses Bundler `1.17.2` and CocoaPods `1.12.1`. Clone this repository using its **Code** menu, then enter the checkout directory.
3. Install the public dependencies and open the workspace.

```sh
cd apps/ios
bundle install --path vendor/bundle
ASTER_BUILD=public bundle exec pod install --deployment
open Aster.xcworkspace
```

In Xcode, select the **Aster** scheme and an installed iOS simulator, then choose **Run**.

The **Aster** scheme builds `Aster.app`. For a physical device, create `Config/Local.xcconfig` with your own bundle identifier and signing team. Trust your Mac and enable Developer Mode on the device.

```xcconfig
ASTER_BUNDLE_IDENTIFIER = com.example.aster
ASTER_DEVELOPMENT_TEAM = YOUR_TEAM_ID
```

## Tests

Run the shared test scheme on an installed simulator. Run `xcrun simctl list devices available` and replace `SIMULATOR_UDID` below with a device ID from the list.

```sh
xcodebuild test \
  -workspace Aster.xcworkspace \
  -scheme AsterTests \
  -destination 'platform=iOS Simulator,id=SIMULATOR_UDID'
```

## Development and contributions

For an iOS-only checkout, run the following once from the repository root to enable the staged-file audit. If you use desktop Husky or custom Git hooks, keep that setup and call `apps/ios/.githooks/pre-commit` from your existing pre-commit hook if needed.

```sh
cd "$(git rev-parse --show-toplevel)"
hook=$(git rev-parse --git-path hooks/pre-commit)
if ! git config --get core.hooksPath >/dev/null && [ ! -e "$hook" ] && [ ! -L "$hook" ]; then
  mkdir -p "$(dirname "$hook")"
  printf '%s\n' '#!/bin/sh' 'exec apps/ios/.githooks/pre-commit' > "$hook"
  chmod +x "$hook"
fi
```

- [Remote-control protocol](docs/remote-control.md) describes version negotiation, session reads, and file delivery.
- [Duo layout](Config/DUO-ADAPTATION.md) describes adaptive layout and simulator checks.
- [Client telemetry and privacy](docs/privacy.md) explains the opt-in behavior.
- [Model icons](docs/model-icons.md) describes the catalog mapping and icon assets.

Use the repository’s **Issues** tab for bugs and feature requests. For UI pull requests, include before-and-after screenshots with sample data. For protocol and recovery changes, describe compatibility and include the relevant test results. Share only redacted log excerpts in public issues.


Authorized developers can use the [extension build instructions](docs/extension.md) in a separate development checkout.

## License

The project uses the [Apache License 2.0](LICENSE). See [NOTICE](NOTICE) for upstream attribution and license terms. Third-party code and assets retain their respective licenses.
