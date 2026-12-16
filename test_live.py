import asyncio
import unittest
from unittest.mock import AsyncMock, Mock, patch

import aiohttp

from live import transcribe
from presence import QUESTIONS, classify


class LiveTests(unittest.IsolatedAsyncioTestCase):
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

    async def test_correction_during_request(self):
        started = asyncio.Event()
        release = asyncio.Event()
        browser = AsyncMock()

        async def fake_classify(client, text):
            started.set()
            await release.wait()
            return {"short": text}

        def message(kind, **fields):
            msg = Mock(type=aiohttp.WSMsgType.TEXT)
            msg.json.return_value = {
                "type": "conversation.item.input_audio_transcription." + kind,
                **fields,
            }
            return msg

        async def events():
            yield message("delta", delta="I am")
            yield message("delta", delta=" sad")
            await started.wait()
            release.set()
            yield message("completed", transcript="I am glad.")

        with patch("live.classify", fake_classify):
            await asyncio.wait_for(transcribe(browser, events(), None), 3)
        messages = [c.args[0] for c in browser.send_json.await_args_list]
        self.assertEqual([m["short"] for m in messages if "short" in m], ["I am glad."])
        self.assertEqual(messages[-1], {"done": True})
