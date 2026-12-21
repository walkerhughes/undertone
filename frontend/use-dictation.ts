import { useEffect, useReducer, useRef, useState } from "react";
import { dictate, hosted, type CapturePhase, type Update } from "./mic";
import type { Transcript } from "./session";

type Capture = Transcript & { revision: number };
const empty: Capture = { revision: 0, versions: [""], points: [], words: [] };

function transcript(
  state: Capture,
  event: { update: Update; time: number } | "reset",
): Capture {
  if (event === "reset") return empty;
  const { update, time } = event;
  const { revision, versions, points } = state;
  const text = versions.at(-1)!;
  if ("text" in update) {
    if (update.revision <= revision) return state;
    // Deltas extend a shared string. Only corrections need a new version,
    // so earlier offsets still resolve to the words Jev actually received.
    const extendsText = update.text.startsWith(text);
    const history = extendsText ? versions.slice(0, -1) : versions;
    // Preserve arrival times. Space bundled words within the last second
    // of the update so a pause stays a pause.
    // A correction replaces a provisional version in one update.
    // Replaying its entire prefix would wind the playhead back.
    const start = extendsText
      ? text.length
      : update.text.trimEnd().lastIndexOf(" ") + 1;
    const matches = [...update.text.slice(start).matchAll(/\S+/g)];
    const previous = state.words.at(-1)?.time ?? 0;
    const span = Math.min(time - previous, 1);
    const words = matches.map((match, i) => ({
      version: history.length,
      end: start + match.index! + match[0].length,
      time: time - (span * (matches.length - 1 - i)) / matches.length,
    }));
    return {
      ...state,
      words: [...state.words, ...words],
      revision: update.revision,
      versions: [...history, update.text],
    };
  }
  if (update.revision !== revision) return state;
  const point = {
    ...update,
    time,
    version: versions.length - 1,
    end: text.length,
  };
  return { ...state, points: [...points, point] };
}

export function useDictation() {
  const [{ phase, message }, setStatus] = useState<{
    phase: CapturePhase | "idle";
    message: string;
  }>({ phase: "idle", message: "" });
  const [capture, dispatch] = useReducer(transcript, empty);
  const [awaitingText, setAwaitingText] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  const stop = useRef<(() => void) | undefined>(undefined);
  const started = useRef(0);
  const available = hosted || location.hostname === "127.0.0.1";
  const recording = phase === "listening" || phase === "stopping";

  useEffect(() => {
    if (phase !== "listening") return;
    const timer = setInterval(
      () => setElapsed((performance.now() - started.current) / 1000),
      1000,
    );
    return () => clearInterval(timer);
  }, [phase]);

  function toggle() {
    if (!available) return location.assign("http://127.0.0.1:5173/");
    if (stop.current) return stop.current();
    started.current = performance.now();
    let fresh = true;
    stop.current = dictate(
      (next, message) => {
        if (next === "listening") {
          started.current = performance.now();
          // Keep the last transcript recoverable if admission fails.
          setAwaitingText(true);
          setElapsed(0);
        }
        if (next === "finished") {
          setAwaitingText(false);
          stop.current = undefined;
        }
        setStatus({ phase: next, message });
      },
      (update) => {
        const time = (performance.now() - started.current) / 1000;
        if (fresh) {
          dispatch("reset");
          setAwaitingText(false);
          fresh = false;
        }
        setElapsed(time);
        dispatch({ update, time });
      },
    );
  }
  return {
    phase,
    message,
    capture: awaitingText ? empty : capture,
    elapsed,
    recording,
    available,
    toggle,
  };
}
