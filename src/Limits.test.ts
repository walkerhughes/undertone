import { expect, test } from "bun:test";
import { reserve } from "./Limits";

test("one network can start three sessions per rolling hour", () => {
  const starts = [0, 1, 2].map((time) => ({ visitor: "a", time }));
  expect(reserve(starts, "a", 3599999)).toContain("1 min");
  expect(reserve(starts, "b", 3)).toHaveLength(4);
  expect(reserve(starts, "a", 3600000)).toHaveLength(4);
});

test("global cap survives changing networks and expires after 24 hours", () => {
  const starts = Array.from({ length: 60 }, (_, time) => ({
    visitor: String(time),
    time,
  }));
  expect(reserve(starts, "other", 86399999)).toContain("Daily");
  const next = reserve(starts, "other", 86400000);
  expect(next).toHaveLength(60);
  expect(next[59]).toEqual({ visitor: "other", time: 86400000 });
});
