# Worked example: camera permission flow (Spaghetti Diagram)

Follows Apple HIG Privacy (ask in context, one "Continue" button on the pre-permission screen, no way out before the system prompt) and MDN getUserMedia error semantics.

## Entry point
Spaghetti tab → two equal choices: **Upload a video** (no permission needed) · **Use camera**.
Permission is requested **only** after "Use camera". Never at launch.

## Screen 1: pre-permission sheet (shown once per browser, while permission state is "prompt")
- Title: **"Record a walking path"**
- Body: "Gemba Lens uses your camera to follow one person walking. It never saves video or faces. It keeps only a line of dots showing where they walked."
- Single button: **Continue** (opens the browser prompt). There is no Cancel or close on this sheet, per HIG. The way back was the choice on the previous screen.

## Screen 2: browser permission prompt (system UI, not styleable)

## Outcomes
| Result (`getUserMedia`) | Next state | Copy (key → text) |
|---|---|---|
| granted | Live preview + "Set up calibration" | — |
| `NotAllowedError` | Blocked state with steps | `cam.denied` → "Camera access is off for this site. Turn it on in the address bar's site settings, then try again." · Buttons: **Try Again**, **Upload a Video Instead** |
| `NotFoundError` | No-camera state | `cam.none` → "No camera found. You can upload a video instead." |
| `NotReadableError` | Busy state | `cam.busy` → "Another app is using the camera. Close it and try again." |
| `OverconstrainedError` | Silent retry with `ideal` constraints only | — (should never reach the user) |
| `TypeError` (no `navigator.mediaDevices`) | Not-secure state | `cam.insecure` → "Camera needs a secure (https) page. Open Gemba Lens from its https address." |

## While recording
- A persistent recording chip ("● Tracking, 0:42") with **Stop**. The browser's own indicator also shows.
- On Stop, page hide, or navigation: the tracks are stopped (indicator disappears) and the chip reads "Camera off".

## Acceptance criteria (for qa-test-engineer)
- AC-CAM-01: No permission prompt appears before the user taps "Use camera".
- AC-CAM-02: The pre-permission sheet has exactly one button, labelled "Continue".
- AC-CAM-03: After Stop, every track's `readyState === 'ended'` (automatable; see `knowledge/qa-test-engineer/examples/02-fake-camera.spec.mjs`).
- AC-CAM-04: Each error in the table shows its copy and at least one way forward.
