---
name: ux-writing
description: 'Plain-language UI copy for Gemba Lens: labels, errors with recovery, Lean terms used correctly, the privacy notice.'
when_to_use: Use when writing any user-visible text, error message, onboarding or privacy wording.
user-invocable: false
metadata:
  skill-id: S25
  owner: ux-designer-apple-hig
  shared-with:
  - lean-ci-expert
  - privacy-security-reviewer
  - meta-agent
  source: docs/expert-roster.md
---

# UX writing

- Voice: plain, calm and specific. Shop-floor users, often on a tablet. Sentence case. Verbs on buttons ("Take audit photo", "Save standard").
- Errors = what happened + what to do: "Couldn't line up the photo with the standard. Tap the 4 corners to align it manually."
- Lean terms come from `lean-5s` / `spaghetti-motion-waste`. Say "5S Snap score", not "5S score".
- Privacy notice (Spaghetti): "Gemba Lens never saves video. It keeps only a line of dots showing where someone walked." It must stay true (privacy-security-reviewer verifies).
- Data-loss honesty: "Your library lives only on this device. Export it to keep a backup."
- No jargon in the default UI (homography, MOG2, CLAHE). Technical terms only in Advanced/Diagnostics.
- Copy deck lives in `docs/design/ux/copy.md`. Engineers use its keys.
