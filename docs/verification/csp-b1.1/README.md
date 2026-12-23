# CSP B1.1 Launchpad deprecation UI evidence

Captured from the baseline commit `4b7284c4f1f24ad0aefbf65bc7cf07f83221608e` and implementation commit `c884dbbb7ed80d4dae989701bec9c2b2791d4124`, using separate isolated development profiles (`CSPB111` and `CSPB112`) and the repository CDP capture script. The baseline and implementation use the same 1440 × 893 CSS-pixel viewport at 2× device scale.

| State | Evidence |
| --- | --- |
| Before: Launchpad entry and Apps page | ![Before: Launchpad](before-launchpad.png) |
| After: Opened a new Chat tab | ![After: new tab opens Chat](after-new-tab-chat.png) |
| After: Closed the final tab and recovered to Chat | ![After: last-tab Chat recovery](after-last-tab-chat.png) |
| After: Help menu, without standalone “What’s new” | ![After: Help menu](after-help-menu.png) |
| After: About & Feedback retains Auto Update, release access, and Check Update | ![After: updater and release access](after-about-updater.png) |

The new-tab and last-tab states were produced by clicking the visible new-tab and Close Tab controls in the implementation. The updater screenshot was captured from About & Feedback; no update check or download was triggered. The profiles were isolated and contain only default demo data.
