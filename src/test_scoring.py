import unittest
from unittest.mock import AsyncMock, Mock

from .scoring import EMOTIONS, MODEL, QUESTIONS, classify


class ScoringTests(unittest.IsolatedAsyncioTestCase):
    async def test_one_shared_request_with_distinct_probabilities(self):
        for count in (4, 100):
            words = list(map(str, range(count)))
            state = " ".join(words[-80:])
            client = AsyncMock()
            client.system_one.return_value.answers = {
                f"{scope}_{emotion}": Mock(noul=p)
                for scope, p in (("current", 0.2), ("sustained", 0.8))
                for emotion in EMOTIONS
            }
            result = await classify(client, " ".join(words))
            self.assertEqual(
                set(QUESTIONS), set(client.system_one.return_value.answers)
            )
            client.system_one.assert_awaited_once_with(
                state=state, model=MODEL, questions=QUESTIONS
            )
            for key, p in (("short", 0.2), ("long", 0.8)):
                self.assertEqual(result[key]["state"], state)
                self.assertEqual(
                    result[key]["probabilities"], dict.fromkeys(EMOTIONS, p)
                )
