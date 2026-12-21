import {
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  ScanSearch,
} from "lucide-react";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogHeader,
  DialogDescription,
} from "./ui/dialog";
import { Button } from "./ui/button";
import { emotions, colors, percent, clock, type Point } from "../session";

import { changes } from "./history";

export function Help() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" aria-label="How it works">
          <CircleHelp />
          <span className="hidden sm:inline">How it works</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>How it works</DialogTitle>
        </DialogHeader>
        <DialogDescription asChild>
          <ul className="list-disc space-y-2 pl-5 text-sm leading-6 text-foreground">
            <li>
              As you speak, OpenAI’s Realtime API transcribes your words and
              TypeSafe’s Jev identifies the emotions present.
            </li>
            <li>
              <strong>Current</strong> tracks what’s being expressed in the
              moment. <strong>Sustained</strong> tracks which emotions persist
              over time.
            </li>
            <li>
              Replay a transcript or drag across either chart to see how
              individual words change the predictions.
            </li>
            <li>
              Check out the <strong>Biggest jumps</strong> to find the moments
              when predictions changed most.
            </li>
          </ul>
        </DialogDescription>
        <section className="space-y-2 border-t pt-4">
          <h3>How did Jev perform?</h3>
          <p className="text-sm leading-6">
            I benchmarked Jev’s <strong>Current</strong> scores against human
            labels on 300 comments from Google’s{" "}
            <a
              href="https://github.com/google-research/google-research/tree/master/goemotions"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-4"
            >
              GoEmotions dataset
            </a>
            . Across six emotions, the pooled ROC AUC was <strong>0.889</strong>.
            Jev generally ranked human-labeled emotions higher, though
            probability calibration remains an open question.
          </p>
        </section>
      </DialogContent>
    </Dialog>
  );
}

const deltaFormat = new Intl.NumberFormat("en", {
  maximumFractionDigits: 1,
  signDisplay: "exceptZero",
});
export function Inspector({
  points,
  index,
  seek,
}: {
  points: Point[];
  index: number;
  seek: (index: number) => void;
}) {
  const reading = points[index];
  const previous = points[index - 1];
  const state = reading?.short.state;
  return (
    <Dialog
      onOpenChange={(open) => {
        if (open) seek(index);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" id="inspect" disabled={!reading}>
          <ScanSearch />
          Inspect
        </Button>
      </DialogTrigger>
      {reading && (
        <DialogContent className="top-[clamp(1rem,calc(50dvh-22rem),16dvh)] max-h-[min(90dvh,44rem)] translate-y-0 overflow-y-auto p-4 sm:max-w-xl sm:p-6">
          <DialogHeader className="text-left">
            <DialogTitle>Emotion probabilities</DialogTitle>
            <DialogDescription className="sr-only">
              Compare Current and Sustained probabilities at the selected
              reading.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Inspect previous reading"
              disabled={!previous}
              onClick={() => seek(index - 1)}
            >
              <ChevronLeft />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Inspect next reading"
              disabled={index === points.length - 1}
              onClick={() => seek(index + 1)}
            >
              <ChevronRight />
            </Button>
            <span className="ml-2 text-sm tabular-nums">
              Reading {index + 1} of {points.length}
            </span>
            <span className="counter ml-auto">{clock(reading.time)}</span>
          </div>
          <section className="space-y-2">
            <h3 className="justify-between">
              Text Jev analyzed
              <span>{state.split(/\s+/).length} / 80 words</span>
            </h3>
            <p className="rounded-md bg-muted px-3 py-2.5 text-sm leading-6 wrap-anywhere [&_mark]:rounded-sm [&_mark]:bg-amber-200">
              {previous
                ? changes(previous.short.state, state, "rewind")
                : state}
            </p>
            {previous && (
              <p className="text-xs leading-5 text-muted-foreground">
                {previous.short.state === state
                  ? "The text is unchanged."
                  : "Highlights show new or revised text."}{" "}
                Changes are in percentage points (pp) since{" "}
                {clock(previous.time)}.
              </p>
            )}
          </section>
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th>Emotion</th>
                {["Current", "Sustained"].map((label) => (
                  <th key={label}>
                    {label}
                    {previous && (
                      <span className="hidden sm:inline-block sm:w-20">
                        Change
                      </span>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {emotions.map((e) => (
                <tr key={e}>
                  <td>
                    <i style={{ background: colors[e] }} />
                    {e}
                  </td>
                  {(["short", "long"] as const).map((scope) => {
                    const probability = reading[scope].probabilities[e];
                    const delta = previous
                      ? probability - previous[scope].probabilities[e]
                      : 0;
                    return (
                      <td key={scope}>
                        <span className="font-medium">
                          {percent(probability)}
                        </span>
                        {previous && (
                          <span className="block text-xs text-muted-foreground sm:inline-block sm:w-20">
                            {deltaFormat.format(100 * delta)} pp
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>{reading.short.model}</span>
            {reading.short.latency_ms != null && (
              <span>Jev latency {reading.short.latency_ms} ms</span>
            )}
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}
