import { ChevronDown } from "lucide-react";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "./ui/dropdown-menu";
import { Tooltip, TooltipTrigger, TooltipContent } from "./ui/tooltip";
import {
  clock,
  number,
  colors,
  emotions,
  percent,
  type Point,
  type Emotion,
} from "../session";

type Jump = {
  index: number;
  emotion: Emotion;
  delta: number;
  from: number;
  to: number;
  time: number;
};

// Keep the largest change at each reading, so simultaneous shifts share a destination.
export function biggestJumps(
  points: Point[],
  window: "short" | "long",
  focus: Emotion | null,
) {
  const best: Jump[] = [];
  const candidates = focus ? [focus] : emotions;
  for (let index = 1; index < points.length; index++) {
    let peak: Jump | undefined;
    for (const emotion of candidates) {
      const from = points[index - 1][window][emotion];
      const to = points[index][window][emotion];
      const delta = Math.round((to - from) * 1000) / 10;
      if (Math.abs(delta) > Math.abs(peak?.delta ?? 0)) {
        peak = { index, emotion, from, to, delta, time: points[index].time };
      }
    }
    if (peak) {
      best.push(peak);
      best.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
      if (best.length > 3) best.pop();
    }
  }
  return best;
}

function change(jump: Jump) {
  return (jump.delta > 0 ? "+" : "") + jump.delta + " pp";
}
function stamp(jump: Jump, live: boolean) {
  return live ? clock(jump.time) : "Line " + number(jump.index + 1);
}
type Navigation = { live: boolean; seek: (index: number) => void };
export function JumpMenu({
  jumps,
  live,
  seek,
}: { jumps: Jump[] } & Navigation) {
  if (!jumps.length) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="xs"
          className="ml-auto text-muted-foreground"
        >
          Biggest jumps <ChevronDown />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        {jumps.map((jump) => (
          <DropdownMenuItem
            key={jump.index}
            onSelect={() => seek(jump.index)}
            className="cursor-pointer"
          >
            <i style={{ background: colors[jump.emotion] }} />
            <span className="capitalize">{jump.emotion}</span>
            <span className="ml-auto font-mono text-xs">{change(jump)}</span>
            <span className="w-14 text-right font-mono text-xs text-muted-foreground">
              {stamp(jump, live)}
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function JumpMarker({
  jump,
  left,
  lines,
  live,
  seek,
}: { jump: Jump; left: number; lines: boolean } & Navigation) {
  const { emotion, index, from, to } = jump;
  const top = lines
    ? 100 * (1 - to)
    : (100 * (emotions.indexOf(emotion) + 0.5)) / emotions.length;
  const label = emotion + " " + change(jump) + " · " + stamp(jump, live);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          className="jump"
          style={{ left: left + "%", top: top + "%", color: colors[emotion] }}
          aria-label={"Jump to " + label}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => seek(index)}
        />
      </TooltipTrigger>
      <TooltipContent sideOffset={3}>
        <span className="capitalize">{emotion}</span> {percent(from)} →{" "}
        {percent(to)} ({change(jump)}) · {stamp(jump, live)}
      </TooltipContent>
    </Tooltip>
  );
}
