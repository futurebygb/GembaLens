# Apple HIG: sheets, alerts, progress indicators, toolbars

## Sheets
Source: [Apple HIG, Sheets](https://developer.apple.com/design/human-interface-guidelines/sheets). "A sheet helps people perform a scoped task that's closely related to their current context."
- "If you provide a Done button, always pair it with a Cancel button to give people a clear way to dismiss the sheet without confirming or saving their changes, or a Back button to move to a previous step in the sheet."
- "Avoid showing all three buttons — Cancel, Done, and Back — together."
- Detents: "large is the height of a fully expanded sheet and medium is about half of the fully expanded height." "Include a grabber in a resizable sheet."

## Alerts
Source: [Apple HIG, Alerts](https://developer.apple.com/design/human-interface-guidelines/alerts)
- "Use alerts sparingly." "Avoid using an alert merely to provide information."
- "Avoid displaying alerts for common, undoable actions, even when they're destructive. … In comparison, when people take an uncommon destructive action that they can't undo, it's important to display an alert".
- Buttons: "Prefer verbs and verb phrases that relate directly to the alert text". "Always use "Cancel" to title a button that cancels the alert's action." "Avoid using OK as the default button title unless the alert is purely informational." "A specific button title like "Erase," "Convert," "Clear," or "Delete" helps people understand the action".
- "Use the destructive style to identify a button that performs a destructive action people didn't deliberately choose." "If there's a destructive action, include a Cancel button".

**GL:** deleting one audit → no alert, offer Undo instead. Reset app / delete a work area → alert with "Delete Work Area" (destructive) and "Cancel".

## Progress indicators
Source: [Apple HIG, Progress indicators](https://developer.apple.com/design/human-interface-guidelines/progress-indicators)
- "When possible, use a determinate progress indicator." "Keep progress indicators moving".
- "If an indeterminate process reaches a point where you can determine its duration, switch to a determinate progress bar."
- "Be accurate and succinct. Avoid vague terms like loading or authenticating because they seldom add value."
- "If people can interrupt a process without causing negative side effects, include a Cancel button."

**GL:** "Downloading OpenCV (2.5 MB)… 40%" → "Preparing camera analysis…" → ready. Video tracking shows "Frame 120 of 200" with Cancel. Never an endless spinner: after the timeout, show the recovery state (docs/08).

## Toolbars
Source: [Apple HIG, Toolbars](https://developer.apple.com/design/human-interface-guidelines/toolbars)
- "Choose items deliberately to avoid overcrowding."
- "Prefer simple, recognizable symbols for items instead of text, except for actions like edit that aren't well-represented by symbols."
- "Use the .prominent style for key actions such as Done or Submit. Only specify one primary action, and put it on the trailing side of the toolbar."
- "Group toolbar items logically by function and frequency of use." "Minimize the number of groups. In general, aim for a maximum of three."
- "Keep actions with text labels separate" from symbol actions to avoid them reading as one control.
