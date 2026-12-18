import { frames, questions } from "../samples/presence.json";
export { questions };
type Score = Omit<(typeof frames)[number]["short"], "latency_ms"> & {
  latency_ms: number | null;
};
export type Reading = Record<"short" | "long", Score>;
export type Emotion = keyof Score["probabilities"];
export type Point = Reading & { time: number };
export type Cue = { time: number; end: number; version: number };
export type Snapshot = Reading & Cue;
export type Transcript = {
  versions: string[];
  points: Snapshot[];
  words: Cue[];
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
  "annoyance",
  "joy",
  "relief",
  "sadness",
  "fear",
  "surprise",
];
export const colors: Record<Emotion, string> = {
  annoyance: "#e5484d",
  joy: "#e79a09",
  relief: "#009f76",
  sadness: "#1677f2",
  fear: "#8656db",
  surprise: "#d64294",
};
export const percent = (v: number) => Math.round(v * 100) + "%";
export const number = (n: number) => String(n).padStart(2, "0");
export const lane = (emotion: Emotion) =>
  (100 * (emotions.indexOf(emotion) + 0.5)) / emotions.length;

export function atTime(cues: Cue[], time: number) {
  let i = cues.length - 1;
  while (i >= 0 && cues[i].time > time) i--;
  return i;
}
