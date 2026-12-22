import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Alchemy from "alchemy";
import { Config, Effect } from "effect";

export default Alchemy.Stack(
  "Undertone",
  {
    providers: Cloudflare.providers(),
    state: Cloudflare.state(),
  },
  Effect.gen(function* () {
    const api = yield* Cloudflare.Worker("Api", {
      name: "undertone-api",
      main: "./src/index.ts",
      compatibility: { date: "2026-06-01" },
      workersDev: true,
      observability: {
        enabled: true,
        headSamplingRate: 1,
        redactQueryString: true,
        logs: {
          enabled: true,
          invocationLogs: false,
          headSamplingRate: 1,
          persist: true,
        },
        traces: { enabled: false },
      },
      env: {
        SESSIONS: Cloudflare.DurableObject("Dictation"),
        APP_ORIGIN: yield* Config.String("APP_ORIGIN"),
        LIMITS: Cloudflare.DurableObject("Limits"),
        OPENAI_API_KEY: yield* Config.Redacted("OPENAI_API_KEY"),
        TYPESAFE_API_KEY: yield* Config.Redacted("TYPESAFE_API_KEY"),
      },
    });
    return { url: api.url };
  }),
);
