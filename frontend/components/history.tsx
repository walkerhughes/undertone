import { diffWordsWithSpace } from "diff";
import { useLayoutEffect, useRef } from "react";
import { ChevronLeft, ChevronRight, SkipForward } from "lucide-react";
import { Button } from "./ui/button";
import { Slider } from "./ui/slider";
import { type Snapshot } from "../session";

type Props = {
  points: Snapshot[];
  versions: string[];
  selected: number | null;
  seek: (i: number | null) => void;
  recording: boolean;
  message: string;
};
function changes(before: string, after: string, mode: "live" | "rewind") {
  if (before === after) return after;
  const added = (words: string, key: number) =>
    mode === "live" ? (
      <span key={key} data-pending>
        {words}
      </span>
    ) : (
      <mark key={key}>{words}</mark>
    );
  if (after.startsWith(before))
    return (
      <>
        {before}
        {added(after.slice(before.length), 0)}
      </>
    );
  return diffWordsWithSpace(before, after).map((part, i) =>
    part.removed ? null : part.added ? added(part.value, i) : part.value,
  );
}

export function History({
  points,
  versions,
  selected,
  seek,
  recording,
  message,
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const caret = useRef<HTMLSpanElement>(null);
  const latest = points.length - 1;
  const index = selected ?? latest;
  const following = selected === null;
  const current = points[index];
  const previous = points[index - 1];
  const text = versions.at(-1)!;
  const source = current ? versions[current.version] : text;
  const prefix = current ? source.slice(0, current.end) : "";
  // Keep the actual prefix Jev received. Use the final continuation when
  // it shares this prefix, otherwise use the matching provisional version.
  const continuation = text.startsWith(prefix) ? text : source;
  const before = previous
    ? versions[previous.version].slice(0, previous.end)
    : "";
  useLayoutEffect(() => {
    if (!box.current) return;
    if (following) box.current.scrollTop = box.current.scrollHeight;
    else if (caret.current)
      box.current.scrollTop =
        caret.current.offsetTop - box.current.clientHeight * 0.55;
  }, [following, index, following ? text : null]);
  return (
    <>
      <div id="speech" ref={box}>
        {following ? (
          text ? (
            changes(prefix, text, "live")
          ) : (
            <span className="text-muted-foreground">
              {recording ? "Start speaking…" : "No speech yet"}
            </span>
          )
        ) : (
          <>
            <span data-past>{changes(before, prefix, "rewind")}</span>
            <span ref={caret} className="boundary" />
            <span data-future>{continuation.slice(current.end)}</span>
          </>
        )}
      </div>
      {(latest > 0 || !following) && (
        <div className="transport history">
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Previous reading"
            disabled={index === 0}
            onClick={() => seek(index - 1)}
          >
            <ChevronLeft />
          </Button>
          <Slider
            aria-label="Jev reading"
            min={1}
            disabled={latest === 0}
            max={Math.max(2, points.length)}
            step={1}
            value={[index + 1]}
            onValueChange={(v) => seek(v[0] - 1)}
          />
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Next reading"
            disabled={index === latest}
            onClick={() => seek(index + 1)}
          >
            <ChevronRight />
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={following}
            onClick={() => seek(null)}
          >
            <SkipForward />
            {recording ? "Live" : "Latest"}
          </Button>
        </div>
      )}
      <div className="status" id="status" role="status">
        {recording && <i />}
        {message}
        {!following && (
          <span>
            Reading {index + 1} of {points.length}
          </span>
        )}
      </div>
    </>
  );
}
