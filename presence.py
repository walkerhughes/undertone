"""Independent Jev probabilities for the two rolling excerpts."""

import asyncio
import json
from time import perf_counter

from dotenv import load_dotenv
from typesafe_sdk import AsyncTypeSafeClient, Noul

from probe import MODEL
from windows import DEMO

EMOTIONS = ("joy", "frustration", "relief", "sadness", "fear", "surprise")
QUESTIONS = {
    e: Noul(
        instructions=f"Does the speaker express {e} anywhere in this excerpt, explicitly or implicitly? Exclude emotions attributed only to other people. Judge the words alone."
    )
    for e in EMOTIONS
}


async def classify(client, text):
    words = text.split()
    states = [" ".join(words[-size:]) for size in (20, 80)]

    async def ask(state):
        start = perf_counter()
        result = await client.system_one(state=state, model=MODEL, questions=QUESTIONS)
        return {
            "state": state,
            "model": result.model,
            "latency_ms": round((perf_counter() - start) * 1000, 2),
            "probabilities": {e: result.answers[e].noul for e in EMOTIONS},
        }

    if states[0] == states[1]:
        short = long = await ask(states[0])
    else:
        short, long = await asyncio.gather(*(ask(s) for s in states))
    return {"short": short, "long": long}


async def demo():
    load_dotenv()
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
