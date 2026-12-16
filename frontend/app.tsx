import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { AudioLines, Mic, Square } from "lucide-react";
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
import { Replay, useReplay } from "./components/replay";
import { clock, demo, number } from "./session";
import { useDictation } from "./use-dictation";
import "./style.css";

function microphoneLabel({
  local,
  phase,
  recording,
  points,
}: ReturnType<typeof useDictation>) {
  if (!local) return "Open dictation";
  if (phase === "connecting") return "Cancel";
  if (recording) return "Stop dictation";
  return points.length ? "New dictation" : "Start dictation";
}
function App() {
  const [view, setView] = useState<"demo" | "dictation">(
    location.hash === "#dictation" ? "dictation" : "demo",
  );
  const player = useReplay();
  const session = useDictation();
  const { phase, recording, local } = session;
  const live = view === "dictation";
  const micHint = local
    ? "Audio to OpenAI · Transcript to TypeSafe"
    : "Start the local server with uv run python -m src.server";
  const points = live ? session.points : demo;
  const { index, seek } = live ? session : player;
  const counter = live
    ? clock(session.selected === null ? session.elapsed : points[index].time)
    : number(index + 1) + " / " + number(points.length);
  return (
    <TooltipProvider>
      <header>
        <div className="shell navigation">
          <div className="brand">
            <AudioLines size={23} strokeWidth={2.5} />
            Undertone
          </div>
          <nav aria-label="Workspace">
            <Button
              variant="ghost"
              size="sm"
              aria-current={!live ? "page" : undefined}
              title={recording ? "Stop dictation and view demo" : undefined}
              onClick={() => {
                session.stop();
                setView("demo");
              }}
            >
              Demo
            </Button>
            <Button
              variant="ghost"
              size="sm"
              aria-current={live ? "page" : undefined}
              onClick={() => {
                player.setPlaying(false);
                setView("dictation");
              }}
            >
              Live Dictation
            </Button>
          </nav>
          <Help />
          <Inspector
            reading={points[index]}
            previous={points[index - 1]}
            pause={() => seek(index)}
          />
        </div>
      </header>
      <main className="shell">
        <div className="title-row">
          <h1>{live ? "Dictation" : "A change of plans"}</h1>
          {live && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  id="mic"
                  variant={recording ? "destructive" : "default"}
                  disabled={phase === "stopping"}
                  onClick={session.toggle}
                >
                  {recording ? <Square fill="currentColor" /> : <Mic />}
                  {microphoneLabel(session)}
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {recording ? "Finish this transcript" : micHint}
              </TooltipContent>
            </Tooltip>
          )}
        </div>
        <div className="workspace">
          <section className="panel transcript">
            <div className="panel-heading">
              <h2>Transcript</h2>
              <span className="counter">{counter}</span>
            </div>
            {live ? (
              <History
                points={session.points}
                versions={session.versions}
                message={session.message || micHint}
                selected={session.selected}
                seek={session.seek}
                recording={recording}
              />
            ) : (
              <Replay player={player} />
            )}
          </section>
          <Charts
            points={points}
            live={live}
            elapsed={session.elapsed}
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
