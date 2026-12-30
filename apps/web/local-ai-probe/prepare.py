"""Index a trusted, already downloaded MLC model directory for the local probe."""
import argparse
import hashlib
import json
import re
from pathlib import Path


def prepare(folder: Path, size: str):
    records = json.loads((folder / "tensor-cache.json").read_text())["records"]
    names = ["tensor-cache.json", "tokenizer.json", "mlc-chat-config.json", "model.wasm"]
    for record in records:
        name = record["dataPath"]
        if not re.fullmatch(r"params_shard_?[0-9]+\.bin", name):
            raise ValueError("Unexpected shard name")
        if (folder / name).stat().st_size != record["nbytes"]:
            raise ValueError("Wrong shard size")
        names.append(name)
    if not records or len(set(names)) != len(names):
        raise ValueError("Invalid shard list")
    assets = []
    for name in names:
        path = folder / name
        with path.open("rb") as stream:
            checksum = hashlib.file_digest(stream, "sha256").hexdigest()
        assets.append({"name": name, "size": path.stat().st_size, "sha256": checksum})
    index = {"model": f"Qwen2.5-{size}B-Instruct-q4f16_1-MLC", "assets": assets}
    (folder / "probe.json").write_text(json.dumps(index, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("size", choices=["0.5", "1.5"])
    args = parser.parse_args()
    prepare(args.folder, args.size)
