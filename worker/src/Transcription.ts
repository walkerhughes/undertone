import { Context, Effect, Layer, Queue, Schema, type Scope } from "effect";
import { failure, inbox, send, type Frame, type SessionError } from "./Socket";

export type TranscriptEvent =
  { ready: true } | { text: string; final: boolean };

export interface Connection {
  append: (frame: ArrayBuffer) => Effect.Effect<void, SessionError>;
  commit: Effect.Effect<void, SessionError>;
  next: Effect.Effect<TranscriptEvent, SessionError>;
}

const decode = Schema.decodeUnknownEffect(
  Schema.fromJsonString(
    Schema.Struct({
      type: Schema.String,
      delta: Schema.optional(Schema.String),
      transcript: Schema.optional(Schema.String),
    }),
  ),
);

export function transcriptEvents(
  frames: Queue.Dequeue<Frame, SessionError>,
): Connection["next"] {
  let text = "";
  return Effect.gen(function* () {
    while (true) {
      const event = yield* decode(yield* Queue.take(frames)).pipe(
        Effect.mapError(() => failure("Invalid transcription response.")),
      );
      switch (event.type) {
        case "session.updated":
          return { ready: true } as const;
        case "conversation.item.input_audio_transcription.delta":
          text += event.delta ?? "";
          if (text.trim()) return { text: text.trim(), final: false };
          break;
        case "conversation.item.input_audio_transcription.completed": {
          const transcript = event.transcript?.trim();
          if (!transcript)
            return yield* failure("No speech detected. Try again.");
          return { text: transcript, final: true };
        }
        default:
          if (event.type === "error" || event.type.endsWith(".failed"))
            return yield* failure("OpenAI transcription failed. Try again.");
      }
    }
  });
}

const connect = Effect.fn("Transcription.connect")(function* (key: string) {
  const upstream = yield* Effect.acquireRelease(
    Effect.tryPromise({
      try: async (signal) => {
        const response = await fetch(
          "https://api.openai.com/v1/realtime?intent=transcription",
          {
            headers: {
              Upgrade: "websocket",
              Authorization: "Bearer " + key,
            },
            signal,
          },
        );
        if (!response.webSocket) throw new Error("Upgrade failed");
        return response.webSocket;
      },
      catch: () => failure("Cannot start transcription."),
    }).pipe(
      Effect.timeout("10 seconds"),
      Effect.mapError(() => failure("Cannot start transcription.")),
    ),
    (socket) => Effect.sync(() => socket.close()),
  );
  const events = yield* inbox(upstream);
  send(upstream, {
    type: "session.update",
    session: {
      type: "transcription",
      audio: {
        input: {
          transcription: { model: "gpt-live-transcribe" },
        },
      },
    },
  });

  const write = (event: object) =>
    Effect.try({
      try: () => send(upstream, event),
      catch: () => failure("Connection lost. Try again."),
    });
  return {
    next: transcriptEvents(events),
    append: (frame: ArrayBuffer) =>
      write({
        type: "input_audio_buffer.append",
        audio: btoa(String.fromCharCode(...new Uint8Array(frame))),
      }),
    commit: write({ type: "input_audio_buffer.commit" }),
  };
});

export class Transcription extends Context.Service<
  Transcription,
  {
    connect: Effect.Effect<Connection, SessionError, Scope.Scope>;
  }
>()("undertone/Transcription") {
  static layer(key: string) {
    return Layer.succeed(Transcription, { connect: connect(key) });
  }
}
