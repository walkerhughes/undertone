"""Run from the repository root with python -m evaluation.benchmark."""

import argparse
import json
import random

from .dataset import DATA, load
from .metrics import report
from .models import centroid_model, jev


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--jev",
        action="store_true",
        help="Send comments to TypeSafe (paid). Defaults to the local TF-IDF baseline.",
    )
    parser.add_argument(
        "--test",
        action="store_true",
        help="Fit thresholds on dev and evaluate the full official test split.",
    )
    parser.add_argument(
        "--limit", type=int, help="Fixed random dev sample for pipeline checks only."
    )
    args = parser.parse_args()
    dev = load("dev")
    if args.limit is not None:
        if args.test or not 1 <= args.limit <= len(dev):
            parser.error("--limit requires a dev run and a valid sample size")
        dev = random.Random(42).sample(dev, args.limit)
    rows = load("test") if args.test else dev
    predict = jev if args.jev else centroid_model(load("train"))
    dev_scores = predict(dev)
    scores = predict(rows) if args.test else dev_scores
    results = report(dev, dev_scores, rows, scores, probabilities=args.jev)
    model = "jev" if args.jev else "tfidf"
    split = "test" if args.test else "dev"
    run = DATA / f"{model}-{split}-{len(rows)}"
    run.mkdir(exist_ok=True)
    (run / "metrics.json").write_text(
        json.dumps(results, indent=2, allow_nan=False) + "\n"
    )
    with (run / "scores.jsonl").open("w") as out:
        for i, row in enumerate(rows):
            print(
                json.dumps(
                    {
                        "id": row.id,
                        "labels": sorted(row.labels),
                        "scores": {e: float(v[i]) for e, v in scores.items()},
                    }
                ),
                file=out,
            )
    print(f"{model} · {split} · {len(rows)} comments · thresholds fitted on dev")
    print(f"{'Label':24} {'Pos':>5}      AP     AUC       P       R      F1")
    for name, row in results.items():
        values = [row.get(k) for k in ("ap", "roc_auc", "precision", "recall", "f1")]
        print(
            f"{name:24} {row['positive']:5}"
            + "".join(f"{v:8.3f}" if v is not None else "       -" for v in values)
        )
    print("Details:", run)


if __name__ == "__main__":
    main()
