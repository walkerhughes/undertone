import unittest

from evaluation.scoring import EMOTIONS

from .baseline import QUESTIONS
from .dataset import Comment
from .prompts import STRICT, compare


class PromptTests(unittest.TestCase):
    def test_same_six_emotions(self):
        self.assertEqual(STRICT.keys(), QUESTIONS.keys())

    def test_counts_include_multiple_emotions_and_neutral(self):
        rows = [
            Comment("a", "example", frozenset({"joy", "relief"})),
            Comment("b", "plain", frozenset({"neutral"})),
        ]
        scores = {e: [0.1, 0.1] for e in EMOTIONS}
        scores["joy"] = [0.5, 0.9]
        result = compare(rows, scores, 0.5)
        self.assertEqual([result[k] for k in ("tp", "fp", "fn", "tn")], [1, 1, 1, 9])
