# Disposable macOS sandbox: preflight

## Status

Preflight only. No golden image, lifecycle manager, guest installation, or isolation test has been completed. Do not use this report as evidence that a disposable VM is operational.

## Host observations

- Apple M5 Pro, arm64, 15 logical CPUs, 64 GiB RAM; `kern.hv_support` returned `1`.
- Host macOS 27.2.1, build 26B131; canonical workspace is on writable APFS. Approximately 1.4 TiB was available when checked.
- A small file was cloned on the same APFS volume with `cp -c`; after the clone was modified, the source SHA-256 was unchanged. This checks basic copy-on-write behavior, not VM-disk crash recovery or isolation.
- UTM v5.0.9-2 was downloaded from the official release. Its app signature identifies Turing Software, LLC and Gatekeeper reported a notarized Developer ID. The 304,699,821-byte DMG is under the ignored `local/csp-macos-sandbox-preflight/` directory. No macOS restore image was downloaded.

## Compatibility and budget

[UTM's macOS guest documentation](https://docs.getutm.app/guest-support/macos/) supports Apple Silicon guests using a macOS restore image. [UTM's disposable mode](https://docs.getutm.app/advanced/disposable/) supports its Apple backend on macOS 27 and later and states that auxiliary storage and EFI changes are discarded. This is vendor documentation, not an observed isolation test on this host.

The initial VM specification remains 4 vCPUs, 12 GiB RAM, a 35 GB dynamically allocated disk, and NAT. Do not increase these limits without the owner's approval. A published example reports around 28 GB occupied by a macOS guest after setup and an approximately 25.6 GB restore image ([example](https://computingforgeeks.com/utm-macos-vm-apple-silicon/)); this does not establish whether the requested disk will be sufficient here. Measure installation and guest free space under the actual limit.

For planning only, allow roughly 35 GB for a fully allocated golden disk, another 35 GB for session changes if all blocks diverge, about 26 GB for an IPSW, plus UTM, filesystem overhead and operational headroom. APFS clones may initially share blocks, but must not be budgeted as permanently free. Actual installation, clone, session and temporary storage have not been measured.

[Apple's macOS 27 license](https://images.apple.com/legal/sla/docs/macOS27.pdf) describes conditions under which up to two additional virtual instances may be used on an eligible Apple-branded Mac for software development or testing. The applicable agreement and guest installer terms must be reviewed for the owner's license and circumstances; this report is not a legal determination.

## Workspace boundary blocker

The user requires modifications only inside the canonical workspace. The notarized UTM app has `com.apple.security.app-sandbox` and an application-group entitlement. UTM documentation and maintainer discussions identify default container state under the user's `Library/Containers`; app-group state is also managed by macOS outside the workspace. After invoking the downloaded `utmctl` help, an external UTM group-container directory was observed. Its contents could not be inspected because macOS denied access; its prior existence was not checked, so the command cannot be conclusively identified as its creator. No further UTM runtime operation was attempted.

Changing UTM's VM storage location alone does not establish that application-container metadata, temporary state, or framework writes stay inside the canonical workspace. A documented and verified workspace-only runtime arrangement, or an explicit owner exception for the exact host container paths, is needed before proceeding. Do not relocate system containers with symlinks or disable macOS security as a workaround. No personal host directory should be shared with a guest.

## Remaining work

1. Resolve the UTM host-container boundary without weakening the stated isolation or modifying unrelated files.
2. Verify the actual UTM scripting, restore-image location, NAT and storage configuration, and the 35 GB installation limit before accepting a golden image.
3. Implement a lifecycle manager that identifies only its own sessions, fails closed, preserves the golden image, exports selected artifacts explicitly, and handles interrupted or failed cleanup.
4. Run two real guest sessions and the requested interruption, stale-session, cleanup-failure and golden-image protection tests. Record measured disk use and evidence inside the canonical workspace.

The absence of these tests means the requested isolation and automatic destruction guarantees remain unverified.
