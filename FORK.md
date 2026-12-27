# JD's Fluxer fork

This is a fork of [fluxerapp/fluxer](https://github.com/fluxerapp/fluxer) that carries a few
fixes to the web client for a self-hosted instance. It is not affiliated with the Fluxer project.

## Branches

- `main` follows upstream and has no changes.
- `jd/patches` is the branch the instance runs: one commit per fix, on top of the upstream
  commit that the matching official release was built from. It is rebased onto each new release,
  and a fix is dropped once upstream has its own.

## What is patched

The web client (`fluxer_app`), the desktop app (`fluxer_desktop`) and two small things in the API
(`fluxer_api`). The instance runs one image built whole from this branch.

| Fix | Upstream report |
| --- | --- |
| A "Noise suppression strength" slider in voice settings: DeepFilterNet's noise reduction, fixed upstream at 30 dB, can be set from 6 dB to no limit, and changes apply live | [Feedback #4791](https://feedback.fluxer.com/p/4791) |
| A "DPDFNet" noise suppression choice: Ceva's DPDFNet-2 48 kHz model (Apache-2.0), run by onnxruntime-web in a worker, about 70 ms of delay, strength set by the same slider | None yet |
| Voice defaults: the Custom profile with DPDFNet noise suppression and a fixed 40% activity threshold (upstream: the Voice profile, RNNoise, an automatic threshold). Every install is moved onto them once; later changes stay | Not a bug; a choice for this instance |
| A "Toggle streaming" shortcut (Keybinds, add a keybind; it can be global): starts a stream (opens the source picker and, in the desktop app, brings the window forward) or stops the current one | None yet |
| The volume and local mute you set for each person are kept with your account as well as on the device, so an update, a reinstall or another device keeps them. A value set on another device wins for that person. Each signed-in account has its own list, and only self-hosted instances get the synced copy, stored as a fork field (`jd_participant_volumes = 9001`) in the synced preferences. On the official instance the list stays on the device, and a copy saved there by an earlier build is removed | None yet |
| A screen share no longer drops out of the call and rejoins when the server rates its connection "lost" (for example when the stream's audio goes quiet). LiveKit's client forced a full reconnect after 10 seconds of that rating; the rule is off, and real connection failures still reconnect | None yet |
| A short connection drop after you have stopped a screen share or camera no longer throws you out of the call and back in. The browser gives the stopped stream's leftover section its own ICE credentials in the reconnect offer and LiveKit's server refuses the mix; the client now sends matching ones | None yet |
| In a browser, clicking a mail link, an app link or some downloads no longer hangs up the call (the page hung up on `beforeunload`, which browsers also fire when the page stays open). Closing or reloading the tab during a call now asks first. The desktop app does not ask | None yet |
| Your entrance sound is re-read when you join voice (at most every 15 seconds), so a sound added or selected on another device, or by the instance's operator, plays without restarting the app. Upstream reads it once per app run, and closing the desktop app only hides it in the tray | None yet |
| Connecting headphones or switching audio outputs while Fluxer is running no longer silences voice playback until an app restart: output sync now reacts to OS audio device changes, stops pinning "Default" to the old hardware device or racing concurrent `setSinkId` calls, and recreates the shared Web Audio playback context on the new output device cleanly | None yet |
| Desktop app on Linux: "Use direct input device access" for system-wide keybinds is offered only when every keyboard on the seat can be read. Upstream switched to it as soon as any device with a full key set was readable, such as a gaming mouse's macro-key interface, and then missed every key of the real keyboard, so keybinds worked only while the app was focused. Now the desktop's shortcuts (the global shortcuts portal) are used instead | None yet |
| Desktop app: with "Multiple accounts" on (Settings, Advanced), the communities of every signed-in account share one list. Opening a community of another account brings that account to the front, and the message box names the account you write as. Each account keeps its own connection, settings and storage. "One community list" turns the shared list off | None yet |
| Password reset links last 24 hours (upstream: 1 hour), because an admin hands them over by chat or text on an instance without e-mail | Not a bug; a choice for this instance |

The official desktop app bundles its own copy of the web client, so it does not get these fixes.
Use the fork's desktop app instead (below).

## Desktop app

The [releases](https://github.com/jdburton91/fluxer/releases) carry fork builds of the desktop
app for Linux (AppImage, `.deb`, `.rpm`, `.tar.gz`) and Windows (a portable ZIP), built by
`.github/workflows/jd-desktop.yaml` on GitHub Actions. They differ from the official app in three
ways:

- **The web fixes above are built in.** The module system that would download Fluxer's
  official web client into the app is off.
- **They update from this fork, never from Fluxer.** Fluxer's update feed would replace them with
  the official build. The AppImage checks this fork's releases at start and then hourly,
  downloads a newer `desktop-<version>` release in the background, checks it against the SHA-256
  digest GitHub lists for the file, and swaps it in place of itself: the new version runs at the
  next start, or at once from "Update now". The Windows ZIP, `.deb`, `.rpm` and `.tar.gz` cannot
  replace themselves, so they say when a newer release is out and download it (Windows) or open
  its page.
- **They are not code-signed.** Windows SmartScreen warns on first start ("More info", then
  "Run anyway"). There is no Windows installer, because Fluxer's packaging only makes signed ones.
- **The Windows ZIP keeps its data in `%APPDATA%\fluxer`**, like the installed official app, not
  in a folder next to the program. Unzip a new version anywhere and you stay signed in with your
  settings; moving from the official Windows app keeps its sign-in and settings too. (Builds before
  2026-11-18 kept everything in a `data` folder beside `Fluxer.exe`.)

Each release lists SHA-256 checksums. At sign-in, enter your instance's address as usual.

| Desktop-only change | Why |
| --- | --- |
| Updates come from this fork's releases only (the AppImage installs them itself); download links go to this fork | Keeps the fixes through updates |
| The web client can ask for the main window to be shown and focused (used by the stream shortcut) | Lets the shortcut work while the app is in the background |
| "Toggle streaming" is also offered to the system's shortcut settings (on Linux, the desktop's global shortcuts list) | Upstream's list of system shortcuts leaves it out |
| Linux with an NVIDIA card plus built-in Intel or AMD graphics: video encoding for screen share uses the built-in graphics (VA-API), when its driver is installed. The app's own menu entry and autostart entry start it with the matching `LIBVA_DRIVER_NAME`, and so does a restart the app does itself (after an update, from the tray); started another way with `LIBVA_DRIVER_NAME=nvidia`, it keeps software encoding. Opt out with `FLUXER_DISABLE_IGPU_VIDEO_ENCODE=1` | NVIDIA's VA-API driver only decodes, so streams fell back to slow software encoding |

## Using it

Build the self-hosted web client image from this branch:

```sh
podman build --format docker -f fluxer_app_proxy/Dockerfile \
  --build-arg BUILD_VERSION=<YYYY.MDD.HHMMSS> --build-arg FLUXER_SELF_HOSTED=true \
  -t fluxer-app-proxy-self-hosted:<version> .
```

Then point the `app-proxy` service of a compose install at it with an override file. Build from
the `jd/patches` commit that matches your instance's release; mixing a newer client with older
services is not tested.

Licence: AGPL-3.0-or-later, as upstream.
