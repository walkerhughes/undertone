import {
  useState,
  useEffect,
  useLayoutEffect,
  useCallback,
  useRef,
} from "react";
import { Pause, Play, RotateCcw, ChevronDown } from "lucide-react";
import { Button } from "./ui/button";
import { Slider } from "./ui/slider";
import { Transcription, TranscriptionSegment } from "./transcription";
import { frames, last, number } from "../session";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "./ui/dropdown-menu";
const segments = frames.map((frame, i) => ({
  text: frame.line,
  startSecond: i,
  endSecond: i + 1,
}));

export function useReplay() {
  const [index, setIndex] = useState(4);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState("1");

  const seek = useCallback((i: number) => {
    setPlaying(false);
    setIndex(i);
  }, []);
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(
      () => {
        setIndex(index + 1);
        if (index + 1 === last) setPlaying(false);
      },
      3200 / Number(speed),
    );
    return () => clearTimeout(timer);
  }, [index, speed, playing]);
  return {
    index,
    seek,
    playing,
    setPlaying,
    speed,
    setSpeed,
    restart() {
      setIndex(0);
      setPlaying(true);
    },
  };
}

export function Replay({ player }: { player: ReturnType<typeof useReplay> }) {
  const { index, playing, seek, setPlaying, speed, setSpeed, restart } = player;
  const active = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const el = active.current;
    if (el?.parentElement) {
      const box = el.parentElement;
      function align() {
        if (!el) return;
        if (matchMedia("(max-width:820px)").matches) {
          box.scrollTop = el.offsetTop - 6;
        } else if (
          el.offsetTop < box.scrollTop ||
          el.offsetTop + el.offsetHeight > box.scrollTop + box.clientHeight
        ) {
          box.scrollTop = el.offsetTop - 12;
        }
      }
      align();
      const observer = new ResizeObserver(align);
      observer.observe(box);
      observer.observe(el);
      return () => observer.disconnect();
    }
  }, [index]);

  return (
    <>
      <Transcription
        id="lines"
        className="block"
        segments={segments}
        currentTime={index}
        onSeek={seek}
      >
        {(segment, i) => (
          <TranscriptionSegment
            key={i}
            ref={index === i ? active : null}
            index={i}
            segment={segment}
            aria-current={i === index}
            data-future={i > index}
            data-number={number(i + 1)}
          />
        )}
      </Transcription>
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
          onClick={() => {
            if (index === last) restart();
            else setPlaying(!playing);
          }}
        >
          {playing ? (
            <Pause fill="currentColor" />
          ) : (
            <Play fill="currentColor" />
          )}
        </Button>
        <Slider
          aria-label="Conversation moment"
          min={1}
          max={frames.length}
          step={1}
          value={[index + 1]}
          onValueChange={(v) => seek(v[0] - 1)}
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
    </>
  );
}
