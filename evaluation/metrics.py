"""One binary decision per emotion."""

import numpy as np
from sklearn.metrics import (
    average_precision_score,
    confusion_matrix,
    precision_recall_curve,
    roc_auc_score,
)

from evaluation.scoring import EMOTIONS


def threshold(y, scores):
    """Choose the highest threshold tied for best development F1."""
    if len(set(y)) < 2:
        return None
    p, r, cuts = precision_recall_curve(y, scores)
    f1 = 2 * p[:-1] * r[:-1] / np.maximum(p[:-1] + r[:-1], 1e-15)
    return float(cuts[np.flatnonzero(f1 == f1.max())[-1]])


def measure(y, scores, cut, probabilities=False):
    y = np.asarray(y, dtype=int)
    scores = np.asarray(scores, dtype=float)
    if y.shape != scores.shape or not np.isfinite(scores).all():
        raise ValueError("Invalid prediction vector")
    result = {
        "positive": int(y.sum()),
        "total": len(y),
        "threshold": cut,
        "ap": None,
        "roc_auc": None,
    }
    if len(set(y)) == 2:
        result.update(
            ap=float(average_precision_score(y, scores)),
            roc_auc=float(roc_auc_score(y, scores)),
        )
    if probabilities and len(y):
        if ((scores < 0) | (scores > 1)).any():
            raise ValueError("Expected probabilities")
        result["brier"] = float(np.mean((scores - y) ** 2))
    if cut is not None:
        tn, fp, fn, tp = (
            confusion_matrix(y, scores >= cut, labels=[0, 1]).ravel().tolist()
        )
        result.update(
            tn=tn,
            fp=fp,
            fn=fn,
            tp=tp,
            precision=tp / (tp + fp) if tp + fp else None,
            recall=tp / (tp + fn) if tp + fn else None,
            f1=2 * tp / (2 * tp + fp + fn) if 2 * tp + fp + fn else None,
        )
    return result


def report(dev, dev_scores, rows, scores, probabilities=False):
    results = {}
    for emotion in EMOTIONS:
        cut = threshold([emotion in c.labels for c in dev], dev_scores[emotion])
        results[emotion] = measure(
            [emotion in c.labels for c in rows], scores[emotion], cut, probabilities
        )
    return results
