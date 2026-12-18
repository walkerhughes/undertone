"""Compare the live prompt with a GoEmotions-inspired evidence standard."""

import argparse
import json
import random

from typesafe_sdk import Noul

from evaluation.scoring import EMOTIONS

from .baseline import QUESTIONS
from .dataset import load
from .models import jev
from .prompts import compare
from .ranking import sample, summarize

EVIDENCE = {
    e: Noul(
        instructions=(
            f"Is there enough evidence in this excerpt to be reasonably confident "
            f"that the speaker expresses {e}? "
            "Exclude emotions attributed only to other people. Judge the words alone."
        )
    )
    for e in EMOTIONS
}


def fresh_sample(dev):
    """Exclude the original 100 exploratory and 300 comparison examples."""
    previous = random.Random(42).sample(dev, 400)
    seen = {" ".join(row.text.casefold().split()) for row in previous}
    candidates = []
    for row in dev:
        key = " ".join(row.text.casefold().split())
        if key not in seen:
            seen.add(key)
            candidates.append(row)
    return random.Random(43).sample(candidates, 300)


def bins(pairs, count=10):
    """Return count, mean prediction and observed frequency for nonempty bins."""
    groups = [[] for _ in range(count)]
    for probability, label in pairs:
        groups[min(int(probability * count), count - 1)].append((probability, label))
    return [
        (
            len(group),
            sum(p for p, _ in group) / len(group),
            sum(y for _, y in group) / len(group),
        )
        for group in groups
        if group
    ]


def evaluate(rows, scores):
    metrics = compare(rows, scores, 0.5)
    ranking = summarize(rows, scores)
    pairs = [
        (scores[e][i], e in row.labels) for i, row in enumerate(rows) for e in EMOTIONS
    ]
    curve = bins(pairs)
    metrics.update(
        false_activations=sum(x >= 0.5 for x in ranking["negative"]),
        negative_comments=len(ranking["negative"]),
        mean=sum(p for p, _ in pairs) / len(pairs),
        ece=sum(n * abs(p - y) for n, p, y in curve) / len(pairs),
        top_one=ranking["top_one"],
        top_two=ranking["top_two"],
        labeled_comments=ranking["positives"],
        curve=curve,
    )
    return metrics


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--fresh",
        action="store_true",
        help="Repeat on a fixed second development sample.",
    )
    rows = fresh_sample(load("dev")) if parser.parse_args().fresh else sample()
    print(
        json.dumps(
            {
                name: evaluate(rows, jev(rows, questions))
                for name, questions in (("original", QUESTIONS), ("evidence", EVIDENCE))
            },
            indent=2,
        )
    )
