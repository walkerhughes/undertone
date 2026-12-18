import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import patch

from . import models
from .baseline import QUESTIONS
from .dataset import Comment


class ModelTests(unittest.TestCase):
    def test_centroid_uses_training_positives(self):
        labels = frozenset(QUESTIONS)
        items = [Comment(str(i), "good day", labels) for i in range(2)]
        scores = models.centroid_model(items)(
            [items[0], Comment("2", "unknown", labels)]
        )
        for values in scores.values():
            self.assertAlmostEqual(values[0], 1)
            self.assertEqual(values[1], 0)

    def test_one_request_per_comment_then_replay_cached_results(self):
        with (
            TemporaryDirectory() as tmp,
            patch.object(models, "DATA", Path(tmp)),
            patch.object(models, "TypeSafeClient") as factory,
        ):
            client = factory.return_value
            client.system_one.return_value = SimpleNamespace(
                model=models.MODEL,
                answers={e: SimpleNamespace(noul=0.7) for e in QUESTIONS},
            )
            row = Comment("a", "full text", frozenset())
            self.assertEqual(models.jev([row]), models.jev([row]))
            client.system_one.assert_called_once_with(
                model=models.MODEL, state="full text", questions=QUESTIONS
            )
            client.close.assert_called_once()
