"""Run the production Jev questions on scripted transcripts."""

import json
from time import perf_counter

from typesafe_sdk import Noul

from . import ROOT

CONFIG = json.loads((ROOT / "src/jev.json").read_text())
MODEL = CONFIG["model"]
EMOTIONS = tuple(CONFIG["emotions"])
CONTEXT_WORDS = CONFIG["contextWords"]
TEMPLATES = CONFIG["prompts"]
QUESTIONS = {
    f"{scope}_{emotion}": Noul(instructions=template.format(emotion=emotion))
    for scope, template in TEMPLATES.items()
    for emotion in EMOTIONS
}


async def classify(client, text):
    state = " ".join(text.split()[-CONTEXT_WORDS:])
    start = perf_counter()
    result = await client.system_one(state=state, model=MODEL, questions=QUESTIONS)
    latency = round((perf_counter() - start) * 1000, 2)

    def reading(scope):
        return {
            "state": state,
            "model": result.model,
            "latency_ms": latency,
            "probabilities": {e: result.answers[f"{scope}_{e}"].noul for e in EMOTIONS},
        }

    return {"short": reading("current"), "long": reading("sustained")}
