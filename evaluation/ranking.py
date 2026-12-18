"""Compare Jev Score and Noul on the same GoEmotions development comments."""

import random

from typesafe_sdk import Score

from evaluation.scoring import EMOTIONS

from .baseline import QUESTIONS
from .dataset import load
from .models import jev

INTENSITY = {
    e: Score(
        instructions=(
            f"How strongly does the speaker express {e} anywhere in this excerpt, "
            "explicitly or implicitly? Exclude emotions attributed only to other people. "
            "Judge the words alone."
        ),
        criteria=[
            f"No evidence of {e}",
            f"Faint or indirect hint of {e}",
            f"Clear expression of {e}",
            f"Strong, emphatic expression of {e}",
        ],
    )
    for e in EMOTIONS
}


def sample():
    return random.Random(42).sample(load("dev"), 400)[100:]


# Independent comments have no preceding frame. Match the UI's initial tie order.
ORDER = ("annoyance", "joy", "relief", "sadness", "fear", "surprise")


def summarize(rows, scores):
    correct, negative = [], []
    positives = top_two = ties = pairs = 0
    wins = 0.0
    for i, row in enumerate(rows):
        values = {e: scores[e][i] for e in ORDER}
        ranked = sorted(ORDER, key=values.get, reverse=True)
        highest = values[ranked[0]]
        labels = row.labels.intersection(ORDER)
        if not labels:
            negative.append(highest)
            continue
        positives += 1
        ties += highest == values[ranked[1]]
        if ranked[0] in labels:
            correct.append(highest)
        top_two += bool(labels.intersection(ranked[:2]))
        for label in labels:
            for other in set(ORDER) - labels:
                pairs += 1
                diff = values[label] - values[other]
                wins += 0.5 if diff == 0 else float(diff > 0)
    return {
        "positives": positives,
        "top_one": len(correct),
        "top_two": top_two,
        "ties": ties,
        "wins": wins,
        "pairs": pairs,
        "correct": sorted(correct, reverse=True),
        "negative": negative,
    }


def activations(result, cutoff):
    """Count correctly surfaced top labels and spurious alerts on negative comments."""
    return tuple(sum(x >= cutoff for x in result[k]) for k in ("correct", "negative"))


def main():
    rows = sample()
    target = None
    for name, questions, cuts in (
        ("Noul", QUESTIONS, (0.5, 0.9)),
        ("Score", INTENSITY, (1, 2)),
    ):
        result = summarize(rows, jev(rows, questions))
        print(
            name, {k: v for k, v in result.items() if k not in ("correct", "negative")}
        )
        print("Cutoff | Correct top label | False activations")
        # Match the number of correct top alerts at the stricter Noul cutoff.
        if name == "Noul":
            target, _ = activations(result, cuts[-1])
        elif target and target <= len(result["correct"]):
            cuts = (*cuts, result["correct"][target - 1])
        for cut in cuts:
            hits, extras = activations(result, cut)
            print(
                f"{cut:g} | {hits}/{result['positives']} | {extras}/{len(result['negative'])}"
            )


if __name__ == "__main__":
    main()
