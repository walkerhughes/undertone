import { Effect, Option, Queue } from "effect";
import * as Metrics from "./Metrics";
import { Jev } from "./Jev";
import { failure, type Frame, type SessionError } from "./Socket";
import { Transcription, type Connection } from "./Transcription";

type Revision = { revision: number; text: string; final: boolean };

const audio = Effect.fnUntraced(function* (
  frames: Queue.Dequeue<Frame, SessionError>,
  connection: Connection,
) {
  let frame = yield* Queue.take(frames).pipe(Effect.timeout("15 seconds"));
  let count = 0;
  // Bound both wall time and PCM duration, even for slow or accelerated clients.
  yield* Effect.gen(function* () {
    while (frame !== "stop") {
      if (typeof frame === "string" || frame.byteLength !== 2400)
        return yield* failure("Expected 50 ms of mono PCM16 audio.");
      yield* connection.append(frame);
      yield* Metrics.audioFrame;
      if (++count === 1200) break;
      frame = yield* Queue.take(frames);
    }
  }).pipe(Effect.timeoutOption("60 seconds"));
  if (count < 2)
    return yield* failure("Recording too short. Please try again.");
  yield* connection.commit;
  yield* Effect.sleep("20 seconds");
  return yield* failure("Transcription timed out. Try again.");
});

export const session = Effect.fn("dictation")(function* (
  input: Queue.Dequeue<Frame, SessionError>,
  notify: (event: object) => void,
) {
  const jev = yield* Jev;
  const transcription = yield* Transcription;
  const connection = yield* transcription.connect;

  // Keep one in-flight classification and only the most recent pending prefix.
  const pending = yield* Queue.sliding<Revision>(1);
  let revision = 0;
  const read = Effect.gen(function* () {
    while (true) {
      const event = yield* connection.next;
      if ("ready" in event) {
        yield* Metrics.ready;
        notify(event);
        continue;
      }
      const update = { revision: ++revision, text: event.text };
      if (revision === 1) yield* Metrics.firstTranscript;
      notify(update);
      yield* Queue.offer(pending, { ...update, final: event.final });
      if (event.final) return yield* Effect.never;
    }
  });
  const score = Effect.gen(function* () {
    while (true) {
      let current = yield* Queue.take(pending);
      if (!current.final) {
        yield* Effect.sleep("250 millis");
        current = Option.getOrElse(yield* Queue.poll(pending), () => current);
      }
      yield* Metrics.jevRequest;
      const result = yield* jev
        .classify(current.text)
        .pipe(
          Effect.mapError(() =>
            failure("Jev classification failed. Try again."),
          ),
        );
      const stale = current.revision !== revision;
      yield* Metrics.prediction(result.short.latency_ms, stale);
      if (stale) continue;
      notify({ revision, ...result });
      if (current.final) return;
    }
  });
  yield* Effect.raceFirst(
    audio(input, connection),
    Effect.raceFirst(read, score),
  );
  notify({ done: true });
}, Metrics.observe);
