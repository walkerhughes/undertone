import json
import unittest

from evaluation.scoring import EMOTIONS, MODEL, QUESTIONS

from . import FIXTURES
from .windows import DEMO


class PresenceTests(unittest.TestCase):
    def test_presence_fixture_matches_live_schema(self):
        sample = json.loads((FIXTURES / "presence.json").read_text())
        self.assertEqual(
            sample["questions"], {e: q.instructions for e, q in QUESTIONS.items()}
        )
        words = []
        for line, frame in zip(DEMO, sample["frames"], strict=True):
            self.assertEqual(frame["line"], line)
            words.extend(line.split())
            for key in ("short", "long"):
                reading = frame[key]
                self.assertEqual(reading["model"], MODEL)
                self.assertEqual(reading["state"], " ".join(words[-80:]))
                self.assertEqual(reading["probabilities"].keys(), set(EMOTIONS))
                self.assertTrue(
                    all(0 <= p <= 1 for p in reading["probabilities"].values())
                )
