"""Current and sustained expression in one shared Jev state."""

from time import perf_counter

from typesafe_sdk import Noul

MODEL = "jev-1.14.0"

EMOTIONS = ("joy", "annoyance", "relief", "sadness", "fear", "surprise")
TEMPLATES = {
    "current": (
        "Is there enough evidence to be reasonably confident that the speaker currently expresses {emotion} in their most recent words? Earlier conversation is provided for interpretation. "
        "Discount emotions that were expressed previously but are no longer evident. "
        "Exclude emotions attributed only to other people. "
        "Judge the words alone."
    ),
    "sustained": (
        "Is there enough evidence to be reasonably confident that the speaker expresses {emotion} as an ongoing or recurring emotional theme in this conversation? Consider the broader context, giving greater weight to recent statements. "
        "Discount emotions that have clearly been resolved or superseded. "
        "Exclude emotions attributed only to other people. "
        "Judge the words alone."
    ),
}
QUESTIONS = {
    f"{scope}_{emotion}": Noul(instructions=template.format(emotion=emotion))
    for scope, template in TEMPLATES.items()
    for emotion in EMOTIONS
}


async def classify(client, text):
    state = " ".join(text.split()[-80:])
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

    # Keep the existing WebSocket keys for both charts.
    return {"short": reading("current"), "long": reading("sustained")}
