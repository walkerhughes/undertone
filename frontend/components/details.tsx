import { CircleHelp, ScanSearch } from "lucide-react";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogHeader,
  DialogDescription,
} from "./ui/dialog";
import { Button } from "./ui/button";
import { questions, emotions, colors, percent, type Reading } from "../session";

export function Help() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" aria-label="How it works">
          <CircleHelp />
          <span className="hidden sm:inline">How it works</span>
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>How it works</DialogTitle>
          <DialogDescription>
            Jev estimates which emotions the words express. Several can appear
            at once.
          </DialogDescription>
        </DialogHeader>
        <ul className="list-disc space-y-2 pl-5 text-sm leading-6">
          <li>
            <strong>Current</strong> follows the latest words.{" "}
            <strong>Sustained</strong> tracks recurring emotions.
          </li>
          <li>Drag a chart or click a diamond to see what changed.</li>
          <li>
            Select an emotion to isolate it. Wider ribbons mean higher
            probability.
          </li>
          <li>
            OpenAI transcribes your audio. TypeSafe receives up to 80 recent
            words.
          </li>
        </ul>
      </DialogContent>
    </Dialog>
  );
}

const deltaFormat = new Intl.NumberFormat("en", {
  maximumFractionDigits: 1,
  signDisplay: "exceptZero",
});
export function Inspector({
  reading,
  previous,
  pause,
}: {
  reading?: Reading;
  previous?: Reading;
  pause: () => void;
}) {
  return (
    <Dialog
      onOpenChange={(open) => {
        if (open) pause();
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" id="inspect" disabled={!reading}>
          <ScanSearch />
          Inspect
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[88dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Reading details</DialogTitle>
          <DialogDescription>
            {reading?.short.model} · Probability of expression
            {previous &&
              ". Change is measured in percentage points since the previous reading."}
          </DialogDescription>
        </DialogHeader>
        {reading && (
          <section className="space-y-2">
            <h3>
              Shared excerpt{" "}
              <span>
                {reading.short.state.split(/\s+/).length} words
                {reading.short.latency_ms != null &&
                  ` · ${reading.short.latency_ms} ms`}
              </span>
            </h3>
            <p className="text-sm leading-6 wrap-anywhere">
              {reading.short.state}
            </p>
            {previous && (
              <details className="text-sm">
                <summary className="cursor-pointer text-muted-foreground">
                  Previous excerpt
                </summary>
                <p className="mt-2 rounded-md bg-muted p-3 leading-6 wrap-anywhere">
                  {previous.short.state}
                </p>
              </details>
            )}
          </section>
        )}
        {reading &&
          (["short", "long"] as const).map((w) => {
            const r = reading[w];
            return (
              <section key={w} className="space-y-2">
                <h3>{w === "short" ? "Current" : "Sustained"}</h3>
                <table className="w-full text-sm">
                  <thead>
                    <tr>
                      <th>Emotion</th>
                      <th>Yes</th>
                      <th>No</th>
                      {previous && <th>Change</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {emotions.map((e) => (
                      <tr key={e}>
                        <td>
                          <i style={{ background: colors[e] }} />
                          {e}
                        </td>
                        <td>{percent(r.probabilities[e])}</td>
                        <td>{percent(1 - r.probabilities[e])}</td>
                        {previous && (
                          <td>
                            {deltaFormat.format(
                              100 *
                                (r.probabilities[e] -
                                  previous[w].probabilities[e]),
                            )}{" "}
                            pp
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            );
          })}
        <details className="text-sm">
          <summary className="cursor-pointer font-medium">
            Exact Jev questions
          </summary>
          {(["current", "sustained"] as const).map((scope) => (
            <section key={scope}>
              <h3 className="mt-3 capitalize">{scope}</h3>
              {emotions.map((e) => (
                <p className="mt-3" key={e}>
                  {questions[`${scope}_${e}`]}
                </p>
              ))}
            </section>
          ))}
        </details>
      </DialogContent>
    </Dialog>
  );
}
