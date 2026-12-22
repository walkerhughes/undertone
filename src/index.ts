import { rateLimited } from "./Metrics";
import { reserve } from "./Limits";
import { DurableObject } from "cloudflare:workers";
import { Cause, Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/http";
import { session } from "./Session";
import { Jev } from "./Jev";
import { Transcription } from "./Transcription";
import { inbox, send, SessionError } from "./Socket";

interface Env {
  APP_ORIGIN: string;
  LIMITS: DurableObjectNamespace<Limits>;
  OPENAI_API_KEY: string;
  TYPESAFE_API_KEY: string;
  SESSIONS: DurableObjectNamespace<Dictation>;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/live") return new Response(null, { status: 404 });
    if (request.headers.get("Origin") !== env.APP_ORIGIN)
      return new Response(null, { status: 403 });
    if (
      request.method !== "GET" ||
      request.headers.get("Upgrade")?.toLowerCase() !== "websocket"
    )
      return new Response("A WebSocket connection is required.", { status: 426 });
    const ip = request.headers.get("CF-Connecting-IP");
    if (!ip) return new Response(null, { status: 403 });
    const limits = env.LIMITS.getByName("live");
    const error = await limits.admit(env.LIMITS.idFromName(ip).toString());
    if (error) {
      await Effect.runPromise(rateLimited);
      // Browsers hide HTTP error bodies on a rejected WebSocket handshake.
      const [client, server] = Object.values(new WebSocketPair());
      server.accept();
      send(server, { error });
      server.close(1008, "Session limit reached");
      return new Response(null, { status: 101, webSocket: client });
    }
    return env.SESSIONS.get(env.SESSIONS.newUniqueId()).fetch(request);
  },
} satisfies ExportedHandler<Env>;

// A single object serializes reservations before any paid connection opens.
export class Limits extends DurableObject {
  async admit(visitor: string): Promise<string | null> {
    const storage = this.ctx.storage;
    const history =
      await storage.get<Array<{ visitor: string; time: number }>>("starts");
    const result = reserve(history ?? [], visitor, Date.now());
    if (typeof result === "string") return result;
    await storage.put("starts", result);
    return null;
  }
}

export class Dictation extends DurableObject<Env> {
  fetch() {
    const [client, browser] = Object.values(new WebSocketPair());
    const live = Layer.mergeAll(
      Jev.layer(this.env.TYPESAFE_API_KEY).pipe(
        Layer.provide(FetchHttpClient.layer),
      ),
      Transcription.layer(this.env.OPENAI_API_KEY),
    );
    const run = inbox(browser).pipe(
      Effect.flatMap((input) =>
        session(input, (event) => send(browser, event)),
      ),
      Effect.scoped,
      Effect.provide(live),
      Effect.timeout("110 seconds"),
      Effect.catchCause((cause) =>
        Effect.sync(() => {
          const error = Cause.squash(cause);
          if (browser.readyState === WebSocket.OPEN)
            browser.send(
              JSON.stringify({
                error:
                  error instanceof SessionError
                    ? error.message
                    : "Dictation interrupted. Try again.",
              }),
            );
        }),
      ),
      Effect.ensuring(Effect.sync(() => browser.close())),
    );
    this.ctx.waitUntil(Effect.runPromise(run));
    return new Response(null, { status: 101, webSocket: client });
  }
}
