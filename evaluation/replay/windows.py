"""Compare emotion expressed across the last 20 and 80 words."""

import argparse
import json
from pathlib import Path
from time import perf_counter

from dotenv import load_dotenv
from typesafe_sdk import Score, TypeSafeClient

from evaluation import ROOT
from evaluation.scoring import MODEL

from ..baseline import excerpts
from .probe import EMOTIONS, QUESTIONS

DEMO = (
    "They cancelled my train again. I'm furious. I've spent all morning on hold and nobody will even explain what happened.",
    "Anyway, changing topics, I went to the park this afternoon.",
    "The path runs along the river past the boat ramp.",
    "I took the footbridge across to the other bank and followed the trail around the bend toward the tennis courts.",
    "My sister called from the hospital. Dad's surgery went well. What a relief. I can finally breathe again.",
    "He's awake and telling jokes already. I'm so happy to hear his voice again. We both laughed until we cried.",
    "We've made plans for Sunday lunch.",
)
RUBRIC = {
    e: Score(
        instructions=(
            f"How strongly does the speaker express {e} across this entire excerpt? "
            "Consider both intensity and how much of the excerpt expresses it. "
            "Exclude emotions attributed to others."
        ),
        criteria=QUESTIONS[e].criteria,
    )
    for e in EMOTIONS
}


def measure(client, history):
    results = {}
    for state in excerpts(history):
        if state not in results:
            start = perf_counter()
            response = client.system_one(model=MODEL, state=state, questions=RUBRIC)
            results[state] = {
                "model": response.model,
                "state": state,
                "latency_ms": round((perf_counter() - start) * 1000, 2),
                "answers": {
                    e: response.answers[e].model_dump(mode="json") for e in EMOTIONS
                },
            }
        yield results[state]


def display(row):
    print("\n" + row["line"])
    print("    Words     Joy   Frustration   Relief")
    for label in ("short", "long"):
        result = row[label]
        joy, frustration, relief = [result["answers"][e]["score"] for e in EMOTIONS]
        print(
            f"{label:5} {len(result['state'].split()):3}   {joy:5.2f}         {frustration:5.2f}    {relief:5.2f}"
        )


def typed():
    print("Each line sends up to 80 recent words to TypeSafe. Blank line to quit.")
    while True:
        try:
            line = input("> ").strip()
        except EOFError:
            return
        if not line:
            return
        yield line


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--demo", action="store_true", help="Score scripted lines live")
    mode.add_argument("--type", action="store_true", help="Score your own lines live")
    mode.add_argument("--replay", type=Path, help="Read saved demo offline")
    parser.add_argument("--save", type=Path, help="Save a scripted demo to a new file")
    args = parser.parse_args()
    if args.save and not args.demo:
        parser.error("Only scripted demos can be saved")
    if args.replay:
        for row in json.loads(args.replay.read_text())["frames"]:
            display(row)
        return
    if args.save and args.save.exists():
        parser.error("Choose a new file for the recording")
    load_dotenv(ROOT / ".env")
    history = []
    frames = []
    with TypeSafeClient(timeout=30) as client:
        for line in DEMO if args.demo else typed():
            history = (history + line.split())[-80:]
            short, long = measure(client, history)
            row = {"line": line, "short": short, "long": long}
            display(row)
            if args.save:
                frames.append(row)
    if args.save:
        with args.save.open("x") as out:
            json.dump(
                {
                    "questions": {
                        e: q.model_dump(mode="json", exclude_none=True)
                        for e, q in RUBRIC.items()
                    },
                    "frames": frames,
                },
                out,
                indent=2,
            )
            out.write("\n")


if __name__ == "__main__":
    main()
