import { expect, test } from "bun:test";
import { Effect } from "effect";
import { FetchHttpClient } from "effect/http";
import { Jev } from "./Jev";
const classify = (text: string) =>
  Effect.flatMap(Jev, (jev) => jev.classify(text));

const sample = JSON.parse(
  await Bun.file(
    new URL("../evaluation/replay/fixtures/presence.json", import.meta.url),
  ).text(),
);
const questions = Object.fromEntries(
  Object.entries(sample.questions).map(([id, instructions]) => [
    id,
    { type: "noul", instructions },
  ]),
);

function response() {
  return Response.json({
    model: "jev-1.14.0",
    answers: Object.fromEntries(
      Object.keys(questions).map((id) => [
        id,
        { type: "noul", noul: id.startsWith("current_") ? 0.14 : 0.67 },
      ]),
    ),
  });
}

function withJev(answer: (state: string) => Promise<Response>) {
  return <A, E>(program: Effect.Effect<A, E, Jev>) =>
    Effect.runPromise(
      program.pipe(
        Effect.provide(Jev.layer("test")),
        Effect.provide(FetchHttpClient.layer),
        Effect.provideService(
          FetchHttpClient.Fetch,
          Object.assign(
            async (_url: unknown, init?: RequestInit) => {
              const body = (await new Response(init?.body).json()) as {
                state: string;
                questions: object;
              };
              expect(body.questions).toEqual(questions);
              return answer(body.state);
            },
            { preconnect: fetch.preconnect },
          ),
        ),
        Effect.timeout("3 seconds"),
      ),
    );
}

test("one request per revision matches all twelve replay prompts and both readings", async () => {
  const states: string[] = [];
  const run = withJev(async (state) => {
    states.push(state);
    return response();
  });
  expect(Object.keys(questions)).toHaveLength(12);
  const words = Array.from({ length: 100 }, (_, i) => String(i));
  for (const size of [4, 21, 80, 100]) {
    const input = words.slice(0, size);
    const state = input.slice(-80).join(" ");
    const result = await run(classify(input.join("  ")));
    expect(states.splice(0)).toEqual([state]);
    expect(result.short.state).toBe(state);
    expect(result.long.state).toBe(state);
    expect(result.short.latency_ms).toBe(result.long.latency_ms);
    expect(Object.values(result.short.probabilities)).toEqual(
      Array(6).fill(0.14),
    );
    expect(Object.values(result.long.probabilities)).toEqual(
      Array(6).fill(0.67),
    );
  }
});

test("missing answers cannot become a probability reading", async () => {
  const run = withJev(async () => Response.json({ model: "jev", answers: {} }));
  expect(await run(Effect.isFailure(classify("hello")))).toBe(true);
});
