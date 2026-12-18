import { useState, useEffect } from "react";
import { atTime, type Transcript } from "../session";
import { Pause, Play, RotateCcw, ChevronDown } from "lucide-react";
import { Button } from "./ui/button";
import { Slider } from "./ui/slider";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "./ui/dropdown-menu";

export function useReplay({ points, words }: Transcript) {
  // A selected reading shows the exact Jev prefix. A time cursor follows
  // incoming words independently of the most recent classification.
  const [selected, select] = useState<number | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState("1");
  const duration = Math.max(points.at(-1)?.time ?? 0, words.at(-1)?.time ?? 0);
  const time =
    cursor ?? (selected === null ? duration : (points[selected]?.time ?? 0));
  const index = selected ?? atTime(points, time);
  function seek(i: number | null) {
    setPlaying(false);
    setCursor(null);
    select(i);
  }
  function scrub(t: number) {
    seek(null);
    setCursor(t);
  }
  function restart() {
    scrub(0);
    setPlaying(true);
  }
  useEffect(() => {
    if (!playing) return;
    const start = performance.now();
    const timer = setInterval(() => {
      const t = time + ((performance.now() - start) * Number(speed)) / 1000;
      if (t >= duration) seek(null);
      else setCursor(t);
    }, 40);
    return () => clearInterval(timer);
    // Anchor to the starting playhead, including after a speed change.
  }, [playing, speed, duration]);
  return {
    playing,
    speed,
    setSpeed,
    index,
    last: points.length - 1,
    time,
    duration,
    selected,
    cursor,
    seek,
    scrub,
    restart,
    toggle() {
      if (playing) setPlaying(false);
      else if (time >= duration) restart();
      else {
        scrub(time);
        setPlaying(true);
      }
    },
  };
}

export function Replay({ player }: { player: ReturnType<typeof useReplay> }) {
  const { playing, speed, setSpeed, restart, time, duration } = player;
  return (
    <div className="transport">
      <Button
        size="icon-sm"
        variant="ghost"
        id="restart"
        aria-label="Play from beginning"
        onClick={restart}
      >
        <RotateCcw />
      </Button>
      <Button
        id="play"
        aria-label={playing ? "Pause" : "Play"}
        className="rounded-full"
        size="icon"
        onClick={player.toggle}
      >
        {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
      </Button>
      <Slider
        aria-label="Conversation moment"
        min={0}
        max={duration}
        step={0.01}
        value={[time]}
        onValueChange={([t]) => player.scrub(t)}
        onKeyDown={(event) => {
          if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
            event.preventDefault();
            const next = player.index + (event.key === "ArrowRight" ? 1 : -1);
            if (next >= 0 && next <= player.last) player.seek(next);
          } else if (event.key === "End") {
            event.preventDefault();
            player.seek(null);
          }
        }}
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" variant="ghost" aria-label="Playback speed">
            {speed}×<ChevronDown />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuRadioGroup value={speed} onValueChange={setSpeed}>
            {["0.5", "1", "1.5", "2"].map((s) => (
              <DropdownMenuRadioItem key={s} value={s}>
                {s}×
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
