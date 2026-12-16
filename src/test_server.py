import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from aiohttp.test_utils import TestClient, TestServer

from .server import AUTHORITY, create_app


class ServerTests(unittest.IsolatedAsyncioTestCase):
    async def test_cross_origin_request_is_rejected_before_api_access(self):
        async with TestClient(TestServer(create_app())) as client:
            response = await client.get(
                "/live", headers={"Host": AUTHORITY, "Origin": "https://example.com"}
            )
            self.assertEqual(response.status, 403)

    async def test_only_frontend_build_is_served(self):
        with TemporaryDirectory() as tmp, patch("src.server.ROOT", Path(tmp)):
            page = Path(tmp) / "frontend/dist/index.html"
            page.parent.mkdir(parents=True)
            page.write_text("Undertone")
            async with TestClient(TestServer(create_app())) as client:
                response = await client.get("/")
                self.assertEqual(await response.text(), "Undertone")
                self.assertEqual((await client.get("/.env")).status, 404)
