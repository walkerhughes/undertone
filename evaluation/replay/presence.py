"""Record six Jev probabilities per window for each line of the script."""

import asyncio
import json

from dotenv import load_dotenv
from typesafe_sdk import AsyncTypeSafeClient

from evaluation import ROOT
from evaluation.scoring import QUESTIONS, classify

from .windows import DEMO


async def demo():
    load_dotenv(ROOT / ".env")
    frames = []
    async with AsyncTypeSafeClient() as client:
        for i, line in enumerate(DEMO):
            frames.append(
                {"line": line, **await classify(client, " ".join(DEMO[: i + 1]))}
            )
    print(
        json.dumps(
            {
                "questions": {e: q.instructions for e, q in QUESTIONS.items()},
                "frames": frames,
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    asyncio.run(demo())
