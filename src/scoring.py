"""Independent Jev probabilities for the two rolling excerpts."""

import asyncio
from time import perf_counter

from typesafe_sdk import Noul

MODEL = "jev-1.14.0"

EMOTIONS = ("joy", "frustration", "relief", "sadness", "fear", "surprise")
QUESTIONS = {
    e: Noul(
        instructions=f"Does the speaker express {e} anywhere in this excerpt, explicitly or implicitly? Exclude emotions attributed only to other people. Judge the words alone."
    )
    for e in EMOTIONS
}


def excerpts(words):
    return " ".join(words[-20:]), " ".join(words[-80:])


async def classify(client, text):
    short_text, long_text = excerpts(text.split())

    async def ask(state):
        start = perf_counter()
        result = await client.system_one(state=state, model=MODEL, questions=QUESTIONS)
        return {
            "state": state,
            "model": result.model,
            "latency_ms": round((perf_counter() - start) * 1000, 2),
            "probabilities": {e: result.answers[e].noul for e in EMOTIONS},
        }

    if short_text == long_text:
        short = long = await ask(short_text)
    else:
        short, long = await asyncio.gather(ask(short_text), ask(long_text))
    return {"short": short, "long": long}
