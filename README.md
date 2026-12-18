# Undertone

Undertone shows how emotion expressed in words changes as you speak. **Current** follows what the latest words express. **Sustained** tracks emotions that persist or recur. Both use up to 80 recent words.

> Great, another delay. Wait, that gives us time to make the connection!

![Undertone showing Current and Sustained emotion probabilities alongside the transcript](docs/undertone-demo.png)

## Architecture and stack

The React frontend uses Vite, Tailwind CSS, shadcn/ui and Motion. A local Python server built with `aiohttp` serves the app and handles the `/live` WebSocket. It streams audio to OpenAI and runs Jev classification in a separate `asyncio` task so words appear without waiting for predictions.

```mermaid
sequenceDiagram
    actor User
    participant UI as Browser (React)
    participant API as Python (aiohttp)
    participant STT as OpenAI Realtime
    participant Jev as TypeSafe Jev

    User->>UI: Speak into the microphone
    par Live transcription
        loop While recording
            UI->>API: Stream 50 ms audio chunks
            API->>STT: Forward audio
            STT-->>API: Transcript changes
            API-->>UI: Updated text and revision number
            UI->>UI: Show new words in light grey
        end
    and Emotion classification
        loop When new text is available
            Note over API: Group partial updates for 250 ms
            API->>Jev: Last 80 words with 12 Noul questions
            Jev-->>API: Six probabilities each for Current and Sustained
            alt Revision still current
                API-->>UI: Probabilities and revision number
                UI->>UI: Turn scored words black and update rankings
            else Newer text arrived
                API->>API: Discard stale predictions
            end
        end
    end
```

Each reading uses one Jev request. When you stop recording, OpenAI’s final transcript replaces the draft. The server sends the final predictions before marking the session complete.

## Try the demo

With Node.js 24 and npm, run the following from the repository root. The demo uses recorded predictions and needs no API keys.

```sh
cd frontend
npm ci
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open [Undertone](http://127.0.0.1:5173/). Click a diamond to jump to a large probability change, then choose **Inspect** to compare the exact text Jev saw before and after it.

Jev estimates how likely the words are to express joy, annoyance, relief, sadness, fear or surprise. Each emotion is scored independently, so several can be high at once. The readings describe language only.

## Live dictation

Set `OPENAI_API_KEY` and `TYPESAFE_API_KEY` in the root `.env` using [the example](.env.example). From the repository root, build the frontend and start the Python server with [uv](https://docs.astral.sh/uv/).

```sh
cd frontend && npm ci && npm run build && cd ..
uv run --locked python -m src.server
```

Open [the Python app](http://127.0.0.1:8765/), select **Live Dictation**, then **Start dictation**. Choose **Stop dictation** to finalize the transcript.

Live mode uses paid APIs. TypeSafe receives up to 80 recent words per excerpt. Undertone keeps sessions in memory. Reloading clears the transcript.

[Emotion benchmark](evaluation/README.md) · [Context experiments and results](docs/experiments.md)
