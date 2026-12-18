#!/usr/bin/env python3
"""Exercise the production switcher handoff with a deterministic task-model boundary."""
from pathlib import Path
import subprocess
import tempfile
repo = Path(__file__).resolve().parents[2]
source = (repo / 'Aster/Remote/RemoteSessionsViewModel.swift').read_text()
start = source.index('    @discardableResult\n    func selectCreateDeviceFromSwitcher')
end = source.index('    func selectCreateDevice(_ device:', start)
method = source[start:end]
harness = '''import Foundation
struct RemoteDesktopDevice: Equatable {
    let deviceId: String
    var hasReadAccess = true
    var connectionStatus = "online"
}
final class Model {
    var isActive = true
    struct Context { let scope = 1 }
    var context: Context? = Context()
    let user: String? = nil
    var deviceConnectionStatuses: [String: String] = [:]
    enum RemoteAuthService { static func ownerKey(for user: String) -> String { user } }
    struct Preferences { func saveSelectedDeviceId(_ id: String, ownerKey: String) {} }
    let devicePreferences = Preferences()
    func loadCachedAgents(on device: RemoteDesktopDevice, scope: Int) {}
    func refreshAgents(on device: RemoteDesktopDevice) {}
    func refreshInputMetadata(on device: RemoteDesktopDevice) {}
    var devices: [RemoteDesktopDevice] = []
    var createDraftDeviceId: String?
    var selections: [String] = []
    func selectCreateDevice(_ device: RemoteDesktopDevice) {
        selections.append(device.deviceId)
        createDraftDeviceId = device.deviceId
    }
METHOD
}
func check(_ value: @autoclosure () -> Bool, _ name: String) {
    precondition(value(), name)
    print("PASS: " + name)
}
let model = Model()
let first = RemoteDesktopDevice(deviceId: "liuzhq")
let offline = RemoteDesktopDevice(deviceId: "offline", connectionStatus: "offline")
check(model.selectCreateDeviceFromSwitcher(first), "select a newly discovered computer")
check(model.devices == [first] && model.selections == ["liuzhq"], "install fresh snapshot before routing selection")
check(model.selectCreateDeviceFromSwitcher(offline), "offline readable computer remains selectable")
check(model.selections == ["liuzhq", "offline"], "handoff invokes existing device switch")
check(model.selectCreateDeviceFromSwitcher(offline) && model.selections.count == 2, "reselecting current computer preserves draft and avoids duplicate selection")
check(model.selectCreateDeviceFromSwitcher(RemoteDesktopDevice(deviceId: "offline", connectionStatus: "online")), "updated status accepted")
check(model.devices.count == 2 && model.devices.last?.connectionStatus == "online", "refresh replaces matching snapshot without duplicate rows")
let before = model.devices
check(!model.selectCreateDeviceFromSwitcher(RemoteDesktopDevice(deviceId: "locked", hasReadAccess: false)), "reject device without read permission")
check(model.devices == before, "rejected device cannot mutate catalog")
model.context = nil
check(!model.selectCreateDeviceFromSwitcher(first), "reject missing account context")
model.context = Model.Context()
model.isActive = false
check(!model.selectCreateDeviceFromSwitcher(first), "reject inactive model after account reset")
check(model.selections.count == 2, "rejected selections never invoke draft-changing handoff")
'''.replace('METHOD', method)
with tempfile.TemporaryDirectory(prefix='device-switcher-regression-') as directory:
    root = Path(directory)
    (root / 'main.swift').write_text(harness)
    subprocess.run(['xcrun', 'swiftc', '-module-cache-path', str(root / 'modules'), str(root / 'main.swift'), '-o', str(root / 'tests')], check=True)
    subprocess.run([str(root / 'tests')], check=True)
