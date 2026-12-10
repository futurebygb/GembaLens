# 5S Snap v2: what the two new rules should mean

Owner: Kai (lean-ci-expert). Practitioner view, for the CV expert and UI copy. Builds on `wording-and-metrics.md` §2.

## Answer first
- A **different-colored look-alike in a slot** gets **Out of place**, with the reason line "Something is here, but its color doesn't match the standard." **No new label.** No arrow, because there is no place to point to.
- A tool **found in its own spot with the expected shape** is **OK**, even in dim light, glare or shadow, as long as the color check also passes.

## Why Out of place, not Missing
| Option | Practitioner verdict |
|---|---|
| Missing | Says the slot is empty. It is not. A person would look at an empty slot and think the app is broken, and trust drops. |
| New label | A fourth status adds legend, score and report rules for one case. Not worth it in v1/v2. |
| **Out of place** | Something stands in a home it doesn't belong in. That is the plain meaning of a Set in Order miss ("a place for everything and everything in its place"). It counts as not OK in the score, same as Missing. |

Update the status definition to: **Out of place**: "the zone holds something that doesn't match the standard, or the item was found elsewhere in the photo (an arrow shows where)."

The real tool is probably also absent. The app cannot tell, and need not. The reason line tells the person what to check at the gemba.

## When "found in its own spot" is legitimately OK
All of these must hold:
1. The shape matches the standard patch at the zone's home position (not shifted beyond the zone's tolerance).
2. The color check passes (the lighting-robust check must not skip color).
3. The photo is aligned to the standard (automatic or by hand).

It is **not** OK just because the zone is "not empty". Dim light may lower the diff, but it must not rescue a wrong item.

## What the app must still not claim
- That the tool is the **right tool** (a look-alike of the same color and shape passes).
- That it is **right-sized**, **works**, **is calibrated**, or is **clean** (Shine is not measured).
- That it is **put back correctly** (orientation, a tool hanging upside down may still pass).
- That the whole area is 5S compliant. Keep the footnote: "5S Snap checks Set in Order against your standard photo. Sort, Shine and Sustain still need a walk at the gemba."
- Wording: say "matches the standard", never "correct" or "verified".

## Acceptance criteria (for Vera)
- **AC-5S-V2-01** Tool in its own zone, dim/glare/shadow audit, right color: zone is OK.
- **AC-5S-V2-02** Different-colored look-alike in the zone: zone is Out of place, reason line shown, no arrow.
- **AC-5S-V2-03** Empty zone (nothing there): still Missing.
- **AC-5S-V2-04** Look-alike of the same color and shape: may pass. The docs and "How it works" say so (known limit).
- **AC-5S-V2-05** Out of place (look-alike) zones count as not OK in the 5S Snap score and the "k of n zones OK" count.
- **AC-5S-V2-06** Practitioner story: a toolroom shadow board, two wrenches missing, one red-handled pliers hung in the blue-handled pliers' slot. Result: 2 Missing, 1 Out of place, others OK.

## Ground truth conflict (note for the page)
Some of the test answers (the "ground truth" the app is scored against) call a look-alike sitting in a slot "Missing", because the right tool is gone. The app now says "Out of place" for a different-colored look-alike, since the slot is not empty. We kept the test answers unchanged, so in those cases the app is counted wrong even though both labels mean "this slot is not OK"; they differ only in the word, not in the score.

(Review K2, 2026-12-10: the implementation in `public/js/cv/five-s.js` matches these rules. Known limits to list under "How it works": a dark-gray look-alike of a light tool reads like an empty outline and is shown as Missing; a moved tool that is not found is shown as Missing, not Out of place. Both are not OK in the score either way.)

## Sources
[LEI, 5S](https://www.lean.org/lexicon-terms/five-s/) · [ASQ, 5S](https://asq.org/quality-resources/five-s-tutorial) · [EPA, 5S](https://www.epa.gov/sustainability/lean-thinking-and-methods-5s)
