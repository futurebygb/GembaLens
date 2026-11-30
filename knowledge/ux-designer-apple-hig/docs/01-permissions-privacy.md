# Apple HIG: requesting permission (camera) and privacy

Source: [Apple HIG, Privacy](https://developer.apple.com/design/human-interface-guidelines/privacy)

- "Request permission only when your app clearly needs access to the data or resource. … Ideally, wait to request permission until people actually use an app feature that requires access."
- "Avoid requesting permission at launch unless the data or resource is required for your app to function."
- Purpose string: "Aim for a brief, complete sentence that's straightforward, specific, and easy to understand. Use sentence case, avoid passive voice, and include a period at the end."
- Custom screen before the system alert, when extra detail is essential:
  - "Include only one button and make it clear that it opens the system alert."
  - "Use a term like "Continue" or "Next" to title the single button". Avoid "Allow", which mimics the system's allow button.
  - "Don't include additional actions in your custom screen or window, unless needed to obtain a legal consent. For example, don't provide a way for people to leave the screen or window without viewing the system alert — like offering an option to close or cancel."
  - "Never precede the system-provided alert with a custom screen or window that could confuse or mislead people."

## Web specifics (MDN getUserMedia)
- The browser always asks at least once, shows a recording indicator, and the page cannot style the prompt.
- Errors to design for: `NotAllowedError` (denied, or blocked by policy), `NotFoundError` (no camera), `NotReadableError` (in use by another app), `OverconstrainedError`, `TypeError` (not HTTPS). See `knowledge/privacy-security-reviewer/docs/01-*`.

## GL application
- Ask for the camera **only** when the user taps "Use camera" in the Spaghetti tool. Video upload needs no permission at all, so offer it as an equal option.
- The pre-permission sheet carries the privacy promise and exactly one button, "Continue". The worked example is `../examples/01-camera-permission-flow.md`.
