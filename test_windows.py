import json
import unittest
from pathlib import Path
from unittest.mock import MagicMock

import windows


class WindowTests(unittest.TestCase):
    def test_replay_matches_live_inputs(self):
        recording = json.loads(
            Path(__file__).with_name("samples").joinpath("windows.json").read_text()
        )
        self.assertEqual(
            recording["questions"],
            {
                e: q.model_dump(mode="json", exclude_none=True)
                for e, q in windows.RUBRIC.items()
            },
        )
        client = MagicMock()
        history = []
        for line, frame in zip(windows.DEMO, recording["frames"], strict=True):
            self.assertEqual(frame["line"], line)
            history.extend(line.split())
            client.reset_mock()
            short, long = windows.measure(client, history)
            self.assertEqual(
                client.system_one.call_count, 1 if len(history) <= 20 else 2
            )
            for label, size, result in (("short", 20, short), ("long", 80, long)):
                expected = " ".join(history[-size:])
                self.assertEqual(result["state"], expected)
                self.assertEqual(frame[label]["state"], expected)
                self.assertEqual(frame[label]["model"], windows.MODEL)
                self.assertEqual(set(frame[label]["answers"]), set(windows.EMOTIONS))
                client.system_one.assert_any_call(
                    state=expected, model=windows.MODEL, questions=windows.RUBRIC
                )
