import { diffWordsWithSpace } from "diff";
import { useLayoutEffect, useRef } from "react";
import { ChevronLeft, ChevronRight, SkipForward } from "lucide-react";
import { Button } from "./ui/button";
import { Slider } from "./ui/slider";
import { atTime, type Transcript } from "../session";
import { Replay, type useReplay } from "./replay";

type Props = {
  transcript: Transcript;
  player: ReturnType<typeof useReplay>;
  recording: boolean;
  message: string;
};
export function changes(
  before: string,
  after: string,
  mode: "live" | "rewind",
) {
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
  transcript: { points, versions, words },
  player,
  recording,
  message,
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const caret = useRef<HTMLSpanElement>(null);
  const latest = points.length - 1;
  const { selected, seek, index, cursor } = player;
  const cue = cursor === null ? undefined : words[atTime(words, cursor)];
  const following = selected === null;
  const current = points[index];
  const previous = points[index - 1];
  const text = versions.at(-1)!;
  const source = current ? versions[current.version] : text;
  const spoken = cue ? versions[cue.version].slice(0, cue.end) : "";
  const wordStart = spoken.search(/\S+$/);
  const rest = text.startsWith(spoken) ? text : versions[cue?.version ?? 0];
  const prefix = current ? source.slice(0, current.end) : "";
  // Keep the actual prefix Jev received. Use the final continuation when
  // it shares this prefix, otherwise use the matching provisional version.
  const continuation = text.startsWith(prefix) ? text : source;
  const before = previous
    ? versions[previous.version].slice(0, previous.end)
    : "";
  useLayoutEffect(() => {
    if (!box.current) return;
    if (cursor !== null && !cue) box.current.scrollTop = 0;
    else if (following && cursor === null)
      box.current.scrollTop = recording ? box.current.scrollHeight : 0;
    else if (caret.current)
      box.current.scrollTop =
        caret.current.offsetTop - box.current.clientHeight * 0.55;
  }, [following, index, cue, recording, following ? text : null]);
  return (
    <>
      <div id="speech" ref={box}>
        {cursor !== null ? (
          <>
            {spoken.slice(0, wordStart)}
            <mark ref={caret}>{spoken.slice(wordStart)}</mark>
            <span data-future>{rest.slice(spoken.length)}</span>
          </>
        ) : following ? (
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
      {!recording && player.duration > 0 ? (
        <Replay player={player} />
      ) : (
        (latest > 0 || !following) && (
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
        )
      )}
      {message && (
        <div className="status" id="status" role="status">
          {recording && <i />}
          {message}
          {!following && (
            <span>
              Reading {index + 1} of {points.length}
            </span>
          )}
        </div>
      )}
    </>
  );
}
