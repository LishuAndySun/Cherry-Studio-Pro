# Disposable macOS test sandbox

This is a work in progress. Do not treat the sandbox as verified until the real two-session and failure-recovery evidence exists. The specification is [Agent Note AC1–AC5](../../.agents/notes/proposed/feature/2026-12-23-disposable-macos-sandbox.md).

## Layout and limits

The owner-selected golden package is `~/Documents/CSP-Sandbox-VMs/CSP-Golden.utm`; UTM may store cloned VMs in its standard container. UTM, local state and exported evidence are under the canonical workspace's ignored `local/` directory. Never add VM data, restore images, credentials or screenshots containing private data to Git.

The required guest is Apple Silicon macOS, 4 vCPUs, 12 GiB RAM, one 32 GiB sparse disk and UTM shared NAT. Host directories, clipboard and microphone input must be disabled. NAT does not isolate a guest from all network services on the host: do not put personal credentials or Cherry Studio data into the guest or expose host data through network services.

## Lifecycle

Prepare and boot a clean guest without an Apple Account or personal data. Install only the baseline software intended to be present in every session, then shut the VM down. Once preparation is complete, seal its UUID:

```sh
python3 scripts/macos-sandbox/sandbox.py seal --golden-id <UTM-UUID>
python3 scripts/macos-sandbox/sandbox.py verify
python3 scripts/macos-sandbox/sandbox.py start
python3 scripts/macos-sandbox/sandbox.py status
python3 scripts/macos-sandbox/sandbox.py capture
python3 scripts/macos-sandbox/sandbox.py stop
python3 scripts/macos-sandbox/sandbox.py cleanup
```

Sealing checks configuration, records hashes and removes write permissions from the golden disk and auxiliary storage. Starting checks the hashes, clones the stopped golden VM, makes only the clone writable, and requests UTM disposable mode. A background watcher attempts to remove the tracked clone after it stops. `capture` exports the running VM's display to ignored local storage; export other selected guest artifacts before shutdown using an explicitly configured transfer mechanism. No host folder is shared by this tool.

`stop` requests an orderly guest shutdown and retains the session if it does not stop within 30 seconds. `cleanup` only deletes a stopped VM whose exact UUID, name and UTM-managed package path match the recorded session; it refuses ambiguous or unregistered objects and never deletes the golden VM. If cleanup fails, retain the record and investigate. An interrupted clone can leave an unresolved record; do not delete an unfamiliar VM merely because its name resembles a session.

The watcher is a user process, not a persistent macOS service. A host restart or terminated watcher can leave a stopped clone package until the next explicit `cleanup` or `start`. UTM's disposable overlay is intended to discard guest writes on shutdown, but crash behavior and disk cleanup still require real verification. The tool does not prevent an owner from manually changing or starting the golden VM; the read-only files and hash checks guard ordinary use and detect changes.

## Local checks

```sh
python3 scripts/macos-sandbox/test_sandbox.py
```

The unit tests cover selected cleanup and golden-protection failures using mocks. They do not prove macOS guest isolation. Record the actual two-session tests, interrupted shutdown, stale recovery, cleanup failure handling, image hashes and disk usage before declaring the sandbox ready.

## Observed guest verification

On 2026-12-23, the owner-prepared macOS 27.2.1 Apple Silicon guest was shut down and sealed. System Settings showed the Apple Account sign-in prompt; UTM reported zero registered shared folders. The golden disk was 32 GiB logical and the VM package occupied approximately 28 GiB. The golden disk SHA-256 was `06b12c79d6d73c29c4daaa9c8f2a5b0b9c008c28e957ec60e968251160f29570`.

A first disposable clone booted, and a new desktop folder was created. The golden hashes still matched; after guest shutdown, the watcher removed the stopped clone. A second clone booted with the folder absent from the desktop, and the golden hashes matched again. Screenshots were captured under ignored `local/csp-macos-sandbox/exports/`. To test recovery, the watcher was terminated and the second clone process was killed; `cleanup` removed the tracked stopped clone and the golden hashes still matched. Eight mocked safety tests passed. This verifies a folder change, not the complete application, database, and settings isolation scenario required by the specification. Personal Cherry Studio data absence was not independently verified inside the guest. Host reboot recovery and automatic deletion after watcher termination remain unverified; explicit cleanup was necessary in that case.
