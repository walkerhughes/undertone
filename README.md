# Undertone

Undertone shows how emotion expressed in words changes as you speak. **Current** follows what the latest words express. **Sustained** tracks emotions that persist or recur. Both use up to 80 recent words.

[Try the live app](https://undertone-jev.vercel.app/). The example plays automatically at 1.5× using saved Jev readings.

![Undertone showing Current and Sustained emotion probabilities alongside the transcript](docs/undertone-demo.png)

## Architecture and stack

The React frontend uses Vite, Tailwind CSS, shadcn/ui and Motion. A Cloudflare Worker runs the TypeScript backend with Effect. A Durable Object checks session limits before another handles the `/live` WebSocket. Transcription and classification run concurrently, so words appear while Jev is still scoring them.

![React on Vercel connects over WebSocket to a Cloudflare Worker. A rate limiter controls access, and a dictation session connects to OpenAI Realtime and TypeSafe Jev.](docs/architecture.svg)

Each reading uses one Jev request. When you stop recording, OpenAI’s final transcript replaces the draft. The server sends the final predictions before marking the session complete.

## Try the demo

To run the example locally without API keys, start in the repository root with Node.js 24 and npm.

```sh
cd frontend
npm ci
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open [Undertone](http://127.0.0.1:5173/). Click a diamond to jump to a large probability change, then choose **Inspect** to compare the exact text Jev saw before and after it.

Jev estimates how likely the words are to express joy, annoyance, relief, sadness, fear or surprise. Each emotion is scored independently, so several can be high at once. The readings describe language only.

## Live dictation

Keep the frontend running. Set `OPENAI_API_KEY` and `TYPESAFE_API_KEY` in the root `.env` using [the example](.env.example). In a second terminal at the repository root, start the local Worker.

```sh
npm ci
npm run dev
```

Select **Start dictation** on the same page and allow microphone access. Each recording ends after 60 seconds. The Worker allows three starts per IP per hour and 60 total per rolling 24 hours.

Live mode sends audio to OpenAI and up to 80 recent words to TypeSafe. Both APIs incur charges. Reloading clears the transcript from the page. The Worker stores start times and opaque network identifiers for rate limiting. Python is optional and used only for evaluation.

[Development and deployment](docs/development.md) · [Emotion benchmark](evaluation/README.md) · [Context experiments](docs/experiments.md)
