import unittest

from .dataset import Comment
from .gate import ORDER, WITH_GATE, outcomes


class GateTests(unittest.TestCase):
    def test_gate_controls_visibility_without_competing_for_rank(self):
        rows = [
            Comment("a", "", frozenset({"joy"})),
            Comment("b", "", frozenset({"neutral"})),
            Comment("c", "", frozenset({"love"})),
            Comment("d", "", frozenset({"fear"})),
        ]
        scores = {e: [0.1] * 4 for e in ORDER}
        scores["joy"] = [0.9, 0.95, 0.5, 0.9]
        scores["any_emotion"] = [0.99, 0.7, 0.75, 0.9]
        self.assertEqual(scores.keys(), WITH_GATE.keys())
        self.assertEqual(outcomes(rows, scores, 0.5), ({"a"}, {"b", "c"}))
        self.assertEqual(
            outcomes(rows, scores, 0.5, scores["any_emotion"]), ({"a"}, {"c"})
        )
        self.assertEqual(
            outcomes(rows, scores, 0.9, scores["any_emotion"]), ({"a"}, set())
        )
