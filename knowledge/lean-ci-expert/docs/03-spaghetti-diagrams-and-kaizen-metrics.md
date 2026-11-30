# Spaghetti diagrams, kaizen, and the metrics Gemba Lens reports

## Spaghetti chart / diagram
- LEI ([Spaghetti chart](https://www.lean.org/lexicon-terms/spaghetti-chart/)): "A diagram of the path taken by a product as it travels through the steps along a value stream. So called because in a mass production organization the product's route often looks like a plate of spaghetti."
- ASQ ([Spaghetti diagram](https://asq.org/quality-resources/spaghetti-diagram)): "a visual representation using a continuous flow line tracing the path of an item or activity through a process. As a process analysis tool, the continuous flow line enables process teams to identify redundancies in the work flow and opportunities to expedite process flow."
- ASQ: "areas where many walkways overlap are causes of congestion and delay … The spaghetti diagram helps highlight major intersection points such as these that may not be noticed otherwise."

## Kaizen
- LEI ([Kaizen](https://www.lean.org/lexicon-terms/kaizen/)): "Kaizen is a Japanese word that means "continuous improvement". Kaizen aims to make small, incremental improvements in processes and systems, leading to significant long-term benefits."

## Kaizen Report metrics (Gemba Lens definitions)
The Lean sources above define the *concepts*. The formulas below are Gemba Lens's own definitions, built to be honest and comparable:

| Metric | Formula | Rules |
|---|---|---|
| Walking distance per cycle | Σ calibrated leg lengths for **one cycle** (ft) | Same task, same person/role, same camera position, same calibration method |
| Δ distance | before − after (ft), and Δ% = Δ / before | Always show both |
| Annualized distance | Δft × cycles/day × days/year ÷ 5280 (miles) | Only with **user-entered** volumes, printed next to the number |
| Walking time avoided | Δft ÷ pace × cycles/day × days/year | Pace is an assumption: print it (e.g. 4.0 ft/s) |
| 5S Snap score | 100 × Σ weight(OK zones) ÷ Σ weight(all zones) | Also show "k of n zones OK", and which zones failed |

Worked example with verified arithmetic: `../examples/01-spaghetti-before-after.md` (165.5 → 56.5 ft per cycle, −65.8%).

## Report narrative (practitioner order)
1. Problem at the gemba (what we saw, with the before diagram and 5S Snap result)
2. Countermeasures (what we changed and why: which waste, which S)
3. Results (the table above, with caveats)
4. Sustain plan (audit cadence, owner, next check date)
