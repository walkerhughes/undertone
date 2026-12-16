import { frames, questions } from "../samples/presence.json";
export { frames, questions };
export type Reading = Pick<(typeof frames)[number], "short" | "long">;
export type Emotion = keyof typeof questions;
export type Point = Reading & { time: number };
export type Snapshot = Point & { end: number; version: number };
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
export const demo = frames.map((frame, time) => ({ ...frame, time }));
export const last = demo.length - 1;
export const lane = (emotion: Emotion) =>
  (100 * (emotions.indexOf(emotion) + 0.5)) / emotions.length;
