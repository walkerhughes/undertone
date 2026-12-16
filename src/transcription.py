"""Forward PCM audio and classify the latest transcript revision."""

import asyncio
import base64

import aiohttp
from typesafe_sdk import TypeSafeError

from .scoring import classify

MIN_AUDIO_BYTES = 4800  # 100 ms of 24 kHz mono PCM16
FINAL_TIMEOUT = 20
COALESCE_SECONDS = 0.25


async def audio(browser, upstream):
    sent = 0
    async for msg in browser:
        if msg.type == aiohttp.WSMsgType.BINARY:
            sent += len(msg.data)
            await upstream.send_json(
                {
                    "type": "input_audio_buffer.append",
                    "audio": base64.b64encode(msg.data).decode(),
                }
            )
        elif msg.data == "stop":
            if sent < MIN_AUDIO_BYTES:
                await browser.send_json(
                    {"error": "Recording too short. Please try again."}
                )
                return
            await upstream.send_json({"type": "input_audio_buffer.commit"})
            await asyncio.sleep(FINAL_TIMEOUT)
            await browser.send_json({"error": "Transcription timed out. Try again."})
            return


async def transcribe(browser, upstream, client):
    text = ""
    revision = 0
    pending = asyncio.Event()
    finished = False

    async def score():
        while True:
            await pending.wait()
            if not finished:
                await asyncio.sleep(COALESCE_SECONDS)
            pending.clear()
            current = revision
            final = finished
            try:
                result = await classify(client, text)
            except TypeSafeError:
                await browser.send_json(
                    {
                        "error": "Jev classification failed. Check TypeSafe access and retry."
                    }
                )
                await upstream.close()
                return
            if current != revision:
                continue
            await browser.send_json({"revision": current, **result})
            if final:
                await browser.send_json({"done": True})
                return

    worker = asyncio.create_task(score())
    try:
        async for msg in upstream:
            if msg.type != aiohttp.WSMsgType.TEXT:
                break
            event = msg.json()
            kind = event["type"]
            if kind == "session.updated":
                await browser.send_json({"ready": True})
                continue
            if kind == "conversation.item.input_audio_transcription.delta":
                text += event["delta"]
            elif kind == "conversation.item.input_audio_transcription.completed":
                text = event["transcript"]
                finished = True
            elif kind == "error" or kind.endswith(".failed"):
                code = event.get("error", {}).get("code", "unknown")
                await browser.send_json(
                    {"error": f"OpenAI transcription failed ({code})."}
                )
                return
            else:
                continue
            transcript = text.strip()
            if not transcript:
                if finished:
                    await browser.send_json({"error": "No speech detected. Try again."})
                    return
                continue

            revision += 1
            await browser.send_json({"revision": revision, "text": transcript})
            pending.set()
            if finished:
                await worker
                return
    finally:
        worker.cancel()
        await asyncio.gather(worker, return_exceptions=True)
