import json
import unittest
from types import SimpleNamespace
from unittest.mock import Mock

from typesafe_sdk import ScoreAnswer

import probe


class ProbeTests(unittest.TestCase):
    def test_incremental_state(self):
        frames = list(probe.prefixes())
        for clip, sentences in probe.STORIES.items():
            words = " ".join(sentences).split()
            rows = [r for r in frames if r["clip"] == clip]
            self.assertEqual(len(rows), len(words))
            for i, row in enumerate(rows, 1):
                self.assertEqual(row["revision"], i)
                self.assertEqual(
                    (row["previous"] + " " + row["current"]).split(), words[:i]
                )
        self.assertEqual(frames[3]["current"], "Wait,")
        self.assertEqual(frames[3]["previous"], "Great, another delay.")

    def test_shared_state_and_serialization(self):
        client = Mock()
        client.system_one.return_value = SimpleNamespace(
            model=probe.MODEL,
            answers={
                k: ScoreAnswer(
                    score=0.0,
                    confidence=1.0,
                    legend=dict(enumerate(q.criteria)),
                    probabilities={0: 1.0, 1: 0.0, 2: 0.0, 3: 0.0},
                )
                for k, q in probe.QUESTIONS.items()
            },
        )
        rows = json.loads(json.dumps(list(probe.collect(client))))
        self.assertEqual(client.system_one.call_count, 23)
        self.assertEqual(
            [r["observation"] for r in rows if r["revision"] == 1], [1, 1, 1]
        )
        self.assertEqual(
            client.system_one.call_args_list[0].kwargs["state"],
            "PREVIOUS: \nCURRENT: Great,",
        )
        for call in client.system_one.call_args_list:
            self.assertEqual(
                set(call.kwargs["questions"]), {"joy", "relief", "frustration"}
            )
        self.assertEqual(rows[0]["answers"]["joy"]["probabilities"]["0"], 1.0)

    def test_recordings_match_inputs(self):
        from pathlib import Path

        for name in ("branches", "isolated"):
            path = Path(__file__).with_name("samples") / f"{name}.jsonl"
            rows = map(json.loads, path.read_text().splitlines())
            for row, expected in zip(
                rows, probe.prefixes(name == "isolated"), strict=True
            ):
                self.assertEqual({k: row[k] for k in expected}, expected)
                self.assertEqual(row["model"], probe.MODEL)
                for emotion in probe.EMOTIONS:
                    self.assertEqual(
                        row["questions"][emotion],
                        probe.QUESTIONS[emotion].model_dump(
                            mode="json", exclude_none=True
                        ),
                    )
                    answer = row["answers"][emotion]
                    self.assertEqual(set(answer["probabilities"]), set("0123"))
                    self.assertAlmostEqual(
                        sum(answer["probabilities"].values()), 1, delta=0.02
                    )
                    self.assertTrue(0 <= answer["score"] <= 3)
