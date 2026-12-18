"""Score typed prefixes or replay a saved run offline."""

import argparse
import json
from datetime import UTC, datetime
from pathlib import Path
from time import perf_counter

from dotenv import load_dotenv
from typesafe_sdk import Score, TypeSafeClient

from evaluation import ROOT
from evaluation.scoring import MODEL

EMOTIONS = ("joy", "frustration", "relief")
STORIES = {
    "delay": (
        "Great, another delay.",
        "Wait, that gives us time to make the connection!",
    ),
    "held": ("Great, they held the train for us!",),
    "stuck": ("Great, I guess we're stuck here.",),
}
QUESTIONS = {
    emotion: Score(
        instructions=(
            f"How strongly does the speaker express {emotion} in CURRENT? "
            "Use PREVIOUS only for context. Exclude emotions attributed to others."
        ),
        criteria=[
            f"No evidence of {emotion}",
            f"Faint or indirect hint of {emotion}",
            f"Clear expression of {emotion}",
            f"Strong, emphatic expression of {emotion}",
        ],
    )
    for emotion in EMOTIONS
}


def prefixes(isolated=False):
    stories = {"isolated": (STORIES["delay"][1],)} if isolated else STORIES
    for clip, sentences in stories.items():
        revision = 0
        previous = ""
        for sentence in sentences:
            current = ""
            for word in sentence.split():
                revision += 1
                current = f"{current} {word}".strip()
                yield {
                    "clip": clip,
                    "revision": revision,
                    "previous": previous,
                    "current": current,
                }
            previous = sentence


def now():
    return datetime.now(UTC).isoformat()


def collect(client, isolated=False):
    seen = {}
    for frame in prefixes(isolated):
        state = f"PREVIOUS: {frame['previous']}\nCURRENT: {frame['current']}"
        if state not in seen:
            sent = now()
            start = perf_counter()
            response = client.system_one(model=MODEL, state=state, questions=QUESTIONS)
            elapsed = round(1000 * (perf_counter() - start), 2)
            seen[state] = {
                "observation": len(seen) + 1,
                "sent": sent,
                "received": now(),
                "latency_ms": elapsed,
                "rubric": "v1",
                "model": response.model,
                "state": state,
                "questions": {
                    k: q.model_dump(mode="json", exclude_none=True)
                    for k, q in QUESTIONS.items()
                },
                "answers": {
                    k: response.answers[k].model_dump(mode="json") for k in EMOTIONS
                },
            }
        yield frame | seen[state]


def display(row):
    values = " ".join(f"{row['answers'][e]['score']:6.3f}" for e in EMOTIONS)
    print(
        f"{row['clip']:5} {row['revision']:2} {values} {row['latency_ms']:7.1f}  {row['current']}",
        flush=True,
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--live", action="store_true")
    mode.add_argument("--replay", type=Path)
    mode.add_argument("--preview", action="store_true")
    parser.add_argument(
        "--isolated",
        action="store_true",
        help="Run only the second sentence without context",
    )
    args = parser.parse_args()
    if args.isolated and args.replay:
        parser.error("Replay uses the context stored in the file")
    if args.preview:
        for frame in prefixes(args.isolated):
            print(json.dumps(frame))
        return
    print("clip rev    joy  frustr relief      ms  current")
    if args.replay:
        with args.replay.open() as source:
            for line in source:
                display(json.loads(line))
        return
    load_dotenv(ROOT / ".env")
    with TypeSafeClient(timeout=30) as client:
        path = Path("runs") / datetime.now(UTC).strftime("%Y%m%dT%H%M%S%fZ.jsonl")
        path.parent.mkdir(exist_ok=True)
        print(path, flush=True)
        with path.open("x") as out:
            for row in collect(client, args.isolated):
                print(json.dumps(row), file=out, flush=True)
                display(row)


if __name__ == "__main__":
    main()
