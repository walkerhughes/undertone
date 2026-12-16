import unittest
from unittest.mock import AsyncMock, Mock

from .scoring import QUESTIONS, classify


class ScoringTests(unittest.IsolatedAsyncioTestCase):
    async def test_independent_probabilities_and_windows(self):
        self.assertEqual(
            set(QUESTIONS),
            {"joy", "relief", "frustration", "fear", "surprise", "sadness"},
        )
        client = AsyncMock()
        client.system_one.return_value.answers = {e: Mock(noul=0.95) for e in QUESTIONS}
        result = await classify(client, "a single phrase")
        self.assertEqual(client.system_one.await_count, 1)
        self.assertEqual(
            result["short"]["probabilities"], dict.fromkeys(QUESTIONS, 0.95)
        )
        words = list(map(str, range(100)))
        result = await classify(client, " ".join(words))
        self.assertEqual(client.system_one.await_count, 3)
        for key, size in (("short", 20), ("long", 80)):
            self.assertEqual(result[key]["state"], " ".join(words[-size:]))
