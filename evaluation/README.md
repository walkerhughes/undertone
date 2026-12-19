# How well does Jev recognize emotion in text?

## What we found

- **The question changed how quickly Jev moved on.** After a train complaint, “I went to the park this afternoon” dropped Current annoyance from 94% to 19%. Sustained stayed at 76% on the same text.
- **We chose Experiment E for live dictation.** It caught both scripted topic changes at the first checkpoint. On written comments, it produced 26 fewer false positives than C at the same recall.
- **Precision remains low.** E found 34 of 46 human labels, but only 14.7% of its predictions matched one. The app displays raw model estimates.

## Open questions

- How quickly should Sustained fade after a topic change? Can it distinguish an unresolved complaint from one the speaker has moved past?
- Will the results hold across speakers, transcription revisions and less obvious shifts?
- Can we calibrate E for each emotion without losing sensitivity to new ones?

## Why the live app uses Experiment E

We replayed a [seven-line script](replay/fixtures/presence.json) with Jev 1.14.0. After a cancelled train, the speaker says “Anyway, changing topics, I went to the park this afternoon.” The table shows the first checkpoint where annoyance fell **below 50%**, in words since the switch. We sampled after each line, so the exact crossing is unknown.

| Experiment | Questions and context | First chart | Second chart |
| --- | --- | ---: | ---: |
| A | Emotion anywhere in the last 20 vs. 80 words | 20 | 78 |
| B | Current over 20 words, Sustained over 80 | 10 | 40 |
| C | Current and Sustained over the same 80 words | 10 | 40 |
| D | Current over 20 vs. 80 words | 10 | 10 |
| **E** | **C with a stricter evidence requirement** | **10** | **58** |

C matched B’s timing using one shared excerpt. D showed that even with the full complaint in view, Jev could focus on the latest words. E asks whether the words provide enough evidence to be reasonably confident. The [live implementation](../src/Jev.ts) sends 12 independent yes/no questions in one request, six per chart, over up to 80 words.

We also removed “Anyway, changing topics” from C and E. After the remaining seven words, Current annoyance fell to 13% for C and 19% for E. Sustained stayed above 50% until the 55-word checkpoint in both runs. This is one scripted transition with two phrasings. We have no human labels for how long the theme should persist.

## Did the evidence requirement help?

We evaluated Jev 1.14.0 on 300 [GoEmotions](https://aclanthology.org/2020.acl-main.372/) development comments. We looked for joy, annoyance, relief, sadness, fear and surprise. Annotators marked 46 of 1,800 possible comment–emotion pairs as positive (2.56%).

We evaluated **Current** on whole comments at a 50% cutoff. GoEmotions has no labels for persistence across a conversation.

| Prompt | Precision | Recall | False positives | ROC AUC | Calibration error |
| --- | ---: | ---: | ---: | ---: | ---: |
| Evidence only | 15.0% | 78.3% | 204 | 0.902 | 16.79% |
| C · Current | 13.2% | 73.9% | 224 | 0.886 | 17.89% |
| E · Current with evidence | 14.7% | 73.9% | 198 | 0.889 | 15.58% |

Evidence alone ranked labels best on isolated comments. E gave us the distinction between recent expression and recurring themes, with lower calibration error than C. The tradeoff was slower decay in Sustained on the explicit replay.

## Earlier experiments with the evidence-only prompt

These comparisons use the [evidence-only questions](calibration.py). The live app uses neither the Choice gate nor a fitted calibrator.

### Does Choice improve precision?

Each independent Noul asks whether the speaker expresses one emotion. Choice selects a single emotion. A companion Noul asks whether any of the six apply, so the system can abstain.

| Decision rule | Precision | Recall | False positives |
| --- | ---: | ---: | ---: |
| Six Nouls at 50% | 15.0% | 78.3% | 204 |
| Choice with a 50% gate | 15.6% | 71.7% | 178 |
| Choice with a 70% gate | 20.1% | 69.6% | 127 |
| Six Nouls at 66% | 18.8% | 69.6% | 138 |

At matched recall, both approaches recovered 32 of 46 labels. Choice produced 11 fewer false positives. We chose the 66% cutoff after seeing the results, so this comparison is exploratory. The gate itself averaged 64.8% probability that a target emotion was present. Only 15% of comments had one.

### Can we trust the probabilities?

| Method | Calibration error ↓ | Brier score ↓ | ROC AUC ↑ |
| --- | ---: | ---: | ---: |
| Six independent Nouls | 16.79% | 0.0886 | 0.902 |
| Choice probabilities × companion Noul probability | 8.25% | 0.0640 | 0.883 |
| Six Nouls with logistic calibration | 0.53% | 0.0220 | 0.902 |
| Six Nouls with isotonic calibration | 0.42% | 0.0215 | 0.902 |

We fitted each calibrator on 600 separate comments, pooling all six emotions. Calibration error averages the gap between predictions and observed frequencies across ten equal-width bins, weighted by bin size. Individual emotions may still be poorly calibrated.

## Reproduce the Choice comparison

Run `uv run --project evaluation --locked python -m evaluation.choice` from the repository root with `TYPESAFE_API_KEY` in `.env`. An empty cache requires 600 paid Jev requests. The [comparison](choice.py) uses the [manually revised questions](calibration.py). The statistical calibration rows came from a separate exploratory analysis.

See the [experiment notes](experiments.md) for prompt revisions, GEPA, Score, and the local TF-IDF baseline.
