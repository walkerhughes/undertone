"""Original six independent questions for historical comparisons."""

from typesafe_sdk import Noul

from evaluation.scoring import EMOTIONS

QUESTIONS = {
    e: Noul(
        instructions=f"Does the speaker express {e} anywhere in this excerpt, explicitly or implicitly? Exclude emotions attributed only to other people. Judge the words alone."
    )
    for e in EMOTIONS
}


def excerpts(words):
    return " ".join(words[-20:]), " ".join(words[-80:])
