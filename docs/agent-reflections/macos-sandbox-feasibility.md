# Disposable macOS sandbox: preflight

## Status

Preflight and implementation in progress. No installed golden image or real guest isolation test has been completed. A lifecycle-manager prototype exists, but must not be treated as operational until the requested real-session and failure tests pass.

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

## Workspace boundary and follow-up

The user granted a one-time exception for UTM's macOS-managed application and group containers, while requiring VM images and session data to remain in the canonical workspace. The notarized UTM app has `com.apple.security.app-sandbox` and an application-group entitlement. After invoking the downloaded `utmctl` help, an external UTM group-container directory was observed. Its contents could not be inspected because macOS denied access; its prior existence was not checked, so the command cannot be conclusively identified as its creator.

UTM 5.0.9 launched from the canonical workspace and its wizard accepted 4 CPU cores, 12 GiB RAM and no shared directory. The wizard accepts whole GiB disk sizes: entering 32.59 displayed 32, which is below 35 decimal GB; 35 GiB would exceed 35 decimal GB. At that stage no VM was saved. The [UTM v5.0.9-2 source](https://github.com/utmapp/UTM/blob/v5.0.9-2/Platform/UTMData.swift) shows new VMs and clones are initially created in the app's default Documents directory. Do not relocate system containers with symlinks or disable macOS security as a workaround. No personal host directory should be shared with a guest.

The owner later authorized UTM's managed VM storage outside the workspace and specifically requested the VM be moved out of the repository. An empty VM package was copied to `~/Documents/CSP-Sandbox-VMs/CSP-Golden.utm`, opened and verified in UTM, and the prior package removed. It has four cores, 12 GiB RAM, shared NAT, disabled audio and clipboard sharing, and a sparse 32 GiB disk. It is not yet an installed golden image. The matching macOS 27.2.1 restore image is downloading to `~/Documents/CSP-Sandbox-VMs/restore`.

## Remaining work

1. Complete and validate the macOS restore-image download, then install and prepare the relocated VM without personal host data.
2. Verify the actual UTM scripting, restore-image location, NAT and storage configuration, and the 35 GB installation limit before accepting a golden image.
3. Implement a lifecycle manager that identifies only its own sessions, fails closed, preserves the golden image, exports selected artifacts explicitly, and handles interrupted or failed cleanup.
4. Run two real guest sessions and the requested interruption, stale-session, cleanup-failure and golden-image protection tests. Record measured disk use and evidence inside the canonical workspace.

The absence of these tests means the requested isolation and automatic destruction guarantees remain unverified.
