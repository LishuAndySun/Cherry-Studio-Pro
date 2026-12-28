#!/usr/bin/env python3
"""Manage CSP's UTM disposable test sessions; never start or delete the golden VM."""

import argparse
import contextlib
import fcntl
import hashlib
import json
import os
from pathlib import Path
import plistlib
import re
import subprocess
import sys
import time
import uuid

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / 'local/csp-macos-sandbox'
STATE = DATA / 'state'
EXPORTS = DATA / 'exports'
CTL = ROOT / 'local/csp-macos-sandbox-preflight/UTM.app/Contents/MacOS/utmctl'
GOLDEN = STATE / 'golden.json'
SESSION = STATE / 'session.json'
NAME_PREFIX = 'CSP-Disposable-'
UUID_RE = re.compile(r'^[0-9A-Fa-f]{8}(?:-[0-9A-Fa-f]{4}){3}-[0-9A-Fa-f]{12}$')


def command(*args):
    return subprocess.run(args, text=True, capture_output=True, check=True, timeout=180).stdout.strip()


def valid_id(value):
    if not isinstance(value, str) or not UUID_RE.fullmatch(value):
        raise ValueError('Invalid VM UUID')
    return value.upper()


def vm_list():
    result = {}
    for line in command(str(CTL), 'list').splitlines()[1:]:
        fields = line.split(maxsplit=2)
        if len(fields) != 3:
            raise RuntimeError('Unexpected UTM list output')
        result[valid_id(fields[0])] = {'status': fields[1].lower(), 'name': fields[2]}
    return result


def vm_path(vm_id):
    vm_id = valid_id(vm_id)
    script = f'tell application "UTM" to set p to file of virtual machine id "{vm_id}"'
    return Path(command('/usr/bin/osascript', '-e', script, '-e', 'return POSIX path of p')).resolve(strict=True)


def save(path, value):
    temp = path.with_suffix('.tmp')
    with temp.open('w', encoding='utf-8') as stream:
        json.dump(value, stream, indent=2)
        stream.write('\n')
        stream.flush()
        os.fsync(stream.fileno())
    os.replace(temp, path)


def read(path):
    with path.open(encoding='utf-8') as stream:
        return json.load(stream)


@contextlib.contextmanager
def lock():
    STATE.mkdir(parents=True, mode=0o700, exist_ok=True)
    with (STATE / 'lock').open('a') as stream:
        fcntl.flock(stream, fcntl.LOCK_EX)
        yield


def digest(path):
    h = hashlib.sha256()
    with path.open('rb') as stream:
        while chunk := stream.read(8 * 1024 * 1024):
            h.update(chunk)
    return h.hexdigest()


def inspect_golden(vm_id, protect=False):
    vm_id = valid_id(vm_id)
    items = vm_list()
    if vm_id not in items or items[vm_id]['status'] != 'stopped':
        raise RuntimeError('Golden VM must be registered and stopped')
    package = vm_path(vm_id)
    golden_location = (Path.home() / 'Documents/CSP-Sandbox-VMs/CSP-Golden.utm').resolve()
    if package != golden_location:
        raise RuntimeError('Golden package must be at the designated external VM location')
    with (package / 'config.plist').open('rb') as stream:
        config = plistlib.load(stream)
    system, virt = config['System'], config['Virtualization']
    shares_script = f'tell application "UTM" to get count of registry of virtual machine id "{vm_id}"'
    if command('/usr/bin/osascript', '-e', shares_script) != '0':
        raise RuntimeError('Golden VM has registered host shares')
    if (config['Backend'] != 'Apple' or config['Information']['UUID'].upper() != vm_id
            or system['Architecture'] != 'aarch64'
            or system['Boot']['OperatingSystem'] != 'macOS' or system['CPUCount'] != 4
            or system['MemorySize'] != 12288 or config.get('SharedDirectory')
            or virt.get('ClipboardSharing') or virt.get('AudioInput')):
        raise RuntimeError('Golden VM does not satisfy required resource or isolation settings')
    if len(config['Drive']) != 1 or len(config['Network']) != 1 or config['Network'][0]['Mode'] != 'Shared':
        raise RuntimeError('Golden VM must have one disk and one shared NAT network')
    disk = (package / 'Data' / config['Drive'][0]['ImageName']).resolve(strict=True)
    if disk.parent != (package / 'Data').resolve() or disk.stat().st_size != 32 * 1024**3:
        raise RuntimeError('Golden disk is outside the package or not exactly 32 GiB')
    aux = (package / 'Data' / system['MacPlatform']['AuxiliaryStoragePath']).resolve(strict=True)
    if aux.parent != (package / 'Data').resolve():
        raise RuntimeError('Golden auxiliary storage is outside the package')
    if protect:
        for path in (disk, aux):
            path.chmod(path.stat().st_mode & ~0o222)
    if disk.stat().st_mode & 0o222 or aux.stat().st_mode & 0o222:
        raise RuntimeError('Golden disk and auxiliary storage must be read-only')
    return {'id': vm_id, 'path': str(package), 'disk': str(disk),
            'config_sha256': digest(package / 'config.plist'), 'disk_sha256': digest(disk),
            'aux_sha256': digest(aux)}


def verify_golden():
    sealed = read(GOLDEN)
    current = inspect_golden(sealed['id'])
    if current != sealed:
        raise RuntimeError('Golden image or configuration changed since sealing')
    return sealed


def resolve_session(record, golden, items):
    name = record['name']
    if not re.fullmatch(NAME_PREFIX + r'[0-9a-f]{32}', name):
        raise RuntimeError('Invalid managed-session name')
    matches = [key for key, value in items.items() if value['name'] == name]
    if len(matches) > 1:
        raise RuntimeError('Ambiguous session name')
    if not matches:
        return None
    vm_id = matches[0]
    if vm_id == golden['id'] or (record.get('id') and valid_id(record['id']) != vm_id):
        raise RuntimeError('Session identity does not match its record')
    package = vm_path(vm_id)
    utm_documents = Path.home() / 'Library/Containers/com.utmapp.UTM/Data/Documents'
    if not package.is_relative_to(utm_documents.resolve()) or package.name != name + '.utm':
        raise RuntimeError('Session package is not at its expected UTM-managed location')
    return vm_id


def make_session_writable(vm_id):
    package = vm_path(vm_id)
    with (package / 'config.plist').open('rb') as stream:
        config = plistlib.load(stream)
    system, virt = config['System'], config['Virtualization']
    shares_script = f'tell application "UTM" to get count of registry of virtual machine id "{valid_id(vm_id)}"'
    if (command('/usr/bin/osascript', '-e', shares_script) != '0' or config.get('SharedDirectory')
            or virt.get('ClipboardSharing') or virt.get('AudioInput') or config['Backend'] != 'Apple'
            or system['CPUCount'] != 4 or system['MemorySize'] != 12288
            or system['Boot']['OperatingSystem'] != 'macOS' or len(config['Network']) != 1
            or config['Network'][0]['Mode'] != 'Shared'):
        raise RuntimeError('Session configuration violates resource or isolation requirements')
    data = (package / 'Data').resolve()
    if len(config['Drive']) != 1:
        raise RuntimeError('Unexpected session disk count')
    names = [config['Drive'][0]['ImageName'], config['System']['MacPlatform']['AuxiliaryStoragePath']]
    for name in names:
        path = (data / name).resolve(strict=True)
        if path.parent != data or not path.is_file():
            raise RuntimeError('Session disk or auxiliary storage is outside its package')
        if name == names[0] and path.stat().st_size != 32 * 1024**3:
            raise RuntimeError('Session disk is not exactly 32 GiB')
        path.chmod(path.stat().st_mode | 0o600)


def cleanup_locked():
    if not SESSION.exists():
        return 'No tracked session'
    golden = read(GOLDEN)
    record, items = read(SESSION), vm_list()
    vm_id = resolve_session(record, golden, items)
    if vm_id is None:
        expected = (Path.home() / 'Library/Containers/com.utmapp.UTM/Data/Documents' /
                    (record['name'] + '.utm')).resolve()
        if record.get('id') and record.get('path') == str(expected) and not expected.exists():
            SESSION.unlink()
            return 'Previously deleted session record cleared'
        raise RuntimeError('Tracked session is missing from UTM; record retained for investigation')
    if items[vm_id]['status'] != 'stopped':
        raise RuntimeError('Session is not stopped; it has not been deleted')
    package = vm_path(vm_id)
    command(str(CTL), 'delete', vm_id)
    if vm_id in vm_list() or package.exists():
        raise RuntimeError('UTM session or its package remains after deletion')
    SESSION.unlink()
    return 'Stopped session deleted'


def watch():
    while True:
        time.sleep(3)
        try:
            with lock():
                if not SESSION.exists():
                    return
                record = read(SESSION)
                if record.get('phase') != 'running':
                    if time.time() - record['created'] > 300:
                        cleanup_locked()
                        return
                    continue
                items = vm_list()
                vm_id = resolve_session(record, read(GOLDEN), items)
                if vm_id is None or items[vm_id]['status'] == 'stopped':
                    print(cleanup_locked(), flush=True)
                    return
        except Exception as exc:
            print(f'Watcher retained session and will retry after error: {exc}', file=sys.stderr, flush=True)
            time.sleep(10)


def start():
    with lock():
        if SESSION.exists():
            cleanup_locked()
        golden = verify_golden()
        record = {'name': NAME_PREFIX + uuid.uuid4().hex, 'created': time.time(), 'phase': 'creating'}
        save(SESSION, record)
        command(str(CTL), 'clone', golden['id'], '--name', record['name'])
        items = vm_list()
        vm_id = resolve_session(record, golden, items)
        if not vm_id:
            raise RuntimeError('Clone was not found; retain the session record for recovery')
        record.update(id=vm_id, path=str(vm_path(vm_id)), phase='starting')
        save(SESSION, record)
        make_session_writable(vm_id)
        EXPORTS.mkdir(parents=True, mode=0o700, exist_ok=True)
        with (EXPORTS / 'watcher.log').open('a') as log:
            subprocess.Popen([sys.executable, str(Path(__file__).resolve()), '_watch'],
                             stdin=subprocess.DEVNULL, stdout=log, stderr=log, start_new_session=True)
        command(str(CTL), 'start', vm_id, '--disposable')
        record['phase'] = 'running'
        save(SESSION, record)
        print(f'Started disposable session {vm_id}; export evidence before shutdown')


def stop():
    with lock():
        record, golden, items = read(SESSION), read(GOLDEN), vm_list()
        vm_id = resolve_session(record, golden, items)
        if vm_id and items[vm_id]['status'] != 'stopped':
            command(str(CTL), 'stop', vm_id, '--request')
            for _ in range(30):
                if vm_list().get(vm_id, {}).get('status') == 'stopped':
                    break
                time.sleep(1)
            else:
                raise RuntimeError('Guest did not shut down; session retained')
        print(cleanup_locked())


def capture():
    with lock():
        record, golden, items = read(SESSION), read(GOLDEN), vm_list()
        vm_id = resolve_session(record, golden, items)
        if not vm_id or items[vm_id]['status'] != 'started':
            raise RuntimeError('Session must be running to capture its display')
        EXPORTS.mkdir(parents=True, mode=0o700, exist_ok=True)
        output = EXPORTS / f"{record['name']}-{time.time_ns()}.png"
        script = f'tell application "UTM" to capture screen of virtual machine id "{vm_id}" to POSIX file "{output}"'
        command('/usr/bin/osascript', '-e', script)
        if not output.is_file() or output.stat().st_size == 0:
            raise RuntimeError('UTM did not produce a screenshot')
        print(output)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['seal', 'verify', 'start', 'stop', 'status', 'capture', 'cleanup', '_watch'])
    parser.add_argument('--golden-id', help='UUID of the prepared golden VM, for seal')
    args = parser.parse_args()
    if args.action == '_watch':
        watch()
    elif args.action == 'seal':
        if not args.golden_id:
            parser.error('seal requires --golden-id')
        with lock():
            if GOLDEN.exists() or SESSION.exists():
                raise RuntimeError('Golden image or session already registered; refusing to overwrite')
            save(GOLDEN, inspect_golden(args.golden_id, protect=True))
            print('Golden VM sealed; never start it directly')
    elif args.action == 'start':
        start()
    elif args.action == 'verify':
        with lock():
            verify_golden()
            print('Golden image and configuration match the sealed hashes')
    elif args.action == 'stop':
        stop()
    elif args.action == 'capture':
        capture()
    elif args.action == 'cleanup':
        with lock():
            print(cleanup_locked())
    else:
        with lock():
            session = read(SESSION) if SESSION.exists() else None
            if session and GOLDEN.exists():
                items = vm_list()
                vm_id = resolve_session(session, read(GOLDEN), items)
                session['utm_status'] = items[vm_id]['status'] if vm_id else 'not registered'
            print(json.dumps({'golden': read(GOLDEN) if GOLDEN.exists() else None,
                              'session': session}, indent=2))


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, KeyError, RuntimeError, subprocess.SubprocessError) as exc:
        print(f'Sandbox error: {exc}', file=sys.stderr)
        sys.exit(1)
