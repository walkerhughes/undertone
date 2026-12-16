# Undertone

## Live dictation

Set OPENAI_API_KEY and TYPESAFE_API_KEY in the ignored .env file. Build the frontend once and start the local server from the repository root.

```sh
cd frontend && npm ci && npm run build && cd ..
uv run --locked python -m src.server
```

Open [Undertone](http://127.0.0.1:8765/), choose **Live Dictation**, click **Start dictation**, allow microphone access, speak and click **Stop dictation** to finalize. Switching to **Demo** stops an active recording. Return to **Live Dictation** to see your transcript, readings and selected moment. Reloading the page or starting a new dictation clears the previous session. The local app keeps dictation in memory and does not save audio or transcripts to disk. Live requests use paid APIs. The app sends microphone audio to OpenAI [gpt-live-transcribe](https://developers.openai.com/api/docs/guides/realtime-transcription/) and up to 80 recent transcript words to TypeSafe. Keys stay on the local server.

The browser uses Jev [Noul](https://docs.typesafe.ai/primitives/noul) for joy, frustration, relief, sadness, fear and surprise. A percentage answers whether that emotion appears anywhere in the excerpt. All six percentages can be high. The first 20 words share one request. After that, distinct windows run concurrently. Readings are coalesced during speech and the final transcript replaces provisional text. Time series plots every accepted reading against elapsed seconds since listening started, using browser receipt time. The scripted replay uses moment numbers because the text has no audio timestamps. Tap an emotion to highlight it in both charts. Tap again to clear the highlight. Both charts retain the entire session. Drag across either one to snap to a recorded reading during or after dictation. The slider and arrow buttons step by reading. The transcript shows the original prefix, marks additions or corrections in yellow and fades the continuation. When a final correction changes the prefix, earlier readings preserve the provisional transcript. Choose **Live** or **Latest** to follow the newest text again.

Diamonds mark up to three distinct readings per window with the largest absolute probability changes from the preceding reading. Each moment is represented by its largest change. Choose a diamond or use **Biggest jumps** to navigate by signed percentage points. Highlight an emotion to see its own jumps. Zero changes and the initial reading are excluded.

**Inspect** pins the reading and shows the exact excerpts sent to Jev, the preceding excerpts and each probability change in percentage points. Changes can reflect multiple added words, corrections or words leaving a window. This comparison does not isolate a single word’s causal effect. Run `uv run python -m evaluation.presence` to print a fresh scripted probability replay.


How soon can we display an emotion expressed in words without constantly changing our minds?

## Replay the first experiment

Install [uv](https://docs.astral.sh/uv/) and run these commands from the repo root. The saved results need no API key.

```sh
uv run --locked python -m evaluation.probe --replay samples/branches.jsonl
uv run --locked python -m evaluation.probe --replay samples/isolated.jsonl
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
uv run --locked python -m evaluation.probe --preview
uv run --locked python -m evaluation.probe --live
uv run --locked python -m evaluation.probe --live --isolated
```

The first live command sends 23 requests. The second sends nine without the preceding sentence. Each writes an independent timestamped JSONL file under ignored runs/. Replay prints rows in order with measured SDK latency. Revision numbers are word indices, not audio timestamps.

## Project layout

The live app and evaluation commands share the Jev model and window definitions. Run Python modules from the repository root. Each Python module has a sibling `test_<module>.py` file.

| Location | Responsibility |
| --- | --- |
| `src/server.py` | Serve the local UI and open the dictation WebSocket. |
| `src/transcription.py` | Forward audio, coalesce revisions and discard stale predictions. |
| `src/scoring.py` | Ask Jev six questions across the two rolling windows. |
| `evaluation/` | Run prefix probes, compare windows and generate the probability replay. |
| `samples/` | Store the scripted inputs and recorded answers used by the tests and UI. |
| `frontend/` | Render transcription, playback, charts and the inspector. |

## Check the experiment

```sh
uv run --locked ruff check
uv run --locked ruff format --check
uv run --locked python -m unittest -v
```

## Two rolling windows

Replay a topic change offline or type your own lines with a TypeSafe key.

```sh
uv run --locked python -m evaluation.windows --replay samples/windows.json
uv run --locked python -m evaluation.windows --type
```

Press Enter to score each line. A blank line quits. Typed mode sends the trailing 20 and 80 whitespace-separated words to TypeSafe and saves no transcript on disk. Each distinct window gets its own request with three independent Score questions. Until word 21 the windows share one answer. To repeat the scripted experiment live, run `uv run --locked python -m evaluation.windows --demo` (13 requests).

Both scores describe the whole excerpt. In this run the first 20 words described a cancelled train. After 20 words about a park, frustration measured 0.12 over the last 20 words and 2.63 over all 40 available words. After 58 new words, the longer excerpt still scored 2.38 for frustration alongside 2.27 for relief. Once most of the train story left the window, frustration dropped to 0.30.

The longer score can preserve a single vivid event. It is neither a moving average nor evidence that frustration colors the current sentence. The two windows can cut through sentences and change abruptly as words drop out. This single scripted replay does not establish an optimal window length.

## Visual replay

From `frontend/`, run `npm ci` and `npm run build`. Open `dist/index.html` directly in a browser. The standalone page embeds the scripted recording and fonts. No server or API key is needed. For development, use `npm run dev`. After building, run `npx playwright install chromium --only-shell` and `npm test` to verify the standalone file.

The page opens at moment 05. Use the circular arrow to replay from the start, select a transcript line or scrub either chart. Inspect shows both exact excerpts and their Jev outputs. Ribbon thickness shows Jev’s independent yes probability for each emotion. The browser uses samples/presence.json. The earlier CLI experiments use intensity scores. Each numbered moment is a recorded observation. The curves between them and playback timing are illustrative.

### UI components

The React interface uses Vercel Geist Sans and Geist Mono, the [Vercel AI Elements Transcription component](https://github.com/vercel/ai-elements/blob/main/packages/elements/src/transcription.tsx) adapted to locally typed segments, and [shadcn/ui](https://ui.shadcn.com/) controls. The interactive SVG charts share one selection across both windows. Click a probability row to highlight that emotion. The browser tests include a simulated microphone and WebSocket so no credentials are required.
