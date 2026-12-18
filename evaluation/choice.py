"""Compare independent Nouls and a gated single Choice on the GEPA holdout."""

import json

from typesafe_sdk import Choice, Noul

from .calibration import EVIDENCE, evaluate
from .models import jev
from .optimize import splits
from .ranking import ORDER

QUESTIONS = {
    "emotion": Choice(
        instructions=(
            "Which of these emotions does the speaker most clearly express in this excerpt? "
            "Exclude emotions attributed only to other people. Judge the words alone."
        ),
        criteria={
            "joy": "Happiness or delight",
            "annoyance": "Irritation or impatience",
            "relief": "Release of tension as a worry or burden eases",
            "sadness": "Sorrow or unhappiness",
            "fear": "Feeling afraid or threatened",
            "surprise": "Astonishment at something unexpected",
        },
    ),
    "any": Noul(
        instructions=(
            "Is there enough evidence in this excerpt to be reasonably confident that the speaker "
            "expresses at least one of joy, annoyance, relief, sadness, fear, or surprise? "
            "Exclude emotions attributed only to other people. Judge the words alone."
        )
    ),
}


def compare(rows, answers):
    choices = answers["emotion"]
    gate = answers["any"]
    # Approximate the probability of each emotion being the primary one.
    scores = {
        e: [p * c["probabilities"][e] for p, c in zip(gate, choices, strict=True)]
        for e in ORDER
    }
    results = {"product": evaluate(rows, scores)}
    for cutoff in (0.5, 0.7):
        decisions = {
            e: [
                int(p >= cutoff and c["label"] == e)
                for p, c in zip(gate, choices, strict=True)
            ]
            for e in ORDER
        }
        metrics = evaluate(rows, decisions)
        results[f"gate_{cutoff}"] = {
            k: metrics[k]
            for k in ("tp", "fp", "precision", "recall", "f1", "false_activations")
        }
    return results


if __name__ == "__main__":
    rows = splits()[2]
    results = compare(rows, jev(rows, QUESTIONS))
    results["independent"] = evaluate(rows, jev(rows, EVIDENCE))
    print(json.dumps(results, indent=2))
