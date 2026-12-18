"""Local text baseline and resumable Jev predictions on whole comments."""

import json
from hashlib import sha256
from time import perf_counter

from dotenv import load_dotenv
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import normalize
from typesafe_sdk import Choice, Score, TypeSafeClient

from evaluation import ROOT
from evaluation.scoring import MODEL

from .baseline import QUESTIONS
from .dataset import DATA


def centroid_model(train):
    """A normalized training centroid per target. No test text in the vocabulary."""
    vectorizer = TfidfVectorizer(ngram_range=(1, 2), min_df=2, sublinear_tf=True)
    matrix = vectorizer.fit_transform(c.text for c in train)
    centers = {}
    for emotion in QUESTIONS:
        positive = [i for i, c in enumerate(train) if emotion in c.labels]
        centers[emotion] = normalize(matrix[positive].sum(axis=0).A).ravel()

    def predict(rows):
        features = vectorizer.transform(c.text for c in rows)
        return {e: features @ center for e, center in centers.items()}

    return predict


def answer_value(question, answer):
    if isinstance(question, Choice):
        return {"label": answer.choice, "probabilities": dict(answer.probabilities)}
    return answer.score if isinstance(question, Score) else answer.noul


def jev(rows, questions=QUESTIONS):
    """One shared state per comment, cached separately for each question set."""
    load_dotenv(ROOT / ".env")
    # Keep the original Noul cache keys. Include criteria for Score and Choice.
    spec = {
        e: q.model_dump(mode="json")
        if isinstance(q, (Score, Choice))
        else q.instructions
        for e, q in questions.items()
    }
    config = json.dumps([MODEL, spec], sort_keys=True)
    directory = DATA / sha256(config.encode()).hexdigest()[:16]
    directory.mkdir(parents=True, exist_ok=True)
    (directory / "config.json").write_text(config)
    scores = {e: [] for e in questions}
    client = None
    try:
        for row in rows:
            path = directory / f"{row.id}.json"
            if path.exists():
                result = json.loads(path.read_text())
            else:
                if client is None:
                    client = TypeSafeClient(timeout=10)
                start = perf_counter()
                response = client.system_one(
                    model=MODEL, state=row.text, questions=questions
                )
                result = {
                    "model": response.model,
                    "latency_ms": round((perf_counter() - start) * 1000, 2),
                    "scores": {
                        e: answer_value(q, response.answers[e])
                        for e, q in questions.items()
                    },
                }
                temp = path.with_suffix(".tmp")
                temp.write_text(json.dumps(result, allow_nan=False))
                temp.replace(path)
            for e in questions:
                scores[e].append(result["scores"][e])
    finally:
        if client is not None:
            client.close()
    return scores
