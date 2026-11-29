# 0011. API prices follow quality against the frontier

**Status:** Accepted, M1 prototype round 2 (Nov 2026).

## Context

The M1 prototype priced every model against one going price per million tokens, which fell 0.4× a year forever, and grew the API market 6× a year forever. In the first internal play-through, by 2030 the going price was $0.0018 per million and the market was 8 trillion tokens per second. A lab charging $10 per million, about 5,000× the going price, held 0.002% of the market. That was still more demand than its cluster could serve, so it earned $4.5B a month. The lab's valuation then passed $90 trillion and overflowed the money check, which crashed the Money panel. Prices were also whole cents per million tokens, so the rival could not price below $0.01.

Real API prices do not behave like one deflating number. The price of a fixed level of skill falls fast, while the price of the best models falls slowly.

## Decision

- **Frontier quality.** Each month has a frontier quality: the quality of a compute-optimal model trained on that month's frontier compute (`data/frontier.toml`), with every technique public on the field clock and the frontier data mix (`frontierQuality()` in `packages/sim/src/scaling.ts`). The rival's releases use the same recipe.
- **Going price per model.** A model's going price is the frontier price times 10 to the power of (lead ÷ 20), where the lead is the model's quality minus frontier quality, capped at +20 (`goingPrice()` in `packages/sim/src/market.ts`). The frontier price is $20 per million tokens in 2020 and falls 0.8× a year. So a model 20 points behind is worth a tenth, and an ageing model gets cheap fast.
- **Appeal** compares each offer's price with its own going price (elasticity 1.5, unchanged). The rival prices at its model's going price, adjusted by its archetype.
- **Market size** grows 6× a year to 2023, 2.5× a year to 2027, and then holds. 2027 is where the historical compute curve ends.
- **Price unit.** API prices are whole cents per billion tokens (`priceCentsPerBillion`), so they go down to $0.00001 per million. Save version 3 migrates the old prices by multiplying them by 1,000.
- **Valuation** is `base × 10^(frontier quality / 30) × 2^(lead / 10) × (1 + reputation / 50)`, with the lead capped at +30, plus 15 × annual revenue. It is capped at $10 trillion (`VALUATION_CAP_CENTS`). The value of a frontier lab grows with the field, and a lab ahead of the frontier is worth more, but no state can overflow money.

All numbers are placeholders for balancing.

## Consequences

- In the play-through's March 2030 situation, the best price is now close to the going rate ($1.12 per million for that model). Charging $10 earns less than half as much, and charging $100 earns a seventh. A test checks that 100× the going price earns less than the going price, even when capacity is short.
- Frontier quality is about 68 in 2020, 94 in 2023, 106 in 2025 and 115 in 2027.
- With the default $20 price, the historical bot earns about $950M in API revenue from 2020 to 2024 and needs about $32M in cash grants, down from $292M.
- A model's going price depends on the date, so the price a player sets ages: holding one price while a model falls behind loses customers. This is intended and matches the GDD's deflation pressure (section 12).
- `apiReferencePrice()` is gone. Code that needs a price now asks for the going price of a quality in a month.
