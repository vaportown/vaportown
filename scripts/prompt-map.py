# Copyright 2026 XTE Industries LLC
# SPDX-License-Identifier: FSL-1.1-MIT
# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy==2.3.5", "scipy==1.16.3", "scikit-learn==1.7.2", "shufflesnap==0.6.0"]
# ///
"""Place reviewed public excerpts on the grid. Run separately from the site build."""

import hashlib
import http.client
import json
from pathlib import Path
import socket

import numpy as np
import shufflesnap
from sklearn.manifold import TSNE
from sklearn.preprocessing import normalize
from threadpoolctl import threadpool_limits

DATA = Path(__file__).resolve().parents[1] / "apps/web/src/data"
MODEL = "mlx-community/embeddinggemma-2-4bit@8ab839e127cb8cb305edd71fb7a02c82f2d49ab3"
GENERATION = (
    MODEL + "/tokenizer-4d777ef5bdc1aa36227abdfb77c3e49e7b9c892d16e1b6bda41c393504828be4/"
    "mlx-swift-lm-d8d2de27f4d5e8b90e28e1759af4489021f4154f/search-query+untitled-document/256-peak-int8-sign-lsb-v1"
)
COLUMNS = 8


class VaporML(http.client.HTTPConnection):
    def connect(self):
        self.sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        self.sock.settimeout(self.timeout)
        self.sock.connect(str(Path.home() / ".local/state/vapor/ml.sock"))


def embeddings(texts):
    vectors = []
    for start in range(0, len(texts), 8):
        batch = texts[start:start + 8]
        body = json.dumps(dict(purpose="document", dimensions=256, inputs=batch))
        client = VaporML("localhost", timeout=60)
        try:
            client.request("POST", "/v1/ml/embed", body, {"Content-Type": "application/json"})
            response = client.getresponse()
            if response.status != 200:
                raise ValueError(f"Vapor ML returned HTTP {response.status} at excerpt {start}")
            data = json.load(response)
        finally:
            client.close()
        if (data["generation"] != GENERATION or data["dimensions"] != 256
                or data["purpose"] != "document" or len(data["embeddings"]) != len(batch)):
            raise ValueError("Unexpected EmbeddingGemma version or batch shape")
        vectors.extend(row["vec_int8"] for row in data["embeddings"])
    x = np.array(vectors)
    if (x.shape != (len(texts), 256) or x.dtype.kind != "i" or x.min() < -128
            or x.max() > 127 or not x.any(axis=1).all()):
        raise ValueError("Invalid embedding")
    return normalize(x)


def layout(x, groups, columns=COLUMNS):
    # Give the editorial topic a modest weight. Related links below use the
    # unmodified cosine ranking, including matches across topic boundaries.
    features = np.column_stack([x, 0.4 * np.eye(max(groups) + 1)[groups]])
    points = TSNE(perplexity=7, learning_rate=30, max_iter=1500, init="pca",
                  method="exact", random_state=42).fit_transform(normalize(features))
    grid = shufflesnap.Grid.rectangle(columns, (len(x) + columns - 1) // columns)
    related = np.argsort(-(x @ x.T), kind="stable")
    nearest = np.array([[j for j in row if j != i][:3] for i, row in enumerate(related)])

    # Rotation is arbitrary in t-SNE. Keep the orientation with the most
    # top-three neighbours in the surrounding eight cells after snapping.
    def candidate(angle):
        a = np.radians(angle)
        rotated = points @ [[np.cos(a), -np.sin(a)], [np.sin(a), np.cos(a)]]
        cells = shufflesnap.assign(rotated, grid, device="cpu", threads=1).cell
        xy = np.column_stack([cells % columns, cells // columns])
        adjacent = np.max(np.abs(xy[nearest] - xy[:, None]), axis=2) == 1
        return int(adjacent.sum()), cells

    hits, cells = max((candidate(a) for a in range(0, 180, 15)), key=lambda pair: pair[0])
    print(f"{hits} of {nearest.size} nearest neighbours share an edge or corner.")
    return cells, nearest


def main():
    excerpts = json.loads((DATA / "prompts.json").read_text())["excerpts"]
    topics = json.loads((DATA / "prompt-topics.json").read_text())
    group = {key: i for i, t in enumerate(topics) for key in t["labels"]}
    ids = [p["id"] for p in excerpts]
    if set(ids) != group.keys() or len(ids) != sum(len(t["labels"]) for t in topics):
        raise ValueError("Give each excerpt one label in prompt-topics.json")
    inputs = [[p["id"], p["change"], p["quote"], topics[group[p["id"]]]["id"]] for p in excerpts]
    digest = hashlib.sha256(json.dumps(inputs, ensure_ascii=False, separators=(",", ":")).encode())
    x = embeddings([change + "\n" + quote for _, change, quote, _ in inputs])
    with threadpool_limits(limits=1):
        positions, nearest = layout(x, [group[key] for key in ids])
    cells = [None] * (COLUMNS * ((len(ids) + COLUMNS - 1) // COLUMNS))
    for i, cell in enumerate(positions):
        cells[cell] = {"id": ids[i], "related": [ids[j] for j in nearest[i]]}
    payload = dict(model=MODEL, inputSha256=digest.hexdigest(), columns=COLUMNS, cells=cells)
    (DATA / "prompt-map.generated.json").write_text(json.dumps(payload, indent=2) + "\n")


if __name__ == "__main__":
    main()
