import { Clock, Context, Effect, Exit, Logger, Metric } from "effect";

const frames = Metric.counter("audio_frames");
const requests = Metric.counter("jev_requests");
const discarded = Metric.counter("stale_predictions");

// Only this module can construct events. Never serialize the fiber, ambient
// annotations, arbitrary log messages or causes into Workers Logs.
class UsageEvent {
  constructor(readonly fields: {
    event: string;
    [key: string]: number | boolean | string;
  }) {}
}

const workersLogs = Logger.layer([
  Logger.make(({ message }) => {
    if (Array.isArray(message) && message[0] instanceof UsageEvent)
      console.log(message[0].fields);
  }),
]);

const log = (fields: UsageEvent["fields"]) =>
  Effect.logInfo(new UsageEvent(fields));

export const rateLimited = log({ event: "dictation_limited" }).pipe(
  Effect.provide(workersLogs),
);

export const audioFrame = Metric.update(frames, 1);
export const jevRequest = Metric.update(requests, 1);

export const prediction = Effect.fnUntraced(function* (
  latency: number,
  stale: boolean,
) {
  if (stale) yield* Metric.update(discarded, 1);
  yield* log({ event: "jev_response", jev_ms: latency, stale });
});

class StartedAt extends Context.Service<StartedAt, number>()("undertone/StartedAt") {}

const elapsed = Effect.gen(function* () {
  return (yield* Clock.currentTimeMillis) - (yield* StartedAt);
});

export const ready = elapsed.pipe(
  Effect.flatMap((ready_ms) => log({ event: "dictation_ready", ready_ms })),
);

export const firstTranscript = elapsed.pipe(
  Effect.flatMap((first_transcript_ms) =>
    log({ event: "first_transcript", first_transcript_ms }),
  ),
);

export const observe = Effect.fnUntraced(function* <A, E, R>(
  session: Effect.Effect<A, E, R>,
) {
  const start = yield* Clock.currentTimeMillis;
  yield* log({ event: "dictation_started" });
  return yield* session.pipe(
    Effect.onExit((exit) =>
      Effect.gen(function* () {
        yield* log({
          event: "dictation_finished",
          outcome: Exit.isSuccess(exit) ? "completed" : "interrupted",
          duration_ms: yield* elapsed,
          audio_seconds: (yield* Metric.value(frames)).count / 20,
          jev_requests: (yield* Metric.value(requests)).count,
          stale_predictions: (yield* Metric.value(discarded)).count,
        });
      }),
    ),
    Effect.provideService(StartedAt, start),
    // Never share counters between concurrent sessions in a Worker isolate.
    Effect.provideService(Metric.MetricRegistry, new Map()),
  );
}, Effect.provide(workersLogs));
