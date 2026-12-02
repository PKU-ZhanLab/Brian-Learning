#!/usr/bin/env python
"""Build the NeuroAtlas v5 literature database from Neurosynth v7.

The app does its meta-analysis in the browser, so this script only reshapes the
public Neurosynth release into compact typed arrays:

    studies.json.gz       columnar metadata (pmid, doi, year, journal, title, authors, space)
    peaks.bin.gz          int16 [x, y, z] in MNI mm x 10, grouped by study
    peak-offsets.bin.gz   uint32 [studies + 1] row offsets into peaks
    terms.json.gz         vocabulary with study counts and a coarse kind
    st-offsets.bin.gz     uint32 [studies + 1] row offsets into st-terms
    st-terms.bin.gz       uint16 term index for every (study, term) with tf-idf above 0.001

    conda run -n mne python scripts/v5/build_literature.py

Neurosynth data are (c) the Neurosynth contributors, released under ODbL 1.0.
"""
from __future__ import annotations

import datetime
import gzip
import hashlib
import json
import re
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd
import requests
from scipy import sparse

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public" / "data" / "v5" / "lit"
CACHE = ROOT / "data-cache" / "v5" / "neurosynth"
SOURCES = ROOT / "data-sources" / "v5"

NS_COMMIT = "master"
NS = f"https://raw.githubusercontent.com/neurosynth/neurosynth-data/{NS_COMMIT}/"
FILES = {
    "coordinates": "data-neurosynth_version-7_coordinates.tsv.gz",
    "metadata": "data-neurosynth_version-7_metadata.tsv.gz",
    "features": "data-neurosynth_version-7_vocab-terms_source-abstract_type-tfidf_features.npz",
    "vocabulary": "data-neurosynth_version-7_vocab-terms_vocabulary.txt",
}
NIMARE_UTILS = "https://raw.githubusercontent.com/neurostuff/NiMARE/main/nimare/utils.py"

# Lancaster et al. 2007, MNI (ICBM) -> Talairach for unspecified software ("icbm_other").
# Its inverse is what NiMARE's tal2mni applies to Neurosynth studies reported in Talairach space.
ICBM_OTHER = np.array(
    [
        [0.9357, 0.0029, -0.0072, -1.0423],
        [-0.0065, 0.9396, -0.0726, -1.3940],
        [0.0103, 0.0752, 0.8967, 3.6475],
        [0.0000, 0.0000, 0.0000, 1.0000],
    ]
)
TFIDF_THRESHOLD = 0.001
BOUNDS = np.array([[-92, 92], [-128, 92], [-74, 110]], dtype=float)
DOWNLOADS: list[dict] = []


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def fetch(url: str, name: str) -> Path:
    dest = CACHE / name
    if not dest.exists():
        dest.parent.mkdir(parents=True, exist_ok=True)
        for attempt in range(6):
            try:
                response = requests.get(url, timeout=300)
                response.raise_for_status()
                dest.write_bytes(response.content)
                break
            except requests.RequestException as error:
                print(f"  retry {attempt + 1}: {error}", flush=True)
                time.sleep(10 * (attempt + 1))
        else:
            raise RuntimeError(f"cannot fetch {url}")
    raw = dest.read_bytes()
    DOWNLOADS.append({"url": url, "file": dest.name, "sha256": sha256(raw), "bytes": len(raw)})
    return dest


def check_lancaster_matrix() -> str:
    """Compare the hard-coded matrix with NiMARE's source so a transcription slip cannot ship."""
    try:
        source = requests.get(NIMARE_UTILS, timeout=60).text
    except requests.RequestException as error:
        return f"not checked ({error.__class__.__name__})"
    body = source[source.index("def tal2mni"):]
    block = body[body.index("icbm_other"):]
    numbers = [float(v) for v in re.findall(r"-?\d+\.\d+", block[: block.index("]\n    )")])]
    if len(numbers) < 16 or not np.allclose(np.array(numbers[:16]).reshape(4, 4), ICBM_OTHER):
        raise SystemExit("Lancaster matrix differs from NiMARE's tal2mni; refusing to continue")
    return "matches NiMARE tal2mni"


def write_gz(name: str, raw: bytes) -> dict:
    packed = gzip.compress(raw, compresslevel=9, mtime=0)
    (OUT / name).write_bytes(packed)
    return {"file": f"v5/lit/{name}", "bytes": len(packed), "rawBytes": len(raw), "sha256": sha256(raw)}


def classify_terms(vocabulary: list[str]) -> list[str]:
    """concept (hand-picked cognitive and perceptual terms), clinical, anatomy or other."""
    rules = json.loads((Path(__file__).parent / "term_kinds.json").read_text(encoding="utf-8"))
    concept = set(rules["concept_terms"])
    clinical = set(rules["clinical_tokens"])
    anatomy = set(rules["anatomy_tokens"])
    anatomy_terms = set(rules["anatomy_terms"])
    kinds = []
    for term in vocabulary:
        words = term.split()
        if term in concept:
            kinds.append("concept")
        elif any(word in clinical for word in words):
            kinds.append("clinical")
        elif term in anatomy_terms or any(word in anatomy for word in words):
            kinds.append("anatomy")
        else:
            kinds.append("other")
    return kinds


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    paths = {key: fetch(NS + name, name) for key, name in FILES.items()}
    if "--download-only" in sys.argv:
        print("downloaded", {key: path.stat().st_size for key, path in paths.items()})
        return
    lancaster = check_lancaster_matrix()
    print("Lancaster transform:", lancaster, flush=True)

    metadata = pd.read_table(paths["metadata"])
    coordinates = pd.read_table(paths["coordinates"])
    features = sparse.load_npz(paths["features"]).tocsr()
    vocabulary = paths["vocabulary"].read_text(encoding="utf-8").split("\n")
    vocabulary = [term for term in vocabulary if term]
    if features.shape != (len(metadata), len(vocabulary)):
        raise SystemExit(f"feature matrix {features.shape} does not match {len(metadata)} studies x {len(vocabulary)} terms")
    print(f"studies {len(metadata)} · peaks {len(coordinates)} · terms {len(vocabulary)}", flush=True)

    study_index = {int(pmid): row for row, pmid in enumerate(metadata["id"])}
    spaces = metadata["space"].fillna("UNKNOWN").astype(str).str.upper().to_numpy()
    rows = coordinates["id"].map(study_index)
    if rows.isna().any():
        raise SystemExit("coordinates reference studies missing from the metadata file")
    rows = rows.to_numpy(dtype=np.int64)
    xyz = coordinates[["x", "y", "z"]].to_numpy(dtype=float)

    talairach = spaces[rows] == "TAL"
    homogeneous = np.c_[xyz[talairach], np.ones(int(talairach.sum()))]
    xyz[talairach] = (homogeneous @ np.linalg.inv(ICBM_OTHER).T)[:, :3]

    inside = np.all((xyz >= BOUNDS[:, 0]) & (xyz <= BOUNDS[:, 1]), axis=1) & np.isfinite(xyz).all(axis=1)
    dropped = int((~inside).sum())
    rows, xyz = rows[inside], xyz[inside]
    order = np.argsort(rows, kind="stable")
    rows, xyz = rows[order], xyz[order]
    counts = np.bincount(rows, minlength=len(metadata))
    peak_offsets = np.concatenate([[0], np.cumsum(counts)]).astype("<u4")
    peaks = np.rint(xyz * 10).astype("<i2")

    present = features > TFIDF_THRESHOLD
    present.eliminate_zeros()
    present = present.tocsr()
    present.sort_indices()
    term_counts = np.asarray(present.sum(axis=0)).ravel().astype(int)
    kinds = classify_terms(vocabulary)

    journals = metadata["journal"].fillna("").astype(str)
    journal_names = sorted(set(journals))
    journal_index = {name: i for i, name in enumerate(journal_names)}
    studies = {
        "pmid": [int(v) for v in metadata["id"]],
        "doi": ["" if pd.isna(v) else str(v) for v in metadata["doi"]],
        "year": [0 if pd.isna(v) else int(v) for v in metadata["year"]],
        "journals": journal_names,
        "journal": [journal_index[v] for v in journals],
        "title": ["" if pd.isna(v) else str(v).strip() for v in metadata["title"]],
        "authors": ["" if pd.isna(v) else str(v).strip() for v in metadata["authors"]],
        "space": ["MTU".index({"MNI": "M", "TAL": "T"}.get(v, "U")) for v in spaces],
        "peaks": [int(v) for v in counts],
    }
    terms = [{"t": term, "n": int(n), "k": kind} for term, n, kind in zip(vocabulary, term_counts, kinds)]

    files = {
        "studies": write_gz("studies.json.gz", json.dumps(studies, ensure_ascii=False, separators=(",", ":")).encode("utf-8")),
        "peaks": write_gz("peaks.bin.gz", peaks.tobytes()),
        "peakOffsets": write_gz("peak-offsets.bin.gz", peak_offsets.tobytes()),
        "terms": write_gz("terms.json.gz", json.dumps(terms, ensure_ascii=False, separators=(",", ":")).encode("utf-8")),
        "studyTermOffsets": write_gz("st-offsets.bin.gz", present.indptr.astype("<u4").tobytes()),
        "studyTerms": write_gz("st-terms.bin.gz", present.indices.astype("<u2").tobytes()),
    }
    kind_counts = {kind: kinds.count(kind) for kind in sorted(set(kinds))}
    index = {
        "schema": "neuroatlas-literature-v5",
        "built": datetime.date.today().isoformat(),
        "source": {
            "name": "Neurosynth",
            "version": 7,
            "url": "https://github.com/neurosynth/neurosynth-data",
            "license": "ODbL-1.0",
            "licenseUrl": "https://opendatacommons.org/licenses/odbl/1-0/",
            "cite": "Yarkoni T, Poldrack RA, Nichols TE, Van Essen DC, Wager TD. Large-scale automated synthesis of human functional neuroimaging data. Nat Methods. 2011;8(8):665–670.",
            "doi": "10.1038/nmeth.1635",
        },
        "space": "MNI152",
        "talairachTransform": {"method": "Lancaster 2007 icbm_other inverse", "check": lancaster},
        "tfidfThreshold": TFIDF_THRESHOLD,
        "studies": len(metadata),
        "peaks": int(len(peaks)),
        "peaksDropped": dropped,
        "studiesWithoutPeaks": int((counts == 0).sum()),
        "terms": len(vocabulary),
        "termKinds": kind_counts,
        "studyTermPairs": int(present.nnz),
        "spaces": {name: int((spaces == name).sum()) for name in sorted(set(spaces))},
        "files": files,
    }
    (OUT / "index.json").write_text(json.dumps(index, ensure_ascii=False, indent=1), encoding="utf-8")
    SOURCES.mkdir(parents=True, exist_ok=True)
    (SOURCES / "literature-downloads.json").write_text(json.dumps(DOWNLOADS, indent=1), encoding="utf-8")
    total = sum(entry["bytes"] for entry in files.values())
    print(json.dumps({k: v for k, v in index.items() if k not in ("files", "source")}, ensure_ascii=False, indent=1))
    print(f"total {total / 1e6:.2f} MB compressed")


if __name__ == "__main__":
    main()
