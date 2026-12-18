import { Clock, Context, Effect, Layer, Schema } from "effect";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";

const emotions = [
  "joy",
  "annoyance",
  "relief",
  "sadness",
  "fear",
  "surprise",
] as const;
const prompts = {
  current: (emotion: string) =>
    `Is there enough evidence to be reasonably confident that the speaker currently expresses ${emotion} in their most recent words? ` +
    "Earlier conversation is provided for interpretation. Discount emotions that were expressed previously but are no longer evident. " +
    "Exclude emotions attributed only to other people. Judge the words alone.",
  sustained: (emotion: string) =>
    `Is there enough evidence to be reasonably confident that the speaker expresses ${emotion} as an ongoing or recurring emotional theme in this conversation? ` +
    "Consider the broader context, giving greater weight to recent statements. Discount emotions that have clearly been resolved or superseded. " +
    "Exclude emotions attributed only to other people. Judge the words alone.",
};

const questions = Object.fromEntries(
  Object.entries(prompts).flatMap(([scope, prompt]) =>
    emotions.map((emotion) => [
      `${scope}_${emotion}`,
      { type: "noul", instructions: prompt(emotion) },
    ]),
  ),
);

const Result = Schema.Struct({
  model: Schema.String,
  answers: Schema.Record(
    Schema.Literals(Object.keys(questions)),
    Schema.Struct({
      noul: Schema.Number.check(Schema.isBetween({ minimum: 0, maximum: 1 })),
    }),
  ),
});

const classify = Effect.fn("Jev.classify")(function* (
  client: HttpClient.HttpClient,
  key: string,
  text: string,
) {
  const state = text.trim().split(/\s+/).slice(-80).join(" ");
  const request = HttpClientRequest.post(
    "https://api.typesafe.ai/v1/systemone",
  ).pipe(
    HttpClientRequest.bearerToken(key),
    HttpClientRequest.bodyJsonUnsafe({ model: "jev-1.14.0", state, questions }),
  );
  const start = yield* Clock.currentTimeMillis;
  const result = yield* HttpClient.filterStatusOk(client)
    .execute(request)
    .pipe(
      Effect.flatMap(HttpClientResponse.schemaBodyJson(Result)),
      Effect.timeout("10 seconds"),
    );
  const latency_ms = (yield* Clock.currentTimeMillis) - start;
  const reading = (scope: keyof typeof prompts) => ({
    state,
    model: result.model,
    latency_ms,
    probabilities: Object.fromEntries(
      emotions.map((e) => [e, result.answers[`${scope}_${e}`].noul]),
    ),
  });
  return { short: reading("current"), long: reading("sustained") };
});

export class JevError extends Schema.TaggedError<JevError>()("JevError", {}) {}

type Reading = Effect.Success<ReturnType<typeof classify>>;

export class Jev extends Context.Service<
  Jev,
  {
    classify: (text: string) => Effect.Effect<Reading, JevError>;
  }
>()("undertone/Jev") {
  static layer(key: string) {
    return Layer.effect(
      Jev,
      Effect.gen(function* () {
        const client = yield* HttpClient.HttpClient;
        return Jev.of({
          classify: (text) =>
            classify(client, key, text).pipe(
              Effect.mapError(() => new JevError({})),
            ),
        });
      }),
    );
  }
}
