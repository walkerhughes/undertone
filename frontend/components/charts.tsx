import { biggestJumps, JumpMarker, JumpMenu } from "./jumps";
import { motion, useReducedMotion } from "motion/react";
import { memo, useMemo, useState, type PointerEvent } from "react";
import { ChartSpline, Waves } from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "./ui/tabs";
import {
  colors,
  emotions,
  last,
  number,
  percent,
  type Emotion,
  type Point,
} from "../session";

type Props = {
  points: Point[];
  elapsed: number;
  index: number;
  live: boolean;
  seek: (i: number) => void;
};
function ribbon(values: number[], positions: number[], y: number) {
  const side = (sign: number) =>
    values.map((n, i) => [positions[i], y + sign * 7 * n]);
  const top = side(-1),
    bottom = side(1).reverse();
  function curve(coords: number[][]) {
    return coords
      .map(([x, v], i) => {
        if (!i) return x + "," + v;
        const [px, py] = coords[i - 1];
        const m = (x + px) / 2;
        return `C${m},${py} ${m},${v} ${x},${v}`;
      })
      .join(" ");
  }
  return "M" + curve(top) + " L" + curve(bottom) + "Z";
}
// Break exact ties using the last reading where the two emotions differed.
// This retains the previous order even after switching chart views.
function ranked(points: Point[], window: "short" | "long", index: number) {
  return [...emotions].sort((a, b) => {
    for (let i = index; i >= 0; i--) {
      const probabilities = points[i][window];
      const delta = probabilities[b] - probabilities[a];
      if (delta !== 0) return delta;
    }
    return 0;
  });
}

export const Charts = memo(function Charts({
  points,
  elapsed,
  index,
  live,
  seek,
}: Props) {
  const [view, setView] = useState("lines");
  const [focus, setFocus] = useState<Emotion | null>(null);
  const lines = view === "lines";
  const reduceMotion = useReducedMotion();
  const order = useMemo(
    () =>
      live && lines
        ? {
            short: ranked(points, "short", index),
            long: ranked(points, "long", index),
          }
        : { short: emotions, long: emotions },
    [points, live, lines, index],
  );
  const jumps = useMemo(
    () => ({
      short: biggestJumps(points, "short", focus),
      long: biggestJumps(points, "long", focus),
    }),
    [points, focus],
  );
  const current = points[index];
  const max = live ? Math.max(5, Math.ceil(elapsed)) : last;
  const positions = useMemo(
    () => points.map((p) => (100 * p.time) / max),
    [points, max],
  );
  const steps = live ? 4 : last;
  function scrub(event: PointerEvent<HTMLDivElement>) {
    if (!points.length) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const target = ((event.clientX - rect.left) / rect.width) * max;
    // Snap to actual Jev readings, including irregularly spaced updates.
    let lo = 0,
      hi = points.length - 1;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (target < (points[mid].time + points[mid + 1].time) / 2) hi = mid;
      else lo = mid + 1;
    }
    seek(lo);
  }
  return (
    <Tabs value={view} onValueChange={setView} className="panel charts">
      <div className="panel-heading">
        <h2>Probabilities</h2>
        <TabsList aria-label="Chart view">
          <TabsTrigger value="lines">
            <ChartSpline />
            Time series
          </TabsTrigger>
          <TabsTrigger value="ribbons">
            <Waves />
            Ribbons
          </TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value={view} key={view} className="windows">
        {(["short", "long"] as const).map((w) => (
          <section className="window" key={w}>
            <div className="window-title">
              <h3>
                {w === "short" ? "Short term" : "Long term"}
                <span>Last {w === "short" ? 20 : 80} words</span>
              </h3>
              <JumpMenu live={live} seek={seek} jumps={jumps[w]} />
            </div>
            <div className="plot">
              <div
                className={lines ? "graph series" : "graph ribbons"}
                onPointerDown={(event) => {
                  if (points.length) {
                    event.currentTarget.setPointerCapture(event.pointerId);
                    scrub(event);
                  }
                }}
                onPointerMove={(event) => {
                  if (event.currentTarget.hasPointerCapture(event.pointerId))
                    scrub(event);
                }}
                role="group"
                aria-label={
                  w +
                  " term probabilities by " +
                  (live ? "elapsed second" : "moment")
                }
              >
                {lines &&
                  [0, 25, 50, 75, 100].map((v) => (
                    <div
                      key={v}
                      className="gridline"
                      style={{ bottom: v + "%" }}
                    >
                      <span>{v}%</span>
                    </div>
                  ))}
                {Array.from({ length: steps + 1 }, (_, i) => {
                  const t = live ? Math.round((max * i) / steps) : i;
                  return (
                    <span
                      className="tick"
                      key={i}
                      style={{ left: (t / max) * 100 + "%" }}
                    >
                      {live ? t + "s" : number(i + 1)}
                    </span>
                  );
                })}
                {current && (
                  <div
                    className="playhead"
                    style={{ left: positions[index] + "%" }}
                  />
                )}
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  {emotions.map((e, i) => {
                    const lane = ((i + 0.5) * 100) / 6;
                    const color = colors[e];
                    const values = points.map((p) => p[w][e]);
                    const dim = focus && focus !== e;
                    return (
                      <g key={e} opacity={dim ? 0.1 : 1}>
                        {lines ? (
                          <polyline
                            points={points
                              .map(
                                (_, j) =>
                                  positions[j] + "," + (1 - values[j]) * 100,
                              )
                              .join(" ")}
                            stroke={color}
                            strokeWidth={focus === e ? 2.6 : 1.9}
                            fill="none"
                            strokeLinejoin="round"
                            strokeLinecap="round"
                            vectorEffect="non-scaling-stroke"
                          />
                        ) : (
                          <>
                            <path
                              d={`M0 ${lane}H100`}
                              stroke={color}
                              opacity=".2"
                              vectorEffect="non-scaling-stroke"
                            />
                            {values.length > 1 && (
                              <path
                                d={ribbon(values, positions, lane)}
                                fill={color}
                              />
                            )}
                          </>
                        )}
                      </g>
                    );
                  })}
                </svg>
                {current &&
                  emotions.map((e, i) =>
                    !focus || e === focus ? (
                      <i
                        key={e}
                        style={{
                          left: positions[index] + "%",
                          top:
                            (lines
                              ? (1 - current[w][e]) * 100
                              : ((i + 0.5) * 100) / 6) + "%",
                          background: colors[e],
                        }}
                      />
                    ) : null,
                  )}
                {jumps[w].map((jump) => (
                  <JumpMarker
                    key={jump.index}
                    jump={jump}
                    live={live}
                    lines={lines}
                    left={positions[jump.index]}
                    seek={seek}
                  />
                ))}
              </div>
              <div className="readings">
                {order[w].map((e) => (
                  <motion.button
                    layout={live && lines && !reduceMotion ? "position" : false}
                    transition={{
                      layout: { duration: 0.24, ease: [0.22, 1, 0.36, 1] },
                    }}
                    key={e}
                    aria-label={e}
                    aria-pressed={focus === e}
                    title={focus === e ? "Show all emotions" : "Highlight " + e}
                    onClick={() => setFocus(focus === e ? null : e)}
                  >
                    <i style={{ background: colors[e] }} />
                    {e}
                    <strong>{current ? percent(current[w][e]) : "···"}</strong>
                  </motion.button>
                ))}
              </div>
            </div>
          </section>
        ))}
      </TabsContent>
    </Tabs>
  );
});
