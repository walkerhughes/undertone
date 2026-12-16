"""Loopback-only dictation. One OpenAI audio turn per Start / Stop."""

import asyncio
import base64
import os
from pathlib import Path

import aiohttp
from aiohttp import web
from dotenv import load_dotenv
from typesafe_sdk import AsyncTypeSafeClient, TypeSafeError

from presence import classify

ROOT = Path(__file__).parent
HOST = "127.0.0.1:8765"
URL = "wss://api.openai.com/v1/realtime?intent=transcription"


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
            if sent < 4800:
                await browser.send_json(
                    {"error": "Recording too short. Please try again."}
                )
                return
            await upstream.send_json({"type": "input_audio_buffer.commit"})
            await asyncio.sleep(20)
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
                await asyncio.sleep(0.25)
            pending.clear()
            current = revision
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
            if current == revision:
                await browser.send_json({"revision": current, **result})
                if finished and current == revision:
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
            elif kind == "conversation.item.input_audio_transcription.delta":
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
            if text.strip():
                revision += 1
                await browser.send_json({"revision": revision, "text": text.strip()})
                pending.set()
            if finished:
                if not text.strip():
                    await browser.send_json({"error": "No speech detected. Try again."})
                    return
                await worker
                await browser.send_json({"done": True})
                return
    finally:
        worker.cancel()
        await asyncio.gather(worker, return_exceptions=True)


async def live(request):
    if request.host != HOST or request.headers.get("Origin") != "http://" + HOST:
        raise web.HTTPForbidden()
    browser = web.WebSocketResponse(max_msg_size=65536)
    await browser.prepare(request)
    try:
        async with (
            aiohttp.ClientSession() as session,
            AsyncTypeSafeClient(timeout=10) as client,
            session.ws_connect(
                URL,
                headers={"Authorization": "Bearer " + os.environ["OPENAI_API_KEY"]},
                heartbeat=20,
            ) as upstream,
        ):
            await upstream.send_json(
                {
                    "type": "session.update",
                    "session": {
                        "type": "transcription",
                        "audio": {
                            "input": {"transcription": {"model": "gpt-live-transcribe"}}
                        },
                    },
                }
            )
            tasks = [
                asyncio.create_task(audio(browser, upstream)),
                asyncio.create_task(transcribe(browser, upstream, client)),
            ]
            try:
                await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
            finally:
                for task in tasks:
                    task.cancel()
                results = await asyncio.gather(*tasks, return_exceptions=True)
                if any(isinstance(r, Exception) for r in results):
                    await browser.send_json(
                        {"error": "Dictation interrupted. Please reconnect."}
                    )
    except (aiohttp.ClientError, TimeoutError, KeyError, ValueError):
        if not browser.closed:
            await browser.send_json(
                {"error": "Cannot start dictation. Check API keys and network."}
            )
    return browser


async def index(request):
    return web.FileResponse(
        ROOT / "frontend/dist/index.html",
        headers={
            "Cache-Control": "no-store",
            "Content-Security-Policy": "frame-ancestors 'none'",
        },
    )


if __name__ == "__main__":
    load_dotenv(ROOT / ".env")
    app = web.Application()
    app.router.add_get("/", index)
    app.router.add_get("/live", live)
    web.run_app(app, host="127.0.0.1", port=8765, access_log=None)
