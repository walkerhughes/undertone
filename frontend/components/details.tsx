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
            Both charts use the same excerpt of up to 80 words. Current tracks
            what the latest words express. Sustained tracks emotions that
            continue or recur, giving recent words more weight.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-sm leading-6">
          <p>
            Choose a line or drag across the demo charts. Select an emotion
            beside either chart to highlight it in both. Select it again to show
            all six.
          </p>
          <p>
            Diamonds mark the three largest rises or drops in each chart. Choose
            one or use Biggest jumps to see the words at that reading. Select an
            emotion to find its own biggest changes. Changes are in percentage
            points (pp).
          </p>
          <p>
            Jev estimates whether each emotion appears in the words. Several can
            be present at once. Wider ribbons mean higher probability. The
            results describe language, not vocal tone or anyone’s inner state.
          </p>
          <p>
            Demo numbers mark lines. In live sessions, time starts when the mic
            opens and each reading lands when the result arrives. Lines connect
            observations across pauses. Drag either chart to a reading. Yellow
            marks changes since the preceding reading. Gray text came later. Use
            the arrows to step through readings and Live or Latest to return.
          </p>
          <p>
            Audio goes to OpenAI for transcription. TypeSafe receives up to 80
            recent words. Live sessions stay in memory on this device until you
            start a new dictation or reload. Switching to Demo stops recording
            and keeps your transcript in Live Dictation.
          </p>
        </div>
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
