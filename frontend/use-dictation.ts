import { useEffect, useReducer, useRef, useState } from "react";
import { dictate, hosted, type CapturePhase, type Update } from "./mic";
import type { Snapshot } from "./session";

type Transcript = { revision: number; versions: string[]; points: Snapshot[] };
const empty: Transcript = { revision: 0, versions: [""], points: [] };

function transcript(
  state: Transcript,
  event: { update: Update; time: number } | "reset",
): Transcript {
  if (event === "reset") return empty;
  const { update, time } = event;
  const { revision, versions, points } = state;
  const text = versions.at(-1)!;
  if ("text" in update) {
    if (update.revision <= revision) return state;
    // Deltas extend a shared string. Only corrections need a new version,
    // so earlier offsets still resolve to the words Jev actually received.
    const history = update.text.startsWith(text)
      ? versions.slice(0, -1)
      : versions;
    return {
      ...state,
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
  const [{ versions, points }, dispatch] = useReducer(transcript, empty);
  const [elapsed, setElapsed] = useState(0);
  const [selected, seek] = useState<number | null>(null);
  const stop = useRef<(() => void) | undefined>(undefined);
  const started = useRef(0);
  const available = hosted || location.hostname === "127.0.0.1";
  const recording = phase === "listening" || phase === "stopping";
  const index = selected ?? points.length - 1;

  useEffect(() => {
    if (phase !== "listening") return;
    const timer = setInterval(
      () => setElapsed((performance.now() - started.current) / 1000),
      1000,
    );
    return () => clearInterval(timer);
  }, [phase]);

  function toggle() {
    if (!available) return location.assign("http://127.0.0.1:5173/#dictation");
    if (stop.current) return stop.current();
    dispatch("reset");
    setElapsed(0);
    seek(null);
    stop.current = dictate(
      (next, message) => {
        if (next === "listening") started.current = performance.now();
        if (next === "finished") stop.current = undefined;
        setStatus({ phase: next, message });
      },
      (update) => {
        const time = (performance.now() - started.current) / 1000;
        if (!("text" in update)) setElapsed(time);
        dispatch({ update, time });
      },
    );
  }
  return {
    phase,
    message,
    versions,
    points,
    elapsed,
    selected,
    index,
    seek,
    recording,
    available,
    toggle,
    stop: () => stop.current?.(),
  };
}
