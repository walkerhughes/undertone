"""Loopback-only server for the compiled UI and dictation WebSocket."""

import asyncio
import os

import aiohttp
from aiohttp import web
from dotenv import load_dotenv
from typesafe_sdk import AsyncTypeSafeClient

from . import ROOT
from .transcription import audio, transcribe

HOST = "127.0.0.1"
PORT = 8765
AUTHORITY = f"{HOST}:{PORT}"
URL = "wss://api.openai.com/v1/realtime?intent=transcription"
SESSION_UPDATE = {
    "type": "session.update",
    "session": {
        "type": "transcription",
        "audio": {"input": {"transcription": {"model": "gpt-live-transcribe"}}},
    },
}


async def live(request):
    if (
        request.host != AUTHORITY
        or request.headers.get("Origin") != f"http://{AUTHORITY}"
    ):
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
            await upstream.send_json(SESSION_UPDATE)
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


def create_app():
    app = web.Application()
    app.router.add_get("/", index)
    app.router.add_get("/live", live)
    return app


if __name__ == "__main__":
    load_dotenv(ROOT / ".env")
    web.run_app(create_app(), host=HOST, port=PORT, access_log=None)
