---
name: apple-hig-interaction
description: 'Apple Human Interface Guidelines interaction design for Gemba Lens: navigation, sheets, toolbars, direct manipulation, touch targets, states.'
when_to_use: Use when designing or implementing any flow, screen structure, or Canvas interaction (zones, 4 corners, calibration points).
user-invocable: false
metadata:
  skill-id: S22
  owner: ux-designer-apple-hig
  shared-with:
  - ui-designer-apple-liquid-glass
  - frontend-web-engineer
  source: docs/expert-roster.md
---

# Apple HIG interaction design

- IA: **Library** (work areas) → **Work area** (tabs: 5S Snap · Spaghetti · Reports) → task flows presented as **sheets**. One primary action per screen.
- Toolbars hold contextual actions. Destructive actions are red, need confirmation, and offer Undo where possible.
- Direct manipulation on Canvas: drag to create a zone, handles to resize, long-press/secondary-click for rename/delete, pinch/scroll zoom with a visible zoom level. The 4-corner and calibration flows use numbered markers with a magnifier loupe under the finger.
- Touch targets ≥ 44×44 pt. Keyboard and pointer equivalents for every gesture.
- Every screen has designed **empty, loading (determinate where possible), error and success** states. Never an endless spinner (docs/08).
- Camera permission: explain first (pre-permission sheet), then the system prompt, then specific recovery for each error.
- Progressive disclosure: thresholds and tuning live under "Advanced".
- Deliverables in `docs/design/ux/`: flow diagrams, screen specs, interaction specs, copy deck.
