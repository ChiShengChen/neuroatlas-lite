"""Verify all raw inputs before analysis. No download or upload."""
import csv
import hashlib
from pathlib import Path
import sys


def main(folder, bdf):
    with Path(__file__).with_name("sources.csv").open() as f:
        records = list(csv.DictReader(f))
    assert len(records) == len({r["local_file"] for r in records}) == 23
    for row in records:
        name = row["local_file"]
        assert Path(name).name == name
        path = (bdf if name.endswith(".bdf") else folder) / name
        h = hashlib.sha256()
        with path.open("rb") as f:
            while chunk := f.read(2**20):
                h.update(chunk)
        if path.stat().st_size != int(row["bytes"]) or h.hexdigest() != row["sha256"]:
            raise ValueError(f"Input differs from the reference: {name}")
    print(f"Verified {len(records)} inputs.")


if __name__ == "__main__":
    main(*(Path(p) for p in sys.argv[1:]))
