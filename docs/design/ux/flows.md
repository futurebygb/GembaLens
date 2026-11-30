# Gemba Lens UX: flows, screens and states

Owner: Wren (ux-designer-apple-hig). Follows Apple HIG (navigation, sheets, progress, privacy) and WCAG 2.2 AA. Lean wording comes from [`docs/lean/wording-and-metrics.md`](../../lean/wording-and-metrics.md).

## 1. Information architecture
A top tab bar (glass, always visible) with four destinations, plus two help pages linked from the footer and the Settings screen.

| Tab / page | Route | Purpose |
|---|---|---|
| Library | `#/` | Work areas. Each card shows the standard thumbnail, the last 5S Snap score and the last walking distance. |
| Work area | `#/area/<id>` | One area: Standard, 5S audits, walking paths, Kaizen Reports. The primary actions live here. |
| 5S Snap | `#/area/<id>/standard`, `#/area/<id>/audit` | Set the standard photo and zones. Run an audit. |
| Spaghetti | `#/area/<id>/spaghetti` | Upload a video (always offered) or use the camera. Calibrate, track, review. |
| Kaizen Report | `#/area/<id>/report`, `#/report/<id>` | Pick before and after, add notes, save and print. |
| Settings | `#/settings` | OpenCV engine status, storage use, Export, Import, Reset app data. |
| How it works | `/how-it-works.html` | OpenCV.js, WebAssembly and IndexedDB in plain words. |
| Resources | `/resources.html` | Every link the project relies on. |

Hash routes keep the site static (D1): no server rewrites are needed.

## 2. Flows
### 2.1 First run
Library (empty state) → "Create your first work area" → name field (required, 1–60 chars) → work area screen. A one-line banner offers "Try it with the sample files" (sample standard, sample audit, sample walking video).

### 2.2 5S Snap
1. **Set the standard.** Choose a photo ("Choose photo" or "Use sample photo"). The photo is decoded with its EXIF orientation and scaled to at most 1280 px.
2. **Draw zones.** Drag on the photo to draw a rectangle. A name field appears in the zone list. Keyboard path: "Add zone" adds a centered zone; X, Y, W, H and weight are editable number fields; arrow keys move the selected zone (Shift: 10 px). "Use sample zones" appears only with the sample photo.
3. **Save standard.** Disabled until there is at least one named zone.
4. **Run an audit.** Choose the audit photo (or "Use sample audit photo"). States: *Preparing engine* → *Aligning photo* → *Checking zones* → result. Cancel is always available.
5. **Result.** Aligned audit photo with each zone outlined. Every status shows **color + icon + text** (OK ✓, Missing ✕, Out of place ↔). Score line: "5S Snap score 67% · 2 of 3 zones OK". The alignment method and inlier count sit under the photo. Label (Before / After / Other) then "Save audit".
6. **Alignment failed.** Copy: "We couldn't line up this photo with the standard automatically." Way forward: "Align by hand", which shows the standard and the audit side by side; the user taps the same 4 landmarks in the same order on each (numbered markers, editable coordinates). Then "Check zones".

### 2.3 Spaghetti Diagram (upload, always available)
1. Choose a video or "Use sample video". Privacy note above the button: "Video stays on this device. Gemba Lens keeps only a line of dots showing where the person walked."
2. **Calibrate (D6).** The first frame appears. Tap point 1 and point 2 on two floor marks a known distance apart, then enter the distance in feet. Done stays disabled until the points are at least 50 px apart and the distance is 1–200 ft. Point coordinates are editable fields (keyboard path).
3. **Track.** Determinate progress ("Tracking… 42%"), live path preview, Cancel.
4. **Result.** Path and heatmap on a blank grid in feet (D5), walking distance in ft, duration, points kept / rejected, the calibration chip "Scale 0.050 ft/px · 2 points" and the caveat "Assumes an overhead camera and a flat floor." Label then "Save path".

### 2.4 Live camera (optional, layer 3)
Two equal choices: **Upload a video** and **Use camera**. The camera is requested only after "Use camera", after a one-button pre-permission sheet ("Continue"). Errors follow the table in §4. A recording chip ("● Tracking 0:42", Stop) is shown while live. On Stop, page hide or navigation, every track is stopped and the chip reads "Camera off".

### 2.5 Kaizen Report
Pick a before and an after 5S audit and/or walking path (defaults: oldest "Before", newest "After"). Optional: cycles per day and days per year (needed for the yearly figure). Notes: Problem, Change made, Next step (Sustain). "Save report" snapshots the numbers. The report view prints cleanly (Print button).

### 2.6 Settings
Engine status (Loading / Ready with version / Error + Restart engine), storage used vs. available, persistent-storage status, **Export library** (one .json file), **Import library**, **Reset app data** (destructive confirm: "Delete all work areas, photos, audits, paths and reports from this browser? This can't be undone. Export first if you want a copy." Buttons: Cancel (default) / Delete everything).

## 3. State inventory (every async surface)
| Surface | Loading | Working | Done | Error (copy → way forward) |
|---|---|---|---|---|
| OpenCV engine | "Loading the vision engine (about 2.5 MB)…" with a progress bar | — | "Vision engine ready" (Settings shows version) | "The vision engine didn't start." → **Reload** / **Restart engine** |
| 5S audit | "Preparing engine…" | "Aligning photo…" / "Checking zones…" | Result screen | "Couldn't line up the photos" → **Align by hand**; timeout → "This took too long, so the engine was restarted." → **Try again** |
| Spaghetti tracking | "Reading video…" | "Tracking… n%" + Cancel | Result | "This video format can't be played here. Try an MP4 or WebM file." / "No movement was found…" → **Choose another video** |
| Camera | "Starting camera…" | recording chip | "Camera off" | see §4 |
| Database | "Opening your library…" | — | — | blocked: "Gemba Lens is open in another tab. Close it to finish updating." · versionchange: "A newer version was opened in another tab. Reload this page." → **Reload** · quota: "Storage is full. Export, then delete old audits." |
| Import | — | "Importing…" | "Imported n work areas" | "This file isn't a Gemba Lens export." |

No endless spinners: every wait has text, and every long wait has a timeout that ends in an error state with a way forward.

## 4. Camera errors (MDN getUserMedia)
| Error | Copy | Ways forward |
|---|---|---|
| NotAllowedError | "Camera access is off for this site. Turn it on in the address bar's site settings, then try again." | Try again · Upload a video instead |
| NotFoundError | "No camera found. You can upload a video instead." | Upload a video instead |
| NotReadableError | "Another app is using the camera. Close it and try again." | Try again · Upload |
| OverconstrainedError | retried silently with `ideal` constraints only | — |
| TypeError / no mediaDevices | "The camera needs a secure (https) page. Open Gemba Lens from its https address." | Upload |

## 5. Accessibility rules for builders
- Targets ≥ 44 × 44 px. Visible focus ring. Every canvas tool has a form-field equivalent.
- Status is never color alone. Live regions (`aria-live="polite"`) announce progress and results.
- Respect `prefers-reduced-motion` and `prefers-reduced-transparency`.

## Acceptance criteria
- AC-UX-01 Every async surface in §3 has loading, done and error states with a way forward.
- AC-UX-02 Zones and calibration points can be created and edited with the keyboard only.
- AC-CAM-01 No camera prompt before "Use camera". AC-CAM-03 After Stop every track is `ended`.
- AC-CAL-01 Calibration Done is disabled until points ≥ 50 px apart and 1–200 ft.

## Sources
- Apple HIG: [Sheets](https://developer.apple.com/design/human-interface-guidelines/sheets), [Progress indicators](https://developer.apple.com/design/human-interface-guidelines/progress-indicators), [Privacy](https://developer.apple.com/design/human-interface-guidelines/privacy), [Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility)
- [WCAG 2.2](https://www.w3.org/TR/WCAG22/) · [MDN getUserMedia](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)
