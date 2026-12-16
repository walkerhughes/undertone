import asyncio
import unittest
from unittest.mock import AsyncMock, Mock, patch

import aiohttp
from typesafe_sdk import TypeSafeError

from .transcription import transcribe


class TranscriptionTests(unittest.IsolatedAsyncioTestCase):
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

        with patch("src.transcription.classify", fake_classify):
            await asyncio.wait_for(transcribe(browser, events(), None), 3)
        messages = [c.args[0] for c in browser.send_json.await_args_list]
        self.assertEqual([m["short"] for m in messages if "short" in m], ["I am glad."])
        self.assertEqual(messages[-1], {"done": True})

    async def test_final_failure_has_no_success_event(self):
        browser = AsyncMock()
        upstream = AsyncMock()
        final = Mock(type=aiohttp.WSMsgType.TEXT)
        final.json.return_value = {
            "type": "conversation.item.input_audio_transcription.completed",
            "transcript": "I am relieved.",
        }
        upstream.__aiter__.return_value = [final]
        with patch(
            "src.transcription.classify", side_effect=TypeSafeError("synthetic")
        ):
            await transcribe(browser, upstream, None)
        messages = [c.args[0] for c in browser.send_json.await_args_list]
        self.assertEqual(len(messages), 2)
        self.assertIn("error", messages[-1])
        upstream.close.assert_awaited_once()
