import { biggestJumps, JumpMarker, JumpMenu } from "./jumps";
import { motion, useReducedMotion } from "motion/react";
import { memo, useMemo, useState, type PointerEvent } from "react";
import { ChartSpline, Waves } from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "./ui/tabs";
import {
  colors,
  emotions,
  lane,
  percent,
  type Emotion,
  type Point,
} from "../session";

type Props = {
  points: Point[];
  elapsed: number;
  index: number;
  cursor: number | null;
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
      const probabilities = points[i][window].probabilities;
      const delta = probabilities[b] - probabilities[a];
      if (delta !== 0) return delta;
    }
    return 0;
  });
}

const chartViews = [
  { value: "lines", label: "Time series", icon: ChartSpline },
  { value: "ribbons", label: "Ribbons", icon: Waves },
];

function ChartViewToggle({ view }: { view: string }) {
  const [keyboardFocus, setKeyboardFocus] = useState(true);
  return (
    <TabsList
      aria-label="Chart view"
      className="grid grid-cols-2"
      onPointerDownCapture={() => setKeyboardFocus(false)}
      onKeyDownCapture={() => setKeyboardFocus(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setKeyboardFocus(true);
      }}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none col-start-1 row-start-1 size-full rounded-md bg-background shadow-xs transition-transform duration-300 ease-[cubic-bezier(0.33,0,0.17,1)]"
        style={{ transform: view === "ribbons" ? "translateX(100%)" : "none" }}
      />
      {chartViews.map(({ value, label, icon: Icon }) => (
        <TabsTrigger
          key={value}
          value={value}
          className={`row-start-1 border-0 bg-transparent! shadow-none! transition-colors focus-visible:ring-0 focus-visible:outline-none underline-offset-4 ${keyboardFocus ? "focus-visible:underline" : ""}`}
          style={{ gridColumn: value === "lines" ? 1 : 2 }}
        >
          <Icon />
          {label}
        </TabsTrigger>
      ))}
    </TabsList>
  );
}

export const Charts = memo(function Charts({
  points,
  elapsed,
  index,
  cursor,
  seek,
}: Props) {
  const [view, setView] = useState("lines");
  const [focus, setFocus] = useState<Emotion | null>(null);
  const lines = view === "lines";
  const reduceMotion = useReducedMotion();
  const order = useMemo(
    () =>
      lines
        ? {
            short: ranked(points, "short", index),
            long: ranked(points, "long", index),
          }
        : { short: emotions, long: emotions },
    [points, lines, index],
  );
  const jumps = useMemo(
    () => ({
      short: biggestJumps(points, "short", focus),
      long: biggestJumps(points, "long", focus),
    }),
    [points, focus],
  );
  const current = points[index];
  const max = Math.max(5, Math.ceil(elapsed));
  const positions = useMemo(
    () => points.map((p) => (100 * p.time) / max),
    [points, max],
  );
  const steps = 4;
  const head = cursor === null ? positions[index] : (100 * cursor) / max;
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
        <ChartViewToggle view={view} />
      </div>
      <TabsContent value={view} key={view} className="windows">
        {(["short", "long"] as const).map((w) => (
          <section className="window" key={w}>
            <div className="window-title">
              <h3>
                {w === "short" ? "Current" : "Sustained"}
                <span>{w === "short" ? "Latest words" : "Ongoing themes"}</span>
              </h3>
              <JumpMenu seek={seek} jumps={jumps[w]} />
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
                  (w === "short" ? "Current" : "Sustained") +
                  " probabilities by elapsed second"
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
                  const t = Math.round((max * i) / steps);
                  return (
                    <span
                      className="tick"
                      key={i}
                      style={{ left: (t / max) * 100 + "%" }}
                    >
                      {t + "s"}
                    </span>
                  );
                })}
                {head !== undefined && (
                  <div className="playhead" style={{ left: head + "%" }} />
                )}
                <div
                  className="traces"
                  style={{
                    maskImage:
                      head === undefined
                        ? undefined
                        : `linear-gradient(to right, black ${head}%, rgb(0 0 0 / 18%) ${head}%)`,
                  }}
                >
                  <Traces
                    points={points}
                    positions={positions}
                    window={w}
                    focus={focus}
                    lines={lines}
                  />
                </div>
                {current &&
                  emotions.map((e) =>
                    !focus || e === focus ? (
                      <i
                        key={e}
                        style={{
                          left: positions[index] + "%",
                          top:
                            (lines
                              ? (1 - current[w].probabilities[e]) * 100
                              : lane(e)) + "%",
                          background: colors[e],
                        }}
                      />
                    ) : null,
                  )}
                {jumps[w].map((jump) => (
                  <JumpMarker
                    key={jump.index}
                    future={jump.index > index}
                    jump={jump}

                    lines={lines}
                    left={positions[jump.index]}
                    seek={seek}
                  />
                ))}
              </div>
              <div className="readings">
                {order[w].map((e) => (
                  <motion.button
                    layout={lines && !reduceMotion ? "position" : false}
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
                    <strong>
                      {current ? percent(current[w].probabilities[e]) : "···"}
                    </strong>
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

// The playhead moves independently of the underlying chart paths.
const Traces = memo(function Traces({
  points,
  positions,
  window,
  focus,
  lines,
}: {
  points: Point[];
  positions: number[];
  window: "short" | "long";
  focus: Emotion | null;
  lines: boolean;
}) {
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {emotions.map((e) => {
        const center = lane(e);
        const color = colors[e];
        const values = points.map((p) => p[window].probabilities[e]);
        const dim = focus && focus !== e;
        return (
          <g key={e} opacity={dim ? 0.1 : 1}>
            {lines ? (
              <polyline
                points={values
                  .map((value, j) => positions[j] + "," + (1 - value) * 100)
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
                  d={`M0 ${center}H100`}
                  stroke={color}
                  opacity=".2"
                  vectorEffect="non-scaling-stroke"
                />
                {values.length > 1 && (
                  <path d={ribbon(values, positions, center)} fill={color} />
                )}
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
});
