import unittest

from evaluation.scoring import EMOTIONS

from .dataset import Comment
from .ranking import INTENSITY, ORDER, activations, summarize


class RankingTests(unittest.TestCase):
    def test_ui_order_and_score_cover_same_emotions(self):
        self.assertCountEqual(ORDER, EMOTIONS)
        self.assertCountEqual(INTENSITY, EMOTIONS)

    def test_ties_and_non_target_comments(self):
        rows = [
            Comment("a", "", frozenset({"joy"})),
            Comment("b", "", frozenset({"love"})),
            Comment("c", "", frozenset({"sadness", "fear"})),
        ]
        scores = {e: [0, 0, 0] for e in ORDER}
        scores["joy"] = [2, 1, 0]
        scores["annoyance"] = [2, 1, 0]
        scores["fear"] = [0, 0, 2]
        scores["sadness"] = [0, 0, 1]
        r = summarize(rows, scores)
        self.assertEqual((r["top_one"], r["top_two"], r["ties"]), (1, 2, 1))
        self.assertEqual((r["wins"], r["pairs"]), (12.5, 13))
        self.assertEqual(activations(r, 1), (1, 1))
        self.assertEqual(activations(r, 2), (1, 0))
