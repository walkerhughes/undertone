import {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useCallback,
  StrictMode,
} from "react";
import { createRoot } from "react-dom/client";
import {
  AudioLines,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Square,
  ChevronDown,
  ArrowLeft,
} from "lucide-react";
import { Button } from "./components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "./components/ui/dropdown-menu";
import { Slider } from "./components/ui/slider";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "./components/ui/tooltip";
import {
  Transcription,
  TranscriptionSegment,
} from "./components/transcription";
import { Inspector, Help } from "./components/details";
import { Charts } from "./components/charts";
import { demo, frames, last, local, number, useDictation } from "./session";
import "./style.css";

const segments = frames.map((frame, i) => ({
  text: frame.line,
  startSecond: i,
  endSecond: i + 1,
}));
function App() {
  const [index, setIndex] = useState(4);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState("1");
  const { phase, text, message, start, points, reading, elapsed } =
    useDictation();
  const live = phase !== "demo";
  const recording = phase === "listening" || phase === "stopping";
  const speech = useRef<HTMLDivElement>(null);
  const seek = useCallback((i: number) => {
    setPlaying(false);
    setIndex(i);
  }, []);
  useEffect(() => {
    if (!playing) return;
    if (index === last) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(
      () => setIndex((i) => Math.min(last, i + 1)),
      3200 / Number(speed),
    );
    return () => clearTimeout(timer);
  }, [index, speed, playing]);
  useLayoutEffect(() => {
    if (live) {
      if (speech.current)
        speech.current.scrollTop = speech.current.scrollHeight;
      return;
    }
    const el = document.querySelector<HTMLElement>(
      '[data-active="true"][data-index]',
    );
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
  }, [index, live, text]);
  const action =
    phase === "connecting"
      ? "Cancel"
      : recording
        ? "Stop dictation"
        : local
          ? "Start dictation"
          : "Open dictation";
  return (
    <TooltipProvider>
      <header>
        <div className="shell navigation">
          <div className="brand">
            <AudioLines size={23} strokeWidth={2.5} />
            Undertone
          </div>
          <Help />
          <Inspector
            reading={live ? reading : frames[index]}
            pause={() => setPlaying(false)}
          />
        </div>
      </header>
      <main className="shell">
        <div className="title-row">
          <div className="title">
            <h1>{live ? "Dictation" : "A change of plans"}</h1>
            {!live ? (
              <span className="demo">Demo</span>
            ) : phase === "finished" ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => location.reload()}
              >
                <ArrowLeft />
                Demo
              </Button>
            ) : null}
          </div>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                id="mic"
                variant={recording ? "destructive" : "default"}
                disabled={phase === "stopping"}
                onClick={() => {
                  setPlaying(false);
                  start();
                }}
              >
                {recording ? <Square fill="currentColor" /> : <Mic />}
                {action}
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {recording
                ? "Finish this transcript"
                : local
                  ? "Audio to OpenAI · Transcript to TypeSafe"
                  : "Start the local server with uv run python live.py"}
            </TooltipContent>
          </Tooltip>
        </div>
        <div className="workspace">
          <section className="panel transcript">
            <div className="panel-heading">
              <h2>Transcript</h2>
              <span className="counter">
                {live
                  ? number(Math.floor(elapsed / 60)) +
                    ":" +
                    number(Math.floor(elapsed) % 60)
                  : number(index + 1) + " / " + number(frames.length)}
              </span>
            </div>
            {live ? (
              <>
                <div id="speech" ref={speech}>
                  {text || (
                    <span className="text-muted-foreground">
                      {recording ? "Start speaking…" : "No speech yet"}
                    </span>
                  )}
                </div>
                <div className="status" id="status" role="status">
                  {recording && <i />}
                  {message}
                </div>
              </>
            ) : (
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
                      index={i}
                      segment={segment}
                      aria-current={i === index}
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
                    onClick={() => {
                      setIndex(0);
                      setPlaying(true);
                    }}
                  >
                    <RotateCcw />
                  </Button>
                  <Button
                    id="play"
                    aria-label={playing ? "Pause" : "Play"}
                    className="rounded-full"
                    size="icon"
                    onClick={() => {
                      if (index === last) setIndex(0);
                      setPlaying(!playing);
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
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label="Playback speed"
                      >
                        {speed}×<ChevronDown />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuRadioGroup
                        value={speed}
                        onValueChange={setSpeed}
                      >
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
            )}
          </section>
          <Charts
            points={live ? points : demo}
            live={live}
            elapsed={elapsed}
            index={index}
            seek={seek}
          />
        </div>
      </main>
    </TooltipProvider>
  );
}
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
