"""Compare the live prompt and a stricter alternative on unseen development rows."""

import random

from typesafe_sdk import Noul

from evaluation.scoring import EMOTIONS

from .baseline import QUESTIONS
from .dataset import load
from .metrics import measure
from .models import jev

DEFINITIONS = {
    "joy": "happiness or delight. Praise, gratitude, approval and amusement alone are insufficient",
    "annoyance": "irritation or impatience with a nuisance. Disagreement, criticism, anger or disgust alone are insufficient",
    "relief": "a release of tension after a worry or burden eases. Gratitude or good news alone is insufficient",
    "sadness": "sorrow or unhappiness. Disappointment, sympathy or a sad topic alone is insufficient",
    "fear": "feeling afraid or threatened. A warning or discussion of risk alone is insufficient",
    "surprise": "astonishment at something unexpected. Questions, curiosity, realization or emphasis alone are insufficient",
}
STRICT = {
    emotion: Noul(
        instructions=(
            f"Does the speaker clearly express {emotion} in their own words? "
            f"Look for {definition}. "
            "Answer no if the evidence is ambiguous or the emotion belongs only to someone else."
        )
    )
    for emotion, definition in DEFINITIONS.items()
}


def compare(rows, scores, cutoff):
    truth = [e in row.labels for row in rows for e in EMOTIONS]
    values = [scores[e][i] for i in range(len(rows)) for e in EMOTIONS]
    return measure(truth, values, cutoff, probabilities=True)


def main():
    # The first 100 were used to develop the prompt. Keep the next 300 fixed.
    rows = random.Random(42).sample(load("dev"), 400)[100:]
    print(f"{len(rows)} GoEmotions dev comments, six decisions each")
    print("Prompt    Cutoff  Hits  Extra  Missed  Precision  Recall    F1")
    for name, questions in (("live", QUESTIONS), ("strict", STRICT)):
        scores = jev(rows, questions)
        for cutoff in (0.5, 0.9):
            m = compare(rows, scores, cutoff)
            print(
                f"{name:8} {cutoff:7.0%} {m['tp']:5} {m['fp']:6} {m['fn']:7}"
                f" {m['precision']:10.1%} {m['recall']:7.1%} {m['f1']:5.2f}"
            )


if __name__ == "__main__":
    main()
