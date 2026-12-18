import { expect, test } from "bun:test";
import { Deferred, Effect, Fiber, Layer, Queue } from "effect";
import { Jev, JevError } from "./Jev";
import { session } from "./Session";
import type { Frame, SessionError } from "./Socket";
import { Transcription, type TranscriptEvent } from "./Transcription";

function reading(state: string) {
  const result = {
    state,
    model: "test",
    latency_ms: 1,
    probabilities: { joy: 0.8 },
  };
  return { short: result, long: result };
}

test("coalesces revisions and ignores a late prediction after correction", async () => {
  const calls: string[] = [];
  const updates: object[] = [];
  await Effect.runPromise(
    Effect.gen(function* () {
      const input = yield* Queue.bounded<Frame, SessionError>(10);
      const events = yield* Queue.bounded<TranscriptEvent>(10);
      const started = yield* Deferred.make<void>();
      const corrected = yield* Deferred.make<void>();
      const live = Layer.mergeAll(
        Layer.succeed(Transcription, {
          connect: Effect.succeed({
            append: () => Effect.void,
            commit: Effect.void,
            next: Queue.take(events),
          }),
        }),
        Layer.succeed(Jev, {
          classify: Effect.fnUntraced(function* (text: string) {
            calls.push(text);
            yield* Deferred.succeed(started, undefined);
            yield* Deferred.await(corrected);
            return reading(text);
          }),
        }),
      );
      const fiber = yield* session(input, (event) => {
        updates.push(event);
        if ("text" in event && event.text === "corrected")
          Deferred.doneUnsafe(corrected, Effect.void);
      }).pipe(Effect.provide(live), Effect.scoped, Effect.forkChild);
      yield* Queue.offer(events, { ready: true });
      yield* Queue.offer(events, { text: "first", final: false });
      yield* Queue.offer(events, { text: "first draft", final: false });
      yield* Deferred.await(started);
      yield* Queue.offer(events, { text: "corrected", final: true });
      yield* Fiber.join(fiber);
    }).pipe(Effect.timeout("3 seconds")),
  );
  expect(calls).toEqual(["first draft", "corrected"]);
  expect(updates).toEqual([
    { ready: true },
    { revision: 1, text: "first" },
    { revision: 2, text: "first draft" },
    { revision: 3, text: "corrected" },
    { revision: 3, ...reading("corrected") },
    { done: true },
  ]);
});

test("one minute commits once and delivers the last reading without a stop frame", async () => {
  let frames = 0;
  let commits = 0;
  const updates: object[] = [];
  await Effect.runPromise(
    Effect.gen(function* () {
      const input = yield* Queue.bounded<Frame, SessionError>(1201);
      const final = yield* Deferred.make<void>();
      const live = Layer.mergeAll(
        Layer.succeed(Transcription, {
          connect: Effect.succeed({
            append: () =>
              Effect.sync(() => {
                frames++;
              }),
            commit: Effect.sync(() => {
              commits++;
              Deferred.doneUnsafe(final, Effect.void);
            }),
            next: Deferred.await(final).pipe(
              Effect.as({ text: "complete", final: true }),
            ),
          }),
        }),
        Layer.succeed(Jev, {
          classify: (text) => Effect.succeed(reading(text)),
        }),
      );
      const chunk = new ArrayBuffer(2400);
      for (let i = 0; i < 1201; i++) yield* Queue.offer(input, chunk);
      yield* session(input, (event) => updates.push(event)).pipe(
        Effect.provide(live),
      );
    }).pipe(Effect.scoped, Effect.timeout("3 seconds")),
  );
  expect(frames).toBe(1200);
  expect(commits).toBe(1);
  expect(updates.at(-1)).toEqual({ done: true });
});

test("a short recording closes the scoped connection without committing", async () => {
  let closed = false;
  let bytes = 0;
  const live = Layer.mergeAll(
    Layer.succeed(Transcription, {
      connect: Effect.acquireRelease(
        Effect.succeed({
          append: (frame: ArrayBuffer) =>
            Effect.sync(() => {
              bytes += frame.byteLength;
            }),
          commit: Effect.die("Unexpected commit"),
          next: Effect.never,
        }),
        () =>
          Effect.sync(() => {
            closed = true;
          }),
      ),
    }),
    Layer.succeed(Jev, {
      classify: () => Effect.die("Unexpected classification"),
    }),
  );
  const error = await Effect.runPromise(
    Effect.gen(function* () {
      const input = yield* Queue.bounded<Frame, SessionError>(2);
      yield* Queue.offer(input, new ArrayBuffer(2400));
      yield* Queue.offer(input, "stop");
      return yield* Effect.flip(session(input, () => {}));
    }).pipe(Effect.provide(live), Effect.scoped, Effect.timeout("1 second")),
  );
  expect(error.message).toBe("Recording too short. Please try again.");
  expect(bytes).toBe(2400);
  expect(closed).toBe(true);
});

test("a failed final prediction cannot signal completion", async () => {
  const updates: object[] = [];
  const live = Layer.mergeAll(
    Layer.succeed(Transcription, {
      connect: Effect.succeed({
        append: () => Effect.void,
        commit: Effect.void,
        next: Effect.succeed({ text: "What a relief.", final: true }),
      }),
    }),
    Layer.succeed(Jev, { classify: () => Effect.fail(new JevError({})) }),
  );
  const error = await Effect.runPromise(
    Effect.gen(function* () {
      const input = yield* Queue.bounded<Frame, SessionError>(1);
      return yield* Effect.flip(session(input, (event) => updates.push(event)));
    }).pipe(Effect.provide(live), Effect.scoped, Effect.timeout("1 second")),
  );
  expect(error.message).toContain("Jev classification failed");
  expect(updates).toEqual([{ revision: 1, text: "What a relief." }]);
});
