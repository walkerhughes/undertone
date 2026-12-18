import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { Mic, Square } from "lucide-react";
import { Button } from "./components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "./components/ui/tooltip";
import { Inspector, Help } from "./components/details";
import { History } from "./components/history";
import { Charts } from "./components/charts";
import { useReplay } from "./components/replay";
import { clock, type Transcript } from "./session";
import intro from "./intro.json";
import { useDictation } from "./use-dictation";
import "./style.css";

function microphoneLabel({
  available,
  phase,
  recording,
  capture,
}: ReturnType<typeof useDictation>) {
  if (!available) return "Open dictation";
  if (phase === "connecting") return "Cancel";
  if (recording) return "Stop dictation";
  return capture.words.length ? "New dictation" : "Start dictation";
}
function App() {
  const [example, setExample] = useState(false);
  const session = useDictation();
  const { phase, recording, available, capture } = session;
  const busy = recording || phase === "connecting";
  const hasRecording = capture.words.length > 0;
  const showIntro = example || (!hasRecording && !busy);
  const transcript: Transcript = showIntro ? intro : capture;
  const { points } = transcript;
  const player = useReplay(transcript);
  const { index, seek } = player;
  const duration = busy
    ? Math.max(session.elapsed, player.duration)
    : player.duration;
  const counter = clock(
    busy && player.selected === null ? duration : player.time,
  );
  const micHint = available
    ? "60s max · Audio to OpenAI · Transcript to TypeSafe"
    : "Open the local dictation app";
  const status =
    showIntro && (hasRecording || phase === "idle") ? "" : session.message;
  return (
    <TooltipProvider>
      <header>
        <div className="shell navigation">
          <h1 className="brand">
            OpenAI’s Realtime API transcribes your conversation, and Jev labels
            the emotions present over time.
          </h1>
          <Help />
          <Inspector
            reading={points[index]}
            previous={points[index - 1]}
            pause={() =>
              player.cursor === null ? seek(index) : player.scrub(player.time)
            }
          />
        </div>
      </header>
      <main className="shell">
        <div className="title-row">
          <p>Click to see it in action!</p>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                id="mic"
                variant={recording ? "destructive" : "default"}
                disabled={phase === "stopping"}
                onClick={() => {
                  if (!busy) {
                    seek(null);
                    setExample(false);
                  }
                  session.toggle();
                }}
              >
                {recording ? <Square fill="currentColor" /> : <Mic />}
                {microphoneLabel(session)}
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {recording ? "Finish this transcript" : micHint}
            </TooltipContent>
          </Tooltip>
        </div>
        <div className="workspace">
          <section className="panel transcript">
            <div className="panel-heading">
              <h2>Transcript</h2>
              {hasRecording && !busy && (
                <Button
                  variant="ghost"
                  size="xs"
                  className="mr-auto ml-2 text-muted-foreground"
                  onClick={() => {
                    seek(null);
                    setExample(!showIntro);
                  }}
                >
                  {showIntro ? "My transcript" : "Example"}
                </Button>
              )}
              {import.meta.env.DEV &&
                !showIntro &&
                !busy &&
                points.length > 0 && (
                  <a
                    className="mr-2 text-xs text-muted-foreground hover:underline"
                    download="intro.json"
                    title="Save transcript, timestamps and Jev readings"
                    href={
                      "data:application/json;charset=utf-8," +
                      encodeURIComponent(JSON.stringify(capture))
                    }
                  >
                    Export
                  </a>
                )}
              <span className="counter">{counter}</span>
            </div>
            <History
              transcript={transcript}
              player={player}
              recording={busy}
              message={status}
            />
          </section>
          <Charts
            points={points}
            elapsed={duration}
            cursor={player.cursor}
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
