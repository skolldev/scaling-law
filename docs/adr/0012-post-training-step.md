# 0012. Post-training is its own step with its own run slot

**Status:** Accepted, M1 prototype round 2 (Nov 2026).

## Context

In the M1 prototype a pretraining run used every technique the lab knew and could mix any data source. A base model trained with human-labeled and preference data in its mix got Instruction following and Chat on its own, so post-training had no purpose. In the first play-through the tester never post-trained. Post-training was also hidden in a "Kind" dropdown in the planner, and only one run could train at a time, so tuning a model meant stopping the next base model.

The GDD (section 9) describes a chat model as a base model plus instruction tuning and preference training, and describes post-training as cheaper than pretraining.

## Decision

- **Data stages.** Every data source has a `stage`, either `pretraining` or `post_training` (`data/data_sources.toml`, validated by the schema). Web crawl, code, books and licensed media are for pretraining. Human-labeled, preference, synthetic and user data are for post-training. A run that mixes the wrong stage is rejected with a plain-English reason.
- **Techniques by phase.** A pretraining run trains with every known technique except those in the `post_training` field (`pretrainingTechniques()`). A post-training run adds the post-training techniques to its base model's recipe, as before. Capabilities need their techniques, so base models can reach Fluent text, Code, Long context and Vision, while Instruction following, Chat, Tool use, Reasoning and Computer use come only from post-training.
- **Two run slots.** `LabState.run` is the pretraining slot and `LabState.postRun` is the post-training slot. When both train, the post-training run gets 10% of the training compute (`POST_TRAINING_SHARE`) and the pretraining run gets the rest. A run alone gets all of it. The run controls take an optional `slot`, which defaults to `"pretrain"`.
- **Post-training compute.** A post-training run needs at least 5% of its base model's pretraining compute (`POST_TRAINING_COMPUTE_SHARE`), because most of the work is the model generating and scoring its own answers. Its data cost is a small labeled mix (200 million tokens). Alone it takes about a twentieth of the base run's time. Beside a pretraining run it takes about half. That creates a real choice between waiting and pausing the base run.
- **The offer.** `postTrainingOffer()` in the planner says what post-training a base model can do now: the capabilities it would add, a ready run spec using only the data those capabilities need, the time and data cost, and, when it can add nothing, the next capability within reach and the technique it waits for. The interface shows this on each base model's Post-train button and starts the spec as is. The planner now plans base models only.
- **Save version 4** adds `postRun`, and moves a post-training run in an older save's single slot into it.

All numbers are placeholders for balancing.

## Consequences

- The historical bot still unlocks Code in April 2021 and Chat in January 2022, now through `postTrainingOffer()`.
- Base model quality moves slightly (2022: 87.3 to 86.9), because the high-quality labeled data no longer joins the pretraining mix.
- Rivals still release finished models that combine both steps. Frontier quality uses the same combined recipe.
- Post-training a post-trained model is not possible. When new post-training techniques arrive, the player post-trains the base model again. The interface notes when the best base model could gain capabilities.
- Reasoning RL (GDD section 9) fits this slot later, with a larger compute share.
