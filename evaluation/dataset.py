"""Original GoEmotions splits. Cache only files that match the reviewed version."""

from dataclasses import dataclass
from hashlib import sha256
from urllib.request import urlopen

from evaluation import ROOT

DATA = ROOT / "runs" / "goemotions"
URL = "https://raw.githubusercontent.com/google-research/google-research/master/goemotions/data/"
HASHES = {
    "emotions.txt": "45c3ef86782d2a4d7fedcd6d8c111aa0d0e94720689bd164fac94fefb4495a89",
    "train.tsv": "1c254a142be5c00e80d819b9ae1bbd36d94b2eeb8f4b1271846508d57e57d9c5",
    "dev.tsv": "575489c079c9de1097062a01738f998590d6b7ead66dd1c9fd1d2ba01fd8bc62",
    "test.tsv": "0587b2dd8b27b97352adbfc3fb083d46005c8946657fdc2b1ca8b1cc7f1f8be4",
}


@dataclass(frozen=True)
class Comment:
    id: str
    text: str
    labels: frozenset[str]


def read(name):
    path = DATA / name
    expected = HASHES[name]
    if path.exists():
        data = path.read_bytes()
    else:
        with urlopen(URL + name, timeout=60) as response:
            data = response.read()
    if sha256(data).hexdigest() != expected:
        raise ValueError(f"Unexpected GoEmotions checksum for {name}")
    if not path.exists():
        DATA.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    return data.decode().splitlines()


def load(split):
    labels = read("emotions.txt")
    comments = []
    for line in read(f"{split}.tsv"):
        text, indices, uid = line.split("\t")
        tags = frozenset(labels[int(i)] for i in indices.split(","))
        comments.append(Comment(uid, text, tags))
    return comments
