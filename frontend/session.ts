import { useRef, useState, useEffect } from "react";
import { frames, questions } from "../samples/presence.json";
import { dictate } from "./mic";
export { frames, questions };
export type Reading = Pick<(typeof frames)[number], "short" | "long">;
export type Emotion = keyof typeof questions;
export type Point = {
  time: number;
  short: Reading["short"]["probabilities"];
  long: Reading["long"]["probabilities"];
};
export type Snapshot = Point & {
  reading: Reading;
  end: number;
  version: number;
};
export const clock = (time: number) => {
  const tenths = Math.floor(time * 10);
  return (
    number(Math.floor(tenths / 600)) +
    ":" +
    number(Math.floor(tenths / 10) % 60) +
    "." +
    (tenths % 10)
  );
};
export const emotions: Emotion[] = [
  "frustration",
  "joy",
  "relief",
  "sadness",
  "fear",
  "surprise",
];
export const colors: Record<Emotion, string> = {
  frustration: "#e5484d",
  joy: "#e79a09",
  relief: "#009f76",
  sadness: "#1677f2",
  fear: "#8656db",
  surprise: "#d64294",
};
export const percent = (v: number) => Math.round(v * 100) + "%";
export const number = (n: number) => String(n).padStart(2, "0");
export const demo = frames.map(({ short, long }, i) => ({
  short: short.probabilities,
  long: long.probabilities,
  time: i,
}));
export const last = frames.length - 1;
export const local = location.host === "127.0.0.1:8765";
export function useDictation() {
  const [phase, setPhase] = useState<
    "demo" | "connecting" | "listening" | "stopping" | "finished"
  >("demo");
  const [message, setMessage] = useState("");
  // Each run of appended deltas shares one string. A correction starts
  // another version so earlier offsets still resolve to the original words.
  const [versions, setVersions] = useState<string[]>([""]);
  const [points, setPoints] = useState<Snapshot[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const stop = useRef<(() => void) | undefined>(undefined);
  const startTime = useRef(0);
  useEffect(() => {
    if (phase !== "listening") return;
    const timer = setInterval(
      () => setElapsed((performance.now() - startTime.current) / 1000),
      1000,
    );
    return () => clearInterval(timer);
  }, [phase]);
  function start() {
    if (!local) {
      location.assign("http://127.0.0.1:8765/");
      return;
    }
    if (stop.current) {
      stop.current();
      return;
    }
    setPhase("connecting");
    setVersions([""]);
    setPoints([]);

    setElapsed(0);
    setMessage("Allow microphone access to begin.");
    let revision = 0,
      version = 0,
      transcript = "";
    stop.current = dictate(
      (data) => {
        if ("listening" in data) {
          startTime.current = performance.now();
          setPhase("listening");
          setMessage("Listening…");
        } else if ("stopping" in data) {
          setPhase("stopping");
          setMessage("Finishing transcript…");
        } else if ("text" in data) {
          revision = data.revision;
          if (!data.text.startsWith(transcript)) version++;
          transcript = data.text;
          const currentVersion = version;
          setVersions((prev) => [...prev.slice(0, currentVersion), data.text]);
        } else if (data.revision === revision) {
          const time = (performance.now() - startTime.current) / 1000;
          setElapsed(time);
          const end = transcript.length,
            currentVersion = version;
          setPoints((prev) => [
            ...prev,
            {
              time,
              end,
              version: currentVersion,
              reading: data,
              short: data.short.probabilities,
              long: data.long.probabilities,
            },
          ]);
        }
      },
      (message) => {
        stop.current = undefined;
        setPhase("finished");
        setMessage(message);
      },
    );
  }
  return { phase, message, versions, points, elapsed, start };
}
