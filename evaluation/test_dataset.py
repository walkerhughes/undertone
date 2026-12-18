import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from . import dataset


class DatasetTests(unittest.TestCase):
    def test_keeps_multilabel_and_unrelated_negatives(self):
        with patch.object(
            dataset,
            "read",
            side_effect=[
                ["joy", "relief", "neutral", "love"],
                ["great news\t0,1\ta", "hello\t2\tb", "love\t3\tc"],
            ],
        ):
            items = dataset.load("test")
        self.assertEqual(
            [x.labels for x in items], [{"joy", "relief"}, {"neutral"}, {"love"}]
        )

    def test_modified_cache_rejected(self):
        with (
            TemporaryDirectory() as directory,
            patch.object(dataset, "DATA", Path(directory)),
        ):
            (dataset.DATA / "dev.tsv").write_text("corrupt")
            with self.assertRaisesRegex(ValueError, "checksum"):
                dataset.read("dev.tsv")
