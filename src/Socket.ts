import { Cause, Effect, Queue, Schema } from "effect";
export class SessionError extends Schema.TaggedError<SessionError>()(
  "SessionError",
  {
    message: Schema.String,
  },
) {}
export const failure = (message: string) => new SessionError({ message });

export type Frame = string | ArrayBuffer;

export const inbox = Effect.fnUntraced(function* (socket: WebSocket) {
  const frames = yield* Queue.bounded<Frame, SessionError>(100);
  const disconnect = () =>
    Queue.failCauseUnsafe(
      frames,
      Cause.fail(failure("Connection lost. Try again.")),
    );
  socket.addEventListener("message", ({ data }) => {
    if (
      (typeof data === "string" ? data.length : data.byteLength) > 65536 ||
      !Queue.offerUnsafe(frames, data)
    )
      disconnect();
  });
  socket.addEventListener("close", disconnect);
  socket.addEventListener("error", disconnect);
  socket.binaryType = "arraybuffer";
  socket.accept();
  return frames;
});

export const send = (socket: WebSocket, event: object) =>
  socket.send(JSON.stringify(event));
