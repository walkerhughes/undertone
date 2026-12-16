# Undertone

How soon can we display an emotion expressed in words without constantly changing our minds?

## Replay the first experiment

Install [uv](https://docs.astral.sh/uv/) and run these commands from the repo root. The saved results need no API key.

```sh
uv run --locked python probe.py --replay samples/branches.jsonl
uv run --locked python probe.py --replay samples/isolated.jsonl
```

Each row adds one word, including its punctuation. Read the three columns independently. Each [Jev Score](https://docs.typesafe.ai/primitives/score) ranges from 0 (no evidence) through 1 (hint) and 2 (clear) to 3 (emphatic). Confidence and per-level probabilities are separate fields in the recordings. These scores describe language, not vocal delivery or private feelings.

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
uv run --locked python probe.py --preview
uv run --locked python probe.py --live
uv run --locked python probe.py --live --isolated
```

The first live command sends 23 requests. The second sends nine without the preceding sentence. Each writes an independent timestamped JSONL file under ignored runs/. Replay prints rows in order with measured SDK latency. Revision numbers are word indices, not audio timestamps.

## Check the experiment

```sh
uv run --locked ruff check
uv run --locked ruff format --check
uv run --locked python -m unittest -v
```
