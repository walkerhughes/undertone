import unittest
from types import SimpleNamespace

from .choice import QUESTIONS, compare
from .dataset import Comment
from .models import answer_value
from .ranking import ORDER


class ChoiceTests(unittest.TestCase):
    def test_gate_selects_one_label_and_product_scales_probabilities(self):
        rows = [
            Comment("1", "", frozenset({"joy", "fear"})),
            Comment("2", "", frozenset()),
        ]
        probabilities = dict.fromkeys(ORDER, 0.0)
        probabilities.update(joy=0.6, fear=0.4)
        answer = SimpleNamespace(choice="joy", probabilities=probabilities)
        choice = answer_value(QUESTIONS["emotion"], answer)
        result = compare(rows, {"emotion": [choice, choice], "any": [0.5, 0.4]})
        self.assertEqual(result["gate_0.5"]["tp"], 1)
        self.assertEqual(result["gate_0.5"]["fp"], 0)
        self.assertEqual(result["gate_0.5"]["recall"], 0.5)
        self.assertEqual(result["product"]["tp"], 0)
        self.assertAlmostEqual(result["product"]["mean"], 0.9 / 12)
