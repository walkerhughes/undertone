import unittest

from evaluation.scoring import EMOTIONS

from .dataset import Comment
from .metrics import measure, report, threshold


class MetricTests(unittest.TestCase):
    def test_confusion_and_probability_error(self):
        result = measure([0, 0, 1, 1], [0.1, 0.8, 0.4, 0.9], 0.5, True)
        self.assertEqual([result[k] for k in ("tp", "fp", "tn", "fn")], [1, 1, 1, 1])
        self.assertEqual(result["roc_auc"], 0.75)
        self.assertAlmostEqual(result["brier"], 0.255)
        self.assertAlmostEqual(result["ap"], (1 + 2 / 3) / 2)

    def test_missing_class_is_undefined(self):
        self.assertIsNone(threshold([0, 0], [0.1, 0.2]))
        self.assertIsNone(measure([1], [0.5], None)["roc_auc"])

    def test_annoyance_excludes_anger_and_uses_dev_threshold(self):
        rows = [
            Comment(k, k, frozenset([k])) for k in ["annoyance", "anger", "neutral"]
        ]
        result = report(
            rows,
            {key: [0.9, 0.6, 0.1] for key in EMOTIONS},
            rows,
            {key: [0.8, 0.7, 0.2] for key in EMOTIONS},
        )
        self.assertEqual(tuple(result), EMOTIONS)
        self.assertEqual(result["annoyance"]["positive"], 1)
        self.assertEqual(result["annoyance"]["threshold"], 0.9)
        self.assertEqual(result["annoyance"]["fn"], 1)
