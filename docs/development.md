# Development and deployment

See the [quick start](../README.md) for local setup. All paths below are relative to the repository root.

## Project layout

The same TypeScript Worker runs locally and on Cloudflare. Python dependencies
and research scripts live in `evaluation/` and are independent of deployment.

| Location | Responsibility |
| --- | --- |
| `src/index.ts` | Check the origin and route each WebSocket to a new Durable Object. |
| `src/Session.ts` | Coordinate audio and revisions, and discard stale predictions. |
| `src/Metrics.ts` | Emit content-free live dictation metrics. |
| `src/Transcription.ts` | Own the scoped OpenAI connection and translate provider events into transcript updates. |
| `src/Socket.ts` | Adapt browser and provider WebSockets to bounded Effect queues. |
| `src/Jev.ts` | Validate twelve Noul answers from one shared excerpt. |
| `alchemy.run.ts` | Define the Cloudflare Worker, Durable Objects, secrets and remote Alchemy state. |
| `src/jev.json` | Share the model, emotion labels, context length and Experiment E prompts with Python. |
| `src/Limits.ts` | Set rolling admission limits for live sessions. |
| `evaluation/` | Run prefix probes, compare windows and reproduce the scripted evaluation. |
| `evaluation/replay/fixtures/` | Store archived Jev responses for offline experiments and regression tests. |
| `frontend/intro.json` | Supply the default transcript, word timings and probabilities for playback. |
| `frontend/` | Render transcription, playback, charts and the inspector. |

## Tests

Run `npm run check && npm test` at the repository root with Bun installed. In `frontend/`,
run `npx playwright install chromium --only-shell`, then `npm run build && npm test`.
The tests use simulated providers. The hosted access test additionally requires
`VITE_LIVE_URL` and a build with `npm run build -- --outDir dist/hosted`.

For Python evaluation tests, run `uv run --project evaluation --locked python -m unittest discover -s evaluation -t .` from the repository root. The Worker and Python tests both check the questions in `evaluation/replay/fixtures/presence.json` against the configured Jev prompts.

## Deployment

Pull requests run checks. Pushes and merges to `main` publish only the affected service after its checks pass. Keep provider Git auto-deployments disconnected to avoid duplicate releases.

| Changes | Release | Repository switch |
| --- | --- | --- |
| Frontend code, assets, dependencies or workflow | Tested static build on Vercel | `DEPLOY_FRONTEND` |
| Worker code, root dependencies, TypeScript config, Alchemy stack or Worker workflow | Alchemy stage `prod` on Cloudflare | `DEPLOY_WORKER` |
| Documentation, evaluations, tests or local Wrangler config alone | None | |

Set each switch to `true` in GitHub Actions repository variables to enable publishing. Remove it to pause that service. Configure these values first.

| Workflow | GitHub Actions variables | GitHub Actions secrets |
| --- | --- | --- |
| Frontend | `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `VITE_LIVE_URL` | `VERCEL_TOKEN` |
| Worker | `CLOUDFLARE_ACCOUNT_ID`, `APP_ORIGIN` | `CLOUDFLARE_API_TOKEN`, `OPENAI_API_KEY`, `TYPESAFE_API_KEY` |

For an existing Wrangler deployment, leave `DEPLOY_WORKER` off during the one-time migration. Run **Worker** manually on `main` with `plan-adoption`. Check the production account, Worker name, and existing `SESSIONS` and `LIMITS` classes before running `adopt` on the same commit. Verify both namespace IDs are unchanged before enabling automatic releases. Normal pushes never use `--adopt`.

Use the exact HTTPS production origin without a trailing slash for `APP_ORIGIN`
and `wss://undertone-api.<subdomain>.workers.dev/live` for `VITE_LIVE_URL`.
Live dictation allows three starts per IP in a rolling hour and 60 across all
visitors in a rolling 24 hours. A single Limits Durable Object stores the last
60 admitted starts with opaque network identifiers. Cancelled and failed starts
count too. Only accepted sessions open a paid connection. The Worker commits
after 60 seconds or 1,200 frames of audio, whichever comes first. The example
uses saved predictions and remains available when limits are reached.

## Live metrics

Open **Workers & Pages → undertone-api → Observability** in Cloudflare.
In [Query Builder](https://developers.cloudflare.com/workers/observability/query-builder/),
filter by the Worker and the `event` below. Replaying the example never calls the Worker.

| Question | Event | Calculation |
| --- | --- | --- |
| How often do people start or hit a limit? | `dictation_started`, `dictation_limited` | Count grouped by `event` |
| How many sessions finish? | `dictation_finished` | Count grouped by `outcome` |
| How quickly is transcription ready? | `dictation_ready` | P50 and P95 of `ready_ms` |
| How long until the first words? | `first_transcript` | P50 and P95 of `first_transcript_ms` |
| How fast is Jev? | `jev_response` | P50, P95 and P99 of `jev_ms` |
| How often do results arrive too late? | `jev_response` | Count grouped by `stale` |
| How much did people use? | `dictation_finished` | Sum `audio_seconds`, `jev_requests` and `stale_predictions`, and inspect P50 of `duration_ms` |

Timings start in the session Durable Object. First transcript time includes silence
before speech. Jev latency covers successful requests, including discarded responses.
Interrupted sessions include disconnects and failures. A killed Worker may never
emit a finish event. Audio forwarded and Jev attempts are usage estimates, not invoices.

Alchemy disables automatic invocation logs and traces and requests query string
redaction. Custom events contain only fixed labels, timings, counts and flags.
Never log audio, transcripts, predictions, errors, headers or visitor IDs.
Cloudflare can attach platform metadata to logs.

## Reading the charts

- **Timing**. Live points use elapsed time when the browser received each reading. The intro replays saved Jev readings at 1.5× using estimated word timings from `frontend/intro.json`. Chart curves interpolate between readings.
- **Experiment E**. The Worker sends the latest 80 words once. Current asks what the latest words express. Sustained asks which themes persist or recur. Both use the same evidence standard. It groups rapid updates and drops stale responses.
- **Revisions**. The final transcript replaces provisional text. Earlier readings preserve the text Jev saw. Scrub either chart or step through readings with the arrow buttons. Yellow marks edits and additions. Grey marks later words.
- **Jumps**. Each chart marks up to three moments with the largest absolute changes in percentage points. Each moment appears once. Select an emotion to filter the jumps. A correction or a word leaving the window can also cause a jump.
- **Session history**. After dictation, use **Example** and **My transcript** to switch between the intro and your session. Reloading or starting another recording clears the previous session.

## Standalone demo

With `VITE_LIVE_URL` unset, run `npm ci && npm run build` in `frontend/` and open `dist/index.html` directly. The file includes the intro readings and fonts. **Open dictation** links to the local dev server.

### Updating the introduction

In the local Vite dev server, finish a dictation and select **Export** before reloading. Review the downloaded JSON before replacing `frontend/intro.json`. It includes transcript revisions, timing and Jev readings. The entire file ships with the frontend.
