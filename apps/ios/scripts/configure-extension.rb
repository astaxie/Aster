#!/usr/bin/env ruby
# Rebase the extension's signing resources for a nested checkout.
require "xcodeproj"
root = File.realpath(ARGV.fetch(0))
config = File.read(File.join(root, "Config", "Internal.xcconfig"))
config = config.gsub(%r{\$\(SRCROOT\)/\.\./[^/]+/}, "#{root}/")
plist_path = config[/^ASTER_INFOPLIST_FILE\s*=\s*(.+)$/, 1].to_s.strip
entitlements = config[/^ASTER_CODE_SIGN_ENTITLEMENTS\s*=\s*(.+)$/, 1].to_s.strip
abort "Missing extension signing resources" unless File.file?(plist_path) && File.file?(entitlements)
host = ENV["ASTER_TEST_API_HOST"].to_s.strip
unless host.empty?
  info = Xcodeproj::Plist.read_from_path(plist_path)
  info["AsterTestAPIHost"] = host
  Xcodeproj::Plist.write_to_path(info, "Config/Local-Info.plist")
  config = config.sub(/^ASTER_INFOPLIST_FILE\s*=.*$/, 'ASTER_INFOPLIST_FILE = Config/Local-Info.plist')
end
File.write("Config/Local.xcconfig", config)
