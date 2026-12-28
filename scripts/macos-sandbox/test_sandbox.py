import importlib.util
import json
from pathlib import Path
import plistlib
import tempfile
import unittest
from unittest.mock import patch

SCRIPT = Path(__file__).with_name('sandbox.py')
spec = importlib.util.spec_from_file_location('csp_sandbox', SCRIPT)
sandbox = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sandbox)
GOLDEN_ID = '11111111-1111-4111-8111-111111111111'
SESSION_ID = '22222222-2222-4222-8222-222222222222'
NAME = 'CSP-Disposable-' + 'a' * 32


class CleanupSafetyTests(unittest.TestCase):
    def setUp(self):
        parent = sandbox.ROOT / 'local/csp-macos-sandbox'
        parent.mkdir(parents=True, exist_ok=True)
        self.temp = tempfile.TemporaryDirectory(dir=parent)
        self.root = Path(self.temp.name)
        self.golden = self.root / 'golden.json'
        self.session = self.root / 'session.json'
        self.golden.write_text(json.dumps({'id': GOLDEN_ID}))
        self.session.write_text(json.dumps({'name': NAME, 'id': SESSION_ID}))
        self.patches = [patch.object(sandbox, 'GOLDEN', self.golden),
                        patch.object(sandbox, 'SESSION', self.session)]
        for item in self.patches:
            item.start()

    def tearDown(self):
        for item in reversed(self.patches):
            item.stop()
        self.temp.cleanup()

    def test_never_delete_golden_uuid(self):
        self.session.write_text(json.dumps({'name': NAME, 'id': GOLDEN_ID}))
        with patch.object(sandbox, 'vm_list', return_value={GOLDEN_ID: {'name': NAME, 'status': 'stopped'}}), \
             patch.object(sandbox, 'command') as cmd:
            with self.assertRaisesRegex(RuntimeError, 'identity'):
                sandbox.cleanup_locked()
            cmd.assert_not_called()
            self.assertTrue(self.session.exists())

    def test_running_session_is_retained(self):
        items = {SESSION_ID: {'name': NAME, 'status': 'started'}}
        location = Path.home() / 'Library/Containers/com.utmapp.UTM/Data/Documents' / (NAME + '.utm')
        with patch.object(sandbox, 'vm_list', return_value=items), \
             patch.object(sandbox, 'vm_path', return_value=location), patch.object(sandbox, 'command') as cmd:
            with self.assertRaisesRegex(RuntimeError, 'not stopped'):
                sandbox.cleanup_locked()
            cmd.assert_not_called()
            self.assertTrue(self.session.exists())

    def test_delete_failure_preserves_recovery_record(self):
        items = {SESSION_ID: {'name': NAME, 'status': 'stopped'}}
        location = Path.home() / 'Library/Containers/com.utmapp.UTM/Data/Documents' / (NAME + '.utm')
        with patch.object(sandbox, 'vm_list', return_value=items), \
             patch.object(sandbox, 'vm_path', return_value=location), \
             patch.object(sandbox, 'command', side_effect=RuntimeError('UTM deletion failed')):
            with self.assertRaisesRegex(RuntimeError, 'deletion failed'):
                sandbox.cleanup_locked()
            self.assertTrue(self.session.exists())

    def test_unexpected_package_path_is_retained(self):
        items = {SESSION_ID: {'name': NAME, 'status': 'stopped'}}
        with patch.object(sandbox, 'vm_list', return_value=items), \
             patch.object(sandbox, 'vm_path', return_value=self.root / (NAME + '.utm')), \
             patch.object(sandbox, 'command') as cmd:
            with self.assertRaisesRegex(RuntimeError, 'expected UTM-managed location'):
                sandbox.cleanup_locked()
            cmd.assert_not_called()

    def test_missing_registration_retains_recovery_record(self):
        with patch.object(sandbox, 'vm_list', return_value={}), patch.object(sandbox, 'command') as cmd:
            with self.assertRaisesRegex(RuntimeError, 'record retained'):
                sandbox.cleanup_locked()
            cmd.assert_not_called()
            self.assertTrue(self.session.exists())

    def test_only_verified_stopped_session_is_deleted(self):
        items = {SESSION_ID: {'name': NAME, 'status': 'stopped'}}
        location = Path.home() / 'Library/Containers/com.utmapp.UTM/Data/Documents' / (NAME + '.utm')
        with patch.object(sandbox, 'vm_list', side_effect=[items, {}]), \
             patch.object(sandbox, 'vm_path', return_value=location), patch.object(sandbox, 'command') as cmd:
            self.assertEqual(sandbox.cleanup_locked(), 'Stopped session deleted')
            cmd.assert_called_once_with(str(sandbox.CTL), 'delete', SESSION_ID)
            self.assertFalse(self.session.exists())


class GoldenSafetyTests(unittest.TestCase):
    def setUp(self):
        parent = sandbox.ROOT / 'local/csp-macos-sandbox'
        parent.mkdir(parents=True, exist_ok=True)
        self.temp = tempfile.TemporaryDirectory(dir=parent)
        self.home = Path(self.temp.name)
        self.package = self.home / 'Documents/CSP-Sandbox-VMs/CSP-Golden.utm'
        self.data = self.package / 'Data'
        self.data.mkdir(parents=True)
        self.disk = self.data / 'disk.img'
        with self.disk.open('wb') as stream:
            stream.truncate(32 * 1024**3)
        self.aux = self.data / 'AuxiliaryStorage'
        self.aux.write_bytes(b'auxiliary')
        self.config = {
            'Backend': 'Apple', 'Information': {'UUID': GOLDEN_ID},
            'System': {'Architecture': 'aarch64', 'Boot': {'OperatingSystem': 'macOS'},
                       'CPUCount': 4, 'MemorySize': 12288,
                       'MacPlatform': {'AuxiliaryStoragePath': 'AuxiliaryStorage'}},
            'Virtualization': {'ClipboardSharing': False, 'AudioInput': False},
            'Drive': [{'ImageName': 'disk.img'}], 'Network': [{'Mode': 'Shared'}],
        }
        self.write_config()

    def write_config(self):
        with (self.package / 'config.plist').open('wb') as stream:
            plistlib.dump(self.config, stream)

    def tearDown(self):
        self.temp.cleanup()

    def inspect(self, protect=False):
        items = {GOLDEN_ID: {'name': 'Golden', 'status': 'stopped'}}
        with patch.object(Path, 'home', return_value=self.home), \
             patch.object(sandbox, 'vm_list', return_value=items), \
             patch.object(sandbox, 'vm_path', return_value=self.package), \
             patch.object(sandbox, 'command', return_value='0'), \
             patch.object(sandbox, 'digest', return_value='digest'):
            return sandbox.inspect_golden(GOLDEN_ID, protect=protect)

    def test_seal_makes_disk_and_auxiliary_read_only(self):
        self.inspect(protect=True)
        self.assertFalse(self.disk.stat().st_mode & 0o222)
        self.assertFalse(self.aux.stat().st_mode & 0o222)

    def test_host_share_is_rejected(self):
        self.config['SharedDirectory'] = [{'Path': '/personal'}]
        self.write_config()
        with self.assertRaisesRegex(RuntimeError, 'isolation'):
            self.inspect(protect=True)


if __name__ == '__main__':
    unittest.main()
