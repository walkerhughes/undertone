"""Test a companion Noul on the same comments as the ranking comparison."""

from typesafe_sdk import Noul

from .baseline import QUESTIONS
from .models import jev
from .ranking import ORDER, sample

WITH_GATE = {
    **QUESTIONS,
    "any_emotion": Noul(
        instructions=(
            "Does the speaker express any of these emotions in this excerpt, "
            "explicitly or implicitly: joy, annoyance, relief, sadness, fear, or surprise?"
        )
    ),
}


def outcomes(rows, scores, cutoff, gate=None):
    """Track IDs so gains cannot hide lost hits or newly triggered false alerts."""
    hits, false = set(), set()
    for i, row in enumerate(rows):
        if gate is not None and gate[i] <= 0.7:
            continue
        top = max(ORDER, key=lambda e: scores[e][i])
        if scores[top][i] < cutoff:
            continue
        if top in row.labels:
            hits.add(row.id)
        elif row.labels.isdisjoint(ORDER):
            false.add(row.id)
    return hits, false


def main():
    rows = sample()
    baseline = jev(rows)
    combined = jev(rows, WITH_GATE)
    gate = combined["any_emotion"]
    changed = sum(
        any(baseline[e][i] != combined[e][i] for e in ORDER) for i in range(len(rows))
    )
    print(f"Changed emotion scores on {changed}/{len(rows)} comments")
    simple, extras = outcomes(rows, baseline, 0.8)
    gated, _ = outcomes(rows, combined, 0.5, gate)
    print(
        f"Exploratory 80%: {len(simple)} hits, {len(extras)} false, same hits as gated 50%: {simple == gated}"
    )
    for cutoff in (0, 0.5, 0.9):
        old_hits, old_false = outcomes(rows, baseline, cutoff)
        print(
            f"Cutoff {cutoff:.0%}: original {len(old_hits)} hits, {len(old_false)} false"
        )
        for name, scores, mask in (
            ("seven questions without filtering", combined, None),
            ("seven questions with filtering", combined, gate),
            ("original scores with filtering", baseline, gate),
        ):
            hits, false = outcomes(rows, scores, cutoff, mask)
            print(
                f"  {name}: {len(hits)} hits (-{len(old_hits - hits)} +{len(hits - old_hits)}), "
                f"{len(false)} false (-{len(old_false - false)} +{len(false - old_false)})"
            )


if __name__ == "__main__":
    main()
