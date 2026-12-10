# Tuning set vs. test set, and how to present v1 vs. v2

Owner: Kai (lean-ci-expert). The first section is ready to paste into the How it works page.

## How it works: why we test on photos we never tuned on
<!-- method-paragraph -->
We adjusted the app's settings using one set of photos. We measured how well it works using a different set. Think of studying with practice questions, then taking an exam you have never seen. If you saw the exam questions while studying, a good mark would prove little. So the test photos stayed out of sight while we tuned. When the settings were final, we froze them. Then we ran the test photos once. If we had run them again and again, adjusting after each run, the test would turn into more practice. The numbers shown here come from that single run. All photos are made-up scenes, and there are only 27 of them. Real workplaces will be harder. Check results at the gemba.
<!-- /method-paragraph -->

(Word count of the paragraph: about 130.)

## Honesty rules for showing v1 vs. v2
1. **Same test set, same run rules.** Both versions are scored on the same 27 photos with the same truth labels. State that v2's settings were tuned on a separate set and the test set was run once.
2. **Show both numbers, side by side,** with counts ("21 of 27 zones right", not only "78%"), even where v2 is no better.
3. **Show the failures.** List what v2 still gets wrong (look-alikes of the same color, glare cases) with example photos. Do not show only wins.
4. **Say synthetic-only and small.** "27 made-up photos. This is evidence the rules work in these scenes, not a promise for your workplace." No claim like "accurate" or "reliable" without that line.
5. **No peeking afterwards.** If the test set is ever run again after changes, label it as a new run and say the test set is no longer unseen. Prefer a fresh test set.

## Sources
[LEI, Kaizen](https://www.lean.org/lexicon-terms/kaizen/) (small, honest, repeated improvement) · general practice for held-out evaluation; no Lean source applies. Label: not verified against an external reference.
