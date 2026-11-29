# 0010. Players see a quality score; late capabilities are gated by techniques and data

**Status:** Accepted, M1 (Dec 2026). Settles gate G0.

## Context

The scaling formula (GDD section 9) uses the published Chinchilla constants. At the compute-optimal point, raw loss is compressed late in the history: from 2020 to 2025 the frontier grows about 300× in compute while loss moves only 0.16 (1.96 to 1.80). Loss thresholds placed in that band would swing capabilities by years with tiny balance changes, and raw loss is a poor number to show players. The milestone plan listed three fixes: (1) show a quality score on a log scale of reducible loss, (2) make late capabilities depend mostly on techniques and data, with loss only as a floor, (3) re-fit the constants.

## Decision

Options 1 and 2 together. The constants stay as published.

- **Quality score.** `quality = 80 × log10(2 / (loss − E))`, floored at 0 (`qualityScore()` in `packages/sim/src/formulas.ts`). Reducible loss falls as a near-constant power of compute along the frontier, so the score is close to linear in log compute: about 12 points per 10× of effective compute. The 2017 frontier lands near 21 (29 with that year's techniques and data), 2020 near 70, 2023 near 91 and 2025 near 100. Raw loss stays inside the sim; the interface shows quality only.
- **Capabilities** have a `min_quality` floor instead of `loss_threshold` (`data/capabilities.toml`). Floors are low enough that, on the historical curve, the technique and the data decide the year: fluent text 20, instruction following 45, chat 60, code 60, long context 55, vision 55, tool use 60, step-by-step reasoning 85, computer use 90. The floors still bind for labs far behind: with the bot's compute scaled down, chat and code arrive on time at 1/100 of the frontier, a year late at 1/1,000, and not at all by 2024 at 1/10,000 (a test checks the last case).
- **Effective N and D.** A technique's `compute_multiplier` is split evenly between effective N and D (√m each). `params_multiplier` (mixture of experts) raises N only and `data_multiplier` raises D only. The data mix's token-weighted quality multiplies effective D relative to a baseline of 0.4. Repeated epochs count at half value, and nothing past four epochs counts.
- **Calibration lives in code, not a spreadsheet.** `pnpm calibration` prints the frontier table (compute, compute-optimal N and D, loss, quality with and without the year's techniques) from the same formula and content the game uses, and `--csv` writes it for a spreadsheet. This replaces the planned `tools/calibration.xlsx`, which would have duplicated the formula and drifted from it.
- **The historical bot is the regression test.** `tools/src/bots/historical.ts` follows the real compute curve and the field clock. `tools/test/historical-bot.test.ts` fails if chat leaves 2022 ± 1 or code leaves 2021 ± 1. CI also uploads the bot's full report.

## Consequences

- With today's placeholder numbers the bot unlocks fluent text in March 2018 and code in April 2021 (from its yearly pretraining runs) and chat in January 2022 (from post-training its 2021 base model).
- Post-training adds only techniques in the `post_training` field to a base model. Pretraining techniques found later need a new base model.
- Balance work moves capability years by changing floors, technique multipliers or the frontier curve in data, and the bot test shows the effect at once.
- Quality above 100 is reachable after 2025, which leaves room for the speculative era without rescaling.
- The frontier curve (`data/frontier.toml`) is rough public estimates and falls under gate G1 along with technique years.
- Open question for playtests: a lab that spends its starting cash on chips can beat the 2017–2019 frontier by a wide margin, because compute was cheap then. The intended limit is knowledge (fluent text needs Generative pretraining; the planner is blind before Scaling laws). If playtests show early runaway leads, chip prices or the rate of early research are the levers.
