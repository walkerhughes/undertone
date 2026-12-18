import random
import unittest

from .calibration import EVIDENCE, QUESTIONS, bins, evaluate, fresh_sample
from .dataset import Comment


class CalibrationTests(unittest.TestCase):
    def test_bins_include_one_and_skip_empty_intervals(self):
        self.assertEqual(
            bins([(0, 0), (0.5, 1), (1, 1)]), [(1, 0, 0), (1, 0.5, 1), (1, 1, 1)]
        )

    def test_weighted_gap_and_rank(self):
        self.assertEqual(QUESTIONS.keys(), EVIDENCE.keys())
        rows = [Comment("a", "", frozenset({"joy"})), Comment("b", "", frozenset())]
        scores = {e: [0.0, 0.0] for e in QUESTIONS}
        scores["joy"] = [0.75, 0.0]
        result = evaluate(rows, scores)
        self.assertAlmostEqual(result["ece"], 0.25 / 12)
        self.assertEqual(result["top_one"], 1)

    def test_fresh_sample_excludes_prior_text_and_is_stable(self):
        rows = [Comment(str(i), f"Item {i}", frozenset()) for i in range(900)]
        rows += [Comment("extra", "  ITEM  1 ", frozenset())]
        previous = random.Random(42).sample(rows, 400)
        fresh = fresh_sample(rows)
        self.assertEqual(fresh, fresh_sample(rows))

        def keys(items):
            return {" ".join(r.text.casefold().split()) for r in items}

        self.assertEqual(len(keys(fresh)), 300)
        self.assertTrue(keys(fresh).isdisjoint(keys(previous)))
