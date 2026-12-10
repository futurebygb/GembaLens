# Mobile actions, feedback and storage-unavailable (build spec for Rio)

Owner: Wren. Task W2, from the iPhone test. Extends [`flows.md`](flows.md). Reads the current `public/js/ui/*.js`; button ids below are the real ones unless marked **new**.

Problems fixed: (B) "Save standard" is buried under long zone forms, so the flow looks stalled. (C) "Check zones" is disabled with no reason. (A) Saving fails when the browser refuses storage (private tabs on iPhone).

## 1. Sticky action bar (narrow screens)

**Breakpoint:** `@media (max-width: 700px)`. Above 700 px the bar is not sticky: it sits inline, in the same place as today, with the same buttons.

**Markup (one component, `actionBar({ status, actions })`, in `public/js/ui/dom.js`):**
```html
<div class="action-bar" role="region" aria-label="Actions">
  <p class="action-status" id="action-status">5 zones</p>   <!-- text left -->
  <div class="action-buttons"> …buttons… </div>              <!-- primary last (trailing) -->
</div>
```
- Narrow: `position: sticky; bottom: 0` inside the screen container (the container must not clip it with `overflow`), else `position: fixed` with the same padding. Padding: `padding: 8px 16px calc(8px + env(safe-area-inset-bottom))`. Add `viewport-fit=cover` to the viewport meta if it is missing (Rio to check; needed for the inset to be non-zero).
- Glass surface per Sable's tokens. **Solid fallback** (opaque `--surface` fill, no blur) for `prefers-reduced-transparency: reduce` **and** `@supports not (backdrop-filter: blur(1px))`, so text never sits on a see-through bar. Top hairline border. Z-index below dialogs and banners.
- All buttons `min-height: 44px; min-width: 44px`. One primary (filled, trailing). At most one secondary.
- **No overlap:** the screen container gets `padding-bottom: calc(var(--action-bar-h) + env(safe-area-inset-bottom) + 16px)` on narrow screens. Set `--action-bar-h` from a `ResizeObserver` on the bar. Focused fields must not hide behind the bar: `scroll-padding-bottom` on the scroller with the same value.
- **Focus order:** DOM order is content first, then the bar, so Tab reaches the bar after the last field. No focus trap. Keyboard users on wide screens see the same order inline. The disabled primary uses `aria-disabled="true"` (not `disabled`) so VoiceOver can still land on it and read the reason; the click handler ignores it and moves focus to the first thing that fixes it. The reason is linked with `aria-describedby="action-status"`.
- **Status text:** `.action-status` is a short line, 13 pt, in `--label` (not secondary: it carries the reason a button is disabled). Reasons and errors use weight 600. It is not a live region (live text goes through `announce()`, section 3).
- **Reduced motion:** the bar never animates in or out. Disabled/enabled and label changes swap instantly. With motion allowed, only a 150 ms opacity fade on the status text.
- The bar hides while the on-screen keyboard is open only if `visualViewport.height` shrinks by more than 150 px (otherwise it would sit above the keyboard and eat the screen). It reappears on blur.

### Contents per screen

| Screen | Status text (left) | Buttons (secondary, then primary) |
|---|---|---|
| Set standard (`standard.js`), photo loaded | `N zones` (`1 zone`, `0 zones`) | primary `#save-standard` "Save standard" (move this existing button into the bar). Secondary: none. "Add zone" stays in the zones panel. |
| Run 5S audit, chooser (before a photo is picked) | none | no bar (the photo buttons are the primary actions and already at the top) |
| Run 5S audit, result (`showResult`) | `5S Snap score 67%` | primary `#save-audit` "Save audit" only. "Doesn't look right? Align by hand" (only when ORB, as today) is a `btn-plain` link **in the Result card**, under the score, not in the bar (keeps one primary action and no secondary beside a save). The Before/After/Other picker stays in the card above the bar. After the result renders, move focus to the result heading (`tabindex="-1"`) and `scrollIntoView({ block: 'start' })` (respect reduced motion: `behavior: 'auto'`), so the score is not hidden behind the photo. |
| Align by hand (`manualAlign`) | the alignment hint (section 4) | primary `#check-zones` "Check zones"; secondary "Cancel" (**new**, restarts the audit chooser, no confirm needed). **Focus after Cancel** goes to the chooser's first photo button (e.g. "Take audit photo"), and `announce("Audit cancelled")`. |
| Spaghetti calibration (`calibrate`) | the existing calibration validation line (`cal.tooClose`, `cal.range`) or `Scale ready` | secondary "Cancel" (existing), primary `#cal-done` "Done". Rename the label to "Track" in the upload flow only if Rio wants a clearer verb; this spec keeps "Done" to match AC-CAL-01. Move `#use-sample-marks` out of the bar, it stays in the card. The instruction line above the frame uses a helper that picks the verb by input: "Tap" on touch (`matchMedia('(pointer: coarse)')`), "Click" otherwise ("Tap two points on the floor…" / "Click two points on the floor…"). Same helper for the 4-landmark sentence in section 4. |
| Spaghetti result (`finish`) | `Walking distance 312 ft` | primary `#save-path` "Save path" (picker stays above). Focus and scroll to the result heading as for the audit result. |
| Spaghetti tracking (`runUpload`) | `Tracking… 42%` | secondary `#cancel-tracking` "Cancel" only |
| Kaizen Report builder (`report.js`) | when disabled: `Pick a before and an after`; else `Ready to save` | primary `#save-report` "Save report" (it is inside the form today. Keep it in the form for Enter-to-submit semantics by using `form="report-form"` on the moved button) |

Rules: the bar appears only when the screen has a decision to make. It never shows on the work area, library or settings screens.

## 2. Compact zone list on narrow screens (Set standard)

Same markup and data on all widths. Below 700 px each `li.zone-row` collapses to a header row, and the X, Y, W, H, Weight fields sit in a panel that opens on tap.

```
[ 1  Drill rack            120, 80, 200×90   ⌄ ]   <- button.zone-toggle, 44 px high
   (open) Name [___]  X [ ] Y [ ]  W [ ] H [ ]  Weight [ ]  [Remove]
```
- Header is a `<button class="zone-toggle" aria-expanded="false" aria-controls="zone-panel-<id>">`. Its text: `<name>` (ellipsis) and a small `x, y, w×h` summary, e.g. `120, 80, 200×90`. The summary updates on every `input`. Accessible name: "Zone 1, Drill rack, x 120, y 80, 200 by 90. Collapsed." (`aria-expanded` conveys the rest, do not repeat it.)
- Panel: `<div id="zone-panel-<id>" role="group" aria-label="Zone 1 details" hidden>`. Contains the existing name input, the four number fields (2 columns, `inputmode="numeric"`) and Weight.
- **One open at a time.** Opening a row closes the others (set `aria-expanded="false"`, `hidden`). Selecting a zone on the canvas opens its row and scrolls it into view (`block: 'nearest'`). The newly added zone opens and focuses its name field (as `addZone` does today).
- Opening a row sets `selected` (same as `onfocusin` today) so the canvas highlight follows.
- **Delete stays reachable:** "Remove" is the last control inside the open panel, `min-height: 44px`, `btn-plain`, labelled `Remove <name>` for screen readers. It is also reachable with the canvas shortcut (Delete key). After removal, announce "Zone removed" (existing) and move focus to the next row's toggle, or to "Add zone" if none are left. Removing offers no confirm (HIG: common, easy to redo). **Undo is deferred** (not in this release); the zone can be re-drawn.
- Keyboard: Enter or Space on the toggle opens or closes. Tab inside the open panel goes name, X, Y, W, H, Weight, Remove, then the next toggle.
- Wide screens (> 700 px): all panels stay open, toggles are hidden (`display: none`), as today.
- Validation: a row with an invalid zone (empty name, w or h < 8) gets an error icon and "Needs a name" or "Too small" in its summary line, so the user knows why "Save standard" is disabled. The save reason (section 1 status) names the first problem: `Name zone 3`.

### Save-standard disabled reasons (status text in the bar)
| State | Status text | Button |
|---|---|---|
| No photo (editor hidden) | no bar shown; the chooser says "Take photo" etc. | n/a |
| Photo, 0 zones | `Add a zone` | `aria-disabled="true"` |
| Zone with empty name | `Name zone 3` | disabled |
| Zone too small (w or h < 8) | `Zone 3 is too small` | disabled |
| Valid | `5 zones` (`1 zone`) | enabled |
| Saving | `Saving…` | disabled, label "Saving…" |

("Add a photo" applies if the bar is shown before a photo exists. Recommended: show the bar only after a photo is loaded, so the reason is never needed. If Rio shows it earlier, use `Add a photo`.)

## 3. Feedback messages

Every message goes to the existing `announce()` live region (`#live`, polite), which is the **only** thing screen readers hear. It **also** appears visibly as a transient status line (toast) above the action bar: `<p class="toast" aria-hidden="true">` (no `role="status"`, so it is not announced twice), 4 s, dismissible on tap, stays while the pointer or focus is on it. Reduced motion: appear and disappear with no slide. Errors never auto-dismiss (use the banner). Because the toast is `aria-hidden`, it has no interactive content: "dismissible on tap" is a pointer convenience only.

| Event | Text (key → exact copy) |
|---|---|
| `fb.photoLoaded` | "Photo loaded. Draw zones around each item." (existing `announce`) |
| `fb.samplePhoto` | "Sample photo loaded" |
| `fb.sampleZones` | `N zones added` / "1 zone added" (replace "5 sample zones added"). Count-aware: `n === 1 ? '1 zone added' : n + ' zones added'`. |
| `fb.zoneAdded` | "Zone 3 added" (existing) |
| `fb.zoneRemoved` | "Zone removed" (existing) |
| `fb.standardSaved` | "Standard saved" |
| `fb.auditChecking` | "Checking the audit photo" (existing) |
| `fb.auditResult` | "5S Snap score 67 percent. 2 of 3 zones OK." (existing) |
| `fb.auditSaved` | "Audit saved" |
| `fb.auditCancelled` | "Audit cancelled" |
| `fb.pathResult` | "Walking distance 312.0 feet." (existing) |
| `fb.pathSaved` | "Walking path saved" |
| `fb.reportSaved` | "Report saved" |
| `fb.camOff` | "Camera off" |

"Standard saved" and the other save messages are announced before the hash change; the toast must survive the route change (render it in the app shell, not the screen) so a sighted user sees it on the next screen too. Focus after navigation goes to the new screen's `h1`.

## 4. Align by hand: hint beside "Check zones"

**What `manualAlign` actually needs** (read from `audit.js`): `#check-zones` enables when `pts.std.length === 4 && pts.aud.length === 4`. It does not check that the points are in the same order, only that each photo has 4. A fifth tap on a photo clears that photo and starts again from 1.

**The count is pairs completed:** `n = min(pts.std.length, pts.aud.length)` (0–4). A pair is "corner k placed on both photos".

**Hint element:** `<p id="align-hint" class="action-status" role="status" aria-live="polite">` placed directly above `#check-zones` (in the action bar status slot on narrow screens). `#check-zones` gets `aria-describedby="align-hint"` and `aria-disabled="true"` while not ready (rather than `disabled`, so it can be focused; clicking does nothing and moves focus to the photo that needs more taps).

| State | Hint copy |
|---|---|
| n = 0, both empty | "Tap the same 4 corners on both photos to continue (0 of 4)" |
| n = 1–3, photos equal | "Tap the same 4 corners on both photos to continue (2 of 4)" |
| photos differ (e.g. std 4, aud 2) | "Tap the same 4 corners on both photos to continue (2 of 4). Standard has 4, Audit has 2." Rule: when the counts differ, append `Standard S, Audit A.` using the raw counts. |
| both 4 | "Ready: check zones" and enable the button |
| 5th tap restarted a photo | "Standard photo started over. Tap the 4 corners again." for 4 s, then back to the counts |

Order is on the user: the first line of the card already says "same 4 landmarks, in the same order". Change "Click" to "Tap" in that sentence on touch devices (use "Tap or click" if one string is wanted): "Tap the same 4 landmarks, in the same order, on both photos (for example the 4 corners of the board)."

**Decision (review W3, item 5 declined):** the hint copy "Tap the same 4 corners on both photos to continue (n of 4)" is the exact text the product owner specified. Keep it verbatim.

**Announcements:** the hint is the live region, so each change is read ("2 of 4"). Do not also call `announce()` for the same text. Update only when `n` or the photo counts change, to avoid chatter. When it becomes ready, the text changes to "Ready: check zones".

**Typed coordinates path:** the "Type the coordinates instead" fields create points by index and can leave gaps (e.g. only point 4 typed makes `length === 4`). Count only filled points: a point counts when both X and Y have been entered (not `''`). Use the same hint copy. (This is a small bug in `fields()` to fix; risk below.)

## 5. Storage unavailable (A)

**Exact copy (key `store.unavailable`):**
"This browser isn't allowing the app to save. Open it in a normal (non-private) tab."

**Where it appears**
1. **Banner on save failure with code `STORAGE_UNAVAILABLE`** (persistent, `kind: 'error'`, `role="alert"`, id `storage`), triggered from `save()` in `standard.js`, `#save-audit`, `#save-path`, `#save-report`. Replaces the raw `e.message`.
2. **On app start, if the storage probe fails** (open the database in `app.js`; if it throws, or `indexedDB` is undefined, or the first open errors): show the same banner once, id `storage`, `kind: 'warning'`, with a "Learn more" link to a short help line in Settings. The app keeps working in memory mode (below). Do not block the app with a dialog (HIG: avoid alerts for information).

**Memory mode ("still run the audit without saving")**
- A session-only flag `app.storageUnavailable = true` and an in-memory store `sessionStandards[workAreaId]`.
- On the Set standard screen, when `storageUnavailable` is true (known from the probe, or learned after the first failed save):
  - `#save-standard` label becomes "Continue without saving" (keeps `id="save-standard"`; add `data-mode="memory"`).
  - Click: keep `{ image, thumb, zones }` in `sessionStandards`, announce "Standard kept for this session only", go to `#/area/<id>/audit`.
  - Status text left of the button: "Not saved. Gemba Lens can't store data in this tab."
- If the first save fails (probe passed, then the write throws `STORAGE_UNAVAILABLE`): show the banner, relabel the button to "Continue without saving" and re-enable it, so the user does not need to retype anything. Do not auto-continue.
- On Run 5S audit, the standard comes from `sessionStandards` when the database has none. The result screen shows the score, zone table and photo as usual. `#save-audit` is **hidden** and replaced by a one-line note: "Results can't be saved in this tab." (no disabled button). The Before/After picker is hidden. A secondary "Run another audit" button (**new**, `#another-audit`) returns to the chooser.
- Spaghetti and Kaizen Report in memory mode: same pattern. "Save path" and "Save report" are replaced by the note "Results can't be saved in this tab." The Kaizen Report builder shows the empty state with "Open Gemba Lens in a normal tab to compare saved results."
- The data-loss honesty line appears under the banner: "Anything you do here is lost when you close this tab." (key `store.sessionOnly`). Privacy is unchanged: nothing leaves the device.
- Navigating away (hash change to the Library) in memory mode: no data is retained for other screens except `sessionStandards` for the tab session.
- **Memory mode is recoverable (Dana).** It is not a one-way latch. A re-probe (on the next save attempt, on "Try again", and when the tab regains visibility) re-opens the database; if it succeeds, clear `app.storageUnavailable`, dismiss the `storage` banner, and restore the normal "Save standard" label. Session-held standards are then saved on the next explicit save, never silently.
- **Reachable from the library (Dana).** In memory mode the Library offers a **session-only work area**, labeled "This tab only (not saved)", created in memory so the user can start without any stored work area. It disappears when the tab closes and shows the `store.sessionOnly` line. It is never written to IndexedDB, and Export is hidden for it.

**Generic save failure (any other error)**
Banner (error, persistent until dismissed or the next successful save):
- Line 1 (key `store.failed`): "Couldn't save. Your work is still on screen. Try again."
- Line 2, smaller, in `.banner-details` (key `store.details`): "Details: UnknownError" — `Details: ${e.name}` where `e.name` is the real error name (`UnknownError`, `QuotaExceededError`, `InvalidStateError`, `DataError`, ...). If `e.name` is generic ("Error"), fall back to `e.code`, then to `e.message` truncated to 80 characters. The details line is selectable text, not hidden in a disclosure, so a team leader can read it to a colleague.
- Action: "Try again" (re-runs the save). For `QuotaExceededError` use the existing quota copy from flows.md §3 ("Storage is full. Export, then delete old audits.") and keep the details line.
- Buttons return to their normal label (`Save standard`, etc.) and are re-enabled; the "Saving…" label must never get stuck.
- **The banner must be seen.** The banner sits at the top of the page, so on a phone it can be off screen when the bar is pressed. On failure: scroll the banner into view (`scrollIntoView({ block: 'start' })`, `behavior: 'auto'` under reduced motion), and set the bar status to **"Not saved. Details at the top of the page."** (weight 600). The same applies to the `STORAGE_UNAVAILABLE` banner. `announce()` reads the banner's line 1.

**Contract for the db layer (Dana via Rio):** `db.js` wraps IndexedDB failures at open and write time into an `Error` with `code: 'STORAGE_UNAVAILABLE'` (when `indexedDB` is missing, `open` fails with `SecurityError`/`InvalidStateError`/`UnknownError`, or a probe write fails) and always keeps the original `name` in `err.cause?.name` or `err.dbName`. UI reads `e.code`, falls back to `e.name`.

## Open questions
- **Tablet layout.** The breakpoint stays at 700 px (review W3 item 11 declined: the request is about phones). An iPad in portrait (768 px) gets the inline bar and fully open zone panels. Decide after testing on a tablet whether the sticky bar should extend to about 1024 px.

## Acceptance criteria
- AC-MOB-01 At 390 × 844 with 5 zones, "Save standard" is visible without scrolling, is at least 44 px tall and clears `env(safe-area-inset-bottom)`.
- AC-MOB-02 At 390 px wide, the zone list shows one row per zone (about 44 px), and opening a second row closes the first. Wide screens show all fields as before.
- AC-MOB-03 "Check zones" is announced with a reason while disabled; the hint reads "(2 of 4)" after two tapped pairs and "Ready: check zones" after four.
- AC-MOB-04 With IndexedDB blocked, the exact `store.unavailable` copy appears, "Continue without saving" reaches the audit result, and no Save button is shown there.
- AC-MOB-05 A forced `UnknownError` save failure shows "Details: UnknownError" and re-enables the button.
- AC-MOB-06 Every flow above is completable with the keyboard alone; the action bar is the last tab stop of its screen.

## Sources
- Apple HIG: [Toolbars](https://developer.apple.com/design/human-interface-guidelines/toolbars), [Alerts](https://developer.apple.com/design/human-interface-guidelines/alerts), [Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility), [Disclosure controls](https://developer.apple.com/design/human-interface-guidelines/disclosure-controls) (not in the knowledge folder; flagged)
- [WCAG 2.2 SC 4.1.3 Status Messages](https://www.w3.org/TR/WCAG22/#status-messages) · [MDN env()](https://developer.mozilla.org/en-US/docs/Web/CSS/env) · [MDN IDBFactory.open errors](https://developer.mozilla.org/en-US/docs/Web/API/IDBFactory/open)
