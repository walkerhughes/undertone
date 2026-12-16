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
  const [text, setText] = useState("");
  const [reading, setReading] = useState<Reading>();
  const [points, setPoints] = useState<Point[]>([]);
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
    setText("");
    setPoints([]);
    setReading(undefined);
    setElapsed(0);
    setMessage("Allow microphone access to begin.");
    let revision = 0;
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
          setText(data.text);
        } else if (data.revision === revision) {
          const time = (performance.now() - startTime.current) / 1000;
          setElapsed(time);
          setReading(data);
          setPoints((prev) => [
            ...prev,
            {
              time,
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
  return { phase, message, text, reading, points, elapsed, start };
}
