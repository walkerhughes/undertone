# Context experiments

How soon can we display an emotion expressed in words without constantly changing our minds?

These early Python experiments use three Jev Score questions on a 0 to 3 intensity scale.
The archived Score runs retain their original frustration question. The [current app](../README.md) and benchmark use annoyance and five other independent Noul probabilities.
Run all commands from the repository root.

## Replay the first experiment

Install [uv](https://docs.astral.sh/uv/) and run these commands from the repo root. The saved results need no API key.

```sh
uv run --project evaluation --locked python -m evaluation.replay.probe --replay evaluation/replay/fixtures/branches.jsonl
uv run --project evaluation --locked python -m evaluation.replay.probe --replay evaluation/replay/fixtures/isolated.jsonl
```

Each row adds one word, including its punctuation. Read the three columns independently. Each [Jev Score](https://docs.typesafe.ai/primitives/score) ranges from 0 (no evidence) through 1 (hint) and 2 (clear) to 3 (emphatic). Confidence and per-level probabilities are separate fields in the recordings. These scores describe only the language in each excerpt.

## Where the reading changes

One run of jev-1.14.0 with three independent questions sharing the same text. Values below are raw intensities. The second sentence sees the first as context.

| Current text | Joy | Frustration | Relief |
|---|---:|---:|---:|
| Great, | 1.76 | 0.31 | 0.67 |
| Great, another | 0.47 | 1.52 | 0.10 |
| Great, another delay. | 0.06 | 1.97 | 0.01 |
| Wait, | 0.10 | 0.17 | 0.22 |
| Wait, that gives us time | 0.93 | 0.05 | 1.38 |
| Wait, that gives us time to make the connection! | 1.48 | 0.03 | 1.76 |
| Great, they held the train for us! | 2.27 | 0.22 | 1.97 |
| Great, I guess we're stuck here. | 0.07 | 1.85 | 0.02 |

Frustration rises before “delay.” Try “Great, another chance!” as a counterexample before trusting that early signal. At “Wait,” a forced winner would surface relief at only 0.22. This is a useful case for testing abstention.

Removing the preceding sentence lowered relief at all nine matched prefixes. At “Wait, that gives us” it fell from 0.77 to 0.23. At “connection!” it fell from 1.76 to 1.54 while joy rose from 1.48 to 1.60. One story cannot establish accuracy or cross-emotion comparability. We need independent human labels before using these differences to rank emotions.

The branch run contains 25 frames and 23 unique calls. The three openings reuse one observation. Deduplicate by observation within each file. Median SDK round trip was 75.64 ms and nearest-rank p95 was 123.74 ms, including the first call. These are sequential text requests. No microphone, transcription or rendering time is included.

## Collect fresh results

Copy .env.example to .env if missing and fill in TYPESAFE_API_KEY. OpenAI is unused here. Preview is offline. Live commands send the scripted prefixes to TypeSafe and may incur charges.

```sh
cp -n .env.example .env
uv run --project evaluation --locked python -m evaluation.replay.probe --preview
uv run --project evaluation --locked python -m evaluation.replay.probe --live
uv run --project evaluation --locked python -m evaluation.replay.probe --live --isolated
```

The first live command sends 23 requests. The second sends nine without the preceding sentence. Each writes an independent timestamped JSONL file under ignored runs/. Replay prints rows in order with measured SDK latency. Revision numbers count words.

## Two rolling windows

Replay a topic change offline or type your own lines with a TypeSafe key.

```sh
uv run --project evaluation --locked python -m evaluation.replay.windows --replay evaluation/replay/fixtures/windows.json
uv run --project evaluation --locked python -m evaluation.replay.windows --type
```

Press Enter to score each line. A blank line quits. Typed mode sends the trailing 20 and 80 whitespace-separated words to TypeSafe and saves no transcript on disk. Each distinct window gets its own request with three independent Score questions. Until word 21 the windows share one answer. To repeat the scripted experiment live, run `uv run --project evaluation --locked python -m evaluation.replay.windows --demo` (13 requests).

Both scores describe the whole excerpt. In this run the first 20 words described a cancelled train. After 20 words about a park, frustration measured 0.12 over the last 20 words and 2.63 over all 40 available words. After 58 new words, the longer excerpt still scored 2.38 for frustration alongside 2.27 for relief. Once most of the train story left the window, frustration dropped to 0.30.

The longer score can preserve a single vivid event. It measures the entire excerpt, so an earlier event can keep the score high even after the topic changes. The two windows can cut through sentences and change abruptly as words drop out. This single scripted replay does not establish an optimal window length.

## Reproduce the probability experiment

The [seven-line recording](../evaluation/replay/fixtures/presence.json) checks the Jev prompts used by the Worker. The app plays a separate [intro transcript](../frontend/intro.json).

With a TypeSafe key, run `uv run --project evaluation --locked python -m evaluation.replay.presence` to print a fresh scripted replay. This uses the same twelve questions as the app and may incur charges.

## Check the experiment

```sh
uv run --project evaluation --locked ruff check evaluation
uv run --project evaluation --locked ruff format --check evaluation
uv run --project evaluation --locked python -m unittest -v
```
