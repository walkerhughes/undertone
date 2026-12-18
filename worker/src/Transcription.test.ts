import { expect, test } from "bun:test";
import { Effect, Queue } from "effect";
import type { SessionError } from "./Socket";
import { transcriptEvents } from "./Transcription";

const prefix = "conversation.item.input_audio_transcription.";

test("ignores unrelated events, preserves spaces and replaces provisional text", async () => {
  const result = await Effect.runPromise(
    Effect.gen(function* () {
      const frames = yield* Queue.bounded<string, SessionError>(6);
      const next = transcriptEvents(frames);
      for (const event of [
        { type: "session.created" },
        { type: "session.updated" },
        { type: prefix + "delta", delta: "Great " },
        { type: prefix + "delta", delta: "news" },
        { type: prefix + "completed", transcript: "Great news!" },
      ])
        yield* Queue.offer(frames, JSON.stringify(event));
      return yield* Effect.all([next, next, next, next]);
    }).pipe(Effect.timeout("1 second")),
  );
  expect(result).toEqual([
    { ready: true },
    { text: "Great", final: false },
    { text: "Great news", final: false },
    { text: "Great news!", final: true },
  ]);
});

for (const [input, message] of [
  ["bad JSON", "Invalid transcription response."],
  [
    JSON.stringify({ type: prefix + "completed", transcript: " " }),
    "No speech detected. Try again.",
  ],
  [
    JSON.stringify({ type: prefix + "failed" }),
    "OpenAI transcription failed. Try again.",
  ],
]) {
  test(message, async () => {
    const error = await Effect.runPromise(
      Effect.gen(function* () {
        const frames = yield* Queue.bounded<string, SessionError>(1);
        yield* Queue.offer(frames, input);
        return yield* Effect.flip(transcriptEvents(frames));
      }).pipe(Effect.timeout("1 second")),
    );
    expect(error.message).toBe(message);
  });
}
