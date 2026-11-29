# 0015. Research shows its payoff and every run leaves a report

**Status:** Accepted, M1 prototype round 2 (Nov 2026).

## Context

In the first play-through the tester said "I had no idea what research does". A technique's effect lived only in a hover tooltip, and nothing showed what researching it early was worth. The M1 exit criteria also ask that playtesters can explain why a run went badly, and the game gave them only a quality number and a list of capabilities.

The round-2 plan answers both: payoff tags on research in the player's terms (section 3.4), and a short report after every run (section 3.6).

## Decision

**Payoff tags.** `researchPayoff()` (`payoff.ts`) compares the lab without a technique and with it, and returns structured tags. The view turns them into words, so the sim holds no player-facing text.

- **Quality:** how much the planner's current Best quality option gains with the technique, using the player's real planner settings (budget, data mix, checkpoints). Those settings now live in the Prototype instead of inside the planner panel, so the Research panel can read them. Gains under half a point are left out.
- **Capability:** each capability that needs the technique, with any other techniques it still needs ("Unlocks Chat (with Chat assistant)").
- **API, data, planner:** "Opens the API", "Unlocks Preference data", "Shows the quality curve", "Finds the best size for a budget".
- **Time:** when it goes public, and how many months early researching from now gets it. It counts points already spent, and says when the technique would go public before research finishes.

Because the comparison removes the technique and adds it back, the same function works after research. The "research done" note in the log uses it to say what changed: "Few-shot prompting done. You can open the API now, 14 months before anyone else."

**Run report.** When a run finishes, `runReport()` (`report.ts`) builds a `RunReport` and stores it on the model:

- **Limits.** Each one is the quality a single fix would add at the same compute, from the formula:
  - the split (the best split from `bestSplit()`, ADR 0014);
  - the data (the best mix of the pretraining sources the lab can use, found by trying every subset);
  - techniques (with a formula effect, known now or researchable now).

  Limits under half a point are dropped, and the biggest is "held back most by". Post-training runs have no limits, since they keep their base model's quality.
- **Incidents** by kind, with the calendar months each cost. Run incidents now record `monthsLost`: the repair pause, the slowdown, or the time to redo work lost to a loss spike. Data bugs report the quality they cost, and eval surprises report how far they moved the capability check.
- **Gained:** capabilities no earlier model of the lab had.
- **Nearest miss:** the capability with the fewest missing pieces (quality, techniques, data, capabilities it builds on). For a base model, lacking only post-training counts as one piece, so the report says "Needs post-training".

The Models list opens the newest model's report by itself, and each model has a Report button.

**Save version 6.** Models gain `report`, and run incidents gain `monthsLost`. Models from older saves have no report, and incidents of a run in progress count as costing nothing.

## Consequences

- A quality tag runs the planner twice for each technique. The Research panel memoizes it on what it depends on (known techniques, planner settings, cluster, year), and works out the cheap tags every frame.
- The report's gains are separate what-ifs, not a breakdown: fixing two limits gains less than the two numbers added together. The wording ("if fixed", "Also …") avoids promising a sum.
- Without chips there is no plan, so there are no quality tags. The other tags still show.
- The capability and payoff rules are code. If mods add techniques with new kinds of unlocks, the tag kinds grow with them.
