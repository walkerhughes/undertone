import unittest
from unittest.mock import patch

from .dataset import Comment
from .optimize import (
    EVIDENCE,
    MINI,
    ORDER,
    SEED,
    SOL,
    pilot_dir,
    questions,
    reward,
    search,
    splits,
)


class OptimizeTests(unittest.TestCase):
    def test_reflection_models_use_separate_selections(self):
        self.assertEqual(pilot_dir(MINI).name, "gepa-pilot")
        self.assertEqual(pilot_dir(SOL), pilot_dir(MINI) / SOL)

    def test_manual_questions_are_unchanged(self):
        self.assertEqual(questions(SEED), EVIDENCE)
        for malformed in ("Joy?", "{emotion} or {emotion}?", "x" * 451 + "{emotion}"):
            with self.assertRaises(ValueError):
                questions(malformed)

    def test_reward_allows_multiple_or_no_labels(self):
        zero = dict.fromkeys(ORDER, 0)
        empty = Comment("a", "", frozenset({"anger"}))
        mixed = Comment("b", "", frozenset({"joy", "fear"}))
        self.assertEqual(reward(empty, zero), 1)
        self.assertEqual(reward(mixed, dict(zero, joy=1, fear=1)), 1)
        self.assertAlmostEqual(reward(mixed, zero), 1 - 2 / 6 - 0.25)

    @patch("evaluation.optimize.load")
    def test_samples_exclude_duplicate_text(self, load):
        dev = [Comment(str(i), str(i), frozenset()) for i in range(1100)]
        train = [
            Comment(f"{e}-{i}", f"{e} {i}", frozenset({e}))
            for e in (*ORDER, "anger")
            for i in range(50)
        ]
        load.side_effect = [dev, dev + train + train]
        train, validation, holdout = splits()
        self.assertEqual(list(map(len, (train, validation, holdout))), [36, 36, 300])
        self.assertEqual(len({r.text for r in train + validation + dev}), 1172)

    @patch("evaluation.optimize.jev")
    def test_search_preserves_a_losing_challenger_for_comparison(self, jev):
        def fake(rows, spec):
            p = 0 if spec == EVIDENCE else 0.5
            return {e: [p] * len(rows) for e in ORDER}

        jev.side_effect = fake
        rows = [Comment(str(i), str(i), frozenset()) for i in range(12)]
        with patch("sys.stdout"):
            result = search(
                rows[:6], rows[6:], lambda _: "```\nExpresses {emotion}?\n```"
            )
        self.assertEqual(result["reflections"], 4)
        self.assertEqual(result["challenger"], "Expresses {emotion}?")
        self.assertEqual(result["validation"][SEED], 1)
        self.assertEqual(result["validation"][result["challenger"]], 0.75)
