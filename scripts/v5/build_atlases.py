#!/usr/bin/env python
"""Build the NeuroAtlas v5 atlas library.

Every label volume becomes a gzip-compressed, RAS+ oriented, x-fastest binary
under public/data/v5/atlas/, with one labels file each, and a single
registry.json the app reads at start-up.

    conda run -n mne python scripts/v5/build_atlases.py

Six atlases and the 2 mm template come from the 4.x data kept in
data-sources/legacy-v4/public-data/; the rest are downloaded. Downloads are
cached in data-cache/v5/ (git-ignored), and the URL and checksum of everything
fetched are written to data-sources/v5/downloads.json.

Run scripts/v5/build_surfaces.mjs afterwards: it adds the 3D meshes to the registry.
"""
from __future__ import annotations

import gzip
import hashlib
import json
import re
import sys
import time
import xml.etree.ElementTree as ET
from pathlib import Path

import nibabel as nib
import numpy as np
import requests
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / "public" / "data"
OUT = PUBLIC / "v5"
LEGACY = ROOT / "data-sources" / "legacy-v4" / "public-data"
CACHE = ROOT / "data-cache" / "v5"
SOURCES = ROOT / "data-sources" / "v5"

FSL = "https://ftp.nmr.mgh.harvard.edu/pub/dist/freesurfer/tutorial_packages_centos6/OSX/fsl_501/data/"
CBIG_COMMIT = "634f676630929a71297852d01dd92a287103e861"
CBIG = f"https://raw.githubusercontent.com/ThomasYeoLab/CBIG/{CBIG_COMMIT}/stable_projects/brain_parcellation/"

REF_SHAPE = (91, 109, 91)
REF_AFFINE = np.array([[2, 0, 0, -90], [0, 2, 0, -126], [0, 0, 2, -72], [0, 0, 0, 1]], dtype=float)

DOWNLOADS: list[dict] = []
ZH = json.loads((Path(__file__).parent / "zh_names.json").read_text(encoding="utf-8"))


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def fetch(url: str, name: str | None = None) -> Path:
    dest = CACHE / (name or url.rsplit("/", 1)[-1])
    if not dest.exists():
        dest.parent.mkdir(parents=True, exist_ok=True)
        for attempt in range(10):
            response = requests.get(url, timeout=180)
            if response.status_code == 200:
                dest.write_bytes(response.content)
                break
            if response.status_code in (429, 502, 503):
                wait = 25 * (attempt + 1)
                print(f"  rate limited ({response.status_code}); waiting {wait}s", flush=True)
                time.sleep(wait)
                continue
            response.raise_for_status()
        else:
            raise RuntimeError(f"cannot fetch {url}")
        time.sleep(5)  # the MGH mirror throttles bursts
    raw = dest.read_bytes()
    DOWNLOADS.append({"url": url, "file": dest.name, "sha256": sha256(raw), "bytes": len(raw)})
    return dest


def load_ras(path: Path) -> tuple[np.ndarray, np.ndarray]:
    image = nib.as_closest_canonical(nib.load(str(path)))
    data = np.asanyarray(image.dataobj)
    if data.ndim == 4:
        data = data[..., 0]
    return data, np.asarray(image.affine, dtype=float)


def load_labels_ras(path: Path) -> tuple[np.ndarray, np.ndarray]:
    data, affine = load_ras(path)
    return np.rint(data).astype(np.int32), affine


def assert_reference_grid(aid: str, data: np.ndarray, affine: np.ndarray) -> None:
    if data.shape != REF_SHAPE or not np.allclose(affine, REF_AFFINE, atol=1e-4):
        raise SystemExit(f"{aid}: expected the FSL MNI152 2 mm grid, got {data.shape} {affine.tolist()}")


def write_volume(rel: str, data: np.ndarray, affine: np.ndarray) -> dict:
    dtype = "uint8" if int(data.max()) < 256 else "uint16"
    raw = np.ascontiguousarray(data.astype(dtype)).tobytes(order="F")
    packed = gzip.compress(raw, compresslevel=9, mtime=0)
    target = OUT / rel
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(packed)
    return {
        "file": f"v5/{rel}",
        "dtype": dtype,
        "shape": list(data.shape),
        "affine": [round(float(v), 6) for v in affine.flatten()],
        "bytes": len(packed),
        "sha256": sha256(raw),
    }


def region_stats(data: np.ndarray, affine: np.ndarray) -> dict[int, dict]:
    """Voxel count, hemisphere and an in-region anchor point for every positive label."""
    idx = np.nonzero(data)
    values = data[idx]
    coords = np.stack(idx, axis=1).astype(float)
    world = coords @ affine[:3, :3].T + affine[:3, 3]
    voxel_volume = abs(float(np.linalg.det(affine[:3, :3])))
    order = np.argsort(values, kind="stable")
    values, world = values[order], world[order]
    bounds = np.flatnonzero(np.diff(values)) + 1
    stats = {}
    for part_values, part_world in zip(np.split(values, bounds), np.split(world, bounds)):
        label = int(part_values[0])
        left = part_world[:, 0] < 0
        right = part_world[:, 0] > 0
        n, n_left, n_right = len(part_world), int(left.sum()), int(right.sum())
        if n_left >= 0.9 * n:
            hemi, side = "L", part_world[left]
        elif n_right >= 0.9 * n:
            hemi, side = "R", part_world[right]
        else:
            hemi, side = "B", part_world[left] if n_left >= n_right else part_world[right]
        centre = side.mean(axis=0)
        anchor = side[np.argmin(((side - centre) ** 2).sum(axis=1))]
        stats[label] = {
            "n": n,
            "mm3": round(n * voxel_volume),
            "hemi": hemi,
            "c": [round(float(v), 1) for v in anchor],
        }
    return stats


def fsl_xml_labels(path: Path) -> dict[int, str]:
    root = ET.parse(path).getroot()
    return {int(node.attrib["index"]) + 1: (node.text or "").strip() for node in root.iter("label")}


def lut_rows(path: Path) -> list[tuple[int, str, list[int]]]:
    rows = []
    for line in path.read_text(encoding="utf-8").splitlines():
        parts = line.split()
        if len(parts) >= 5 and parts[0].isdigit() and int(parts[0]) > 0:
            rows.append((int(parts[0]), parts[1], [int(parts[2]), int(parts[3]), int(parts[4])]))
    return rows


# ---------------------------------------------------------------------------
# Chinese names
# ---------------------------------------------------------------------------

SIDE_ZH = {"L": "左", "R": "右", "B": ""}


def zh_side(base: str | None, hemi: str) -> str | None:
    if not base:
        return None
    return f"{SIDE_ZH[hemi]}{base}" if hemi in ("L", "R") else base


def zh_lookup(table: str, name: str) -> str | None:
    return ZH.get(table, {}).get(name)


def zh_aal(name: str) -> str | None:
    match = re.match(r"^(.*?)(?:_(L|R))?$", name)
    base, side = match.group(1), match.group(2)
    zh = ZH["aal"].get(base)
    if not zh:
        return None
    return f"{SIDE_ZH[side]}{zh}" if side else zh


def zh_juelich(name: str) -> str | None:
    match = re.match(r"^(GM|WM)\s+(.*?)(?:\s+(L|R))?$", name)
    if not match:
        return None
    base, side = match.group(2).strip(), match.group(3)
    zh = ZH["juelich"].get(base)
    if not zh:
        return None
    return f"{SIDE_ZH[side]}{zh}" if side else zh


def zh_jhu_label(name: str) -> str | None:
    side = "R" if re.search(r"\bR$| R\b|Right", name) else "L" if re.search(r"\bL$| L\b|Left", name) else None
    base = re.sub(r"\s+(R|L)$", "", name).strip()
    zh = ZH["jhu_labels"].get(base)
    if not zh:
        return None
    return f"{SIDE_ZH[side]}{zh}" if side else zh


def zh_sided_en(table: str, name: str) -> str | None:
    """Names written as 'Left X', 'Right X', 'X L', 'X R' or plain 'X'."""
    side = None
    base = name
    for pattern, hemi in ((r"^Left\s+", "L"), (r"^Right\s+", "R"), (r"\s+L$", "L"), (r"\s+R$", "R")):
        if re.search(pattern, base):
            base, side = re.sub(pattern, "", base), hemi
            break
    zh = ZH.get(table, {}).get(base.strip())
    if not zh:
        return None
    return f"{SIDE_ZH[side]}{zh}" if side else zh


NETWORK_ORDER_7 = ["Vis", "SomMot", "DorsAttn", "SalVentAttn", "Limbic", "Cont", "Default"]


def schaefer_label(name: str) -> dict:
    # 7Networks_LH_Vis_1, 17Networks_RH_DefaultA_PFCd_3
    parts = name.split("_")
    hemi = "L" if parts[1] == "LH" else "R"
    network = parts[2]
    rest = "_".join(parts[3:])
    zh_network = ZH["networks"].get(network, network)
    return {
        "name": f"{network} {rest.replace('_', ' ')} ({hemi})",
        "zh": f"{SIDE_ZH[hemi]}{zh_network} {rest.replace('_', ' ')}",
        "src": name,
        "grp": network,
    }


# ---------------------------------------------------------------------------
# Atlas builders
# ---------------------------------------------------------------------------

ATLASES: list[dict] = []
ALL_LABELS: dict[str, list] = {}


def register(aid: str, meta: dict, data: np.ndarray, affine: np.ndarray, labels: dict[int, dict]) -> None:
    stats = region_stats(data, affine)
    rows = []
    for label_id in sorted(stats):
        info = labels.get(label_id)
        if info is None:
            raise SystemExit(f"{aid}: voxel value {label_id} has no label")
        row = {"id": label_id, **{k: v for k, v in info.items() if v not in (None, "")}}
        row.setdefault("hemi", stats[label_id]["hemi"])
        row.update({"n": stats[label_id]["n"], "mm3": stats[label_id]["mm3"], "c": stats[label_id]["c"]})
        rows.append(row)
    missing = sorted(set(labels) - set(stats))
    volume = write_volume(f"atlas/{aid}.bin.gz", data, affine)
    (OUT / "atlas" / f"{aid}.labels.json").write_text(
        json.dumps(rows, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    zh_count = sum(1 for row in rows if row.get("zh"))
    ATLASES.append({"id": aid, **meta, **volume, "labels": f"v5/atlas/{aid}.labels.json", "count": len(rows)})
    ALL_LABELS[aid] = rows
    note = f"  (labels without voxels dropped: {missing})" if missing else ""
    print(f"{aid:16s} {len(rows):4d} regions  {volume['bytes'] / 1024:7.1f} KB  zh {zh_count}/{len(rows)}{note}", flush=True)


def legacy_volume(entry: dict) -> tuple[np.ndarray, np.ndarray]:
    shape = tuple(entry["shape"])
    raw = np.frombuffer((LEGACY / entry["data"]).read_bytes(), dtype=entry["dtype"])
    data = raw.reshape(shape, order="F").astype(np.int32)
    affine = np.array(entry["affine"], dtype=float).reshape(4, 4)
    return data, affine


def build_legacy(manifest: dict) -> None:
    atlases = manifest["atlases"]

    data, affine = legacy_volume(atlases["dk"])
    labels = {
        row["id"]: {"name": row["name"], "zh": row.get("zh"), "hemi": row["hemisphere"], "src": row.get("sourceName"),
                    "concept": row.get("structureId")}
        for row in atlases["dk"]["labels"]
    }
    register("dk", META["dk"], data, affine, labels)

    data, affine = legacy_volume(atlases["ho"])
    keep = {}
    for row in atlases["ho"]["labels"]:
        if re.search(r"Cerebral (White Matter|Cortex)", row["name"]):
            data[data == row["id"]] = 0  # whole-tissue masks would paint over every other layer
            continue
        name = row["name"].replace("Ventrical", "Ventricle")
        keep[row["id"]] = {"name": name, "zh": zh_sided_en("ho_sub", name)}
    register("ho-sub", META["ho-sub"], data, affine, keep)

    for aid, source in (("aal3", "aal3-registered"), ("aal", "aal-registered")):
        data, affine = legacy_volume(atlases[source])
        labels = {row["id"]: {"name": row["name"], "zh": zh_aal(row["name"])} for row in atlases[source]["labels"]}
        register(aid, META[aid], data, affine, labels)

    data, affine = legacy_volume(atlases["jhu"])
    labels = {row["id"]: {"name": row["name"], "zh": zh_jhu_label(row["name"])} for row in atlases["jhu"]["labels"] if row["id"] > 0}
    register("jhu-labels", META["jhu-labels"], data, affine, labels)

    data, affine = legacy_volume(atlases["ba"])
    labels = {row["id"]: {"name": f"Brodmann area {row['ba']}", "zh": f"布罗德曼 {row['ba']} 区", "abbr": f"BA{row['ba']}"}
              for row in atlases["ba"]["labels"]}
    register("brodmann", META["brodmann"], data, affine, labels)


def build_fsl() -> None:
    # Harvard-Oxford cortical: the 5.0.1 release is not lateralised; split at the midline.
    data, affine = load_labels_ras(fetch(FSL + "atlases/HarvardOxford/HarvardOxford-cort-maxprob-thr25-2mm.nii.gz"))
    assert_reference_grid("ho-cort", data, affine)
    names = fsl_xml_labels(fetch(FSL + "atlases/HarvardOxford-Cortical.xml"))
    count = max(names)
    world_x = (np.arange(data.shape[0]) * affine[0, 0] + affine[0, 3])[:, None, None]
    split = np.where((data > 0) & (world_x > 0), data + count, data)
    labels = {}
    for label_id, name in names.items():
        zh = zh_lookup("ho_cort", name)
        labels[label_id] = {"name": f"Left {name}", "zh": zh_side(zh, "L"), "hemi": "L"}
        labels[label_id + count] = {"name": f"Right {name}", "zh": zh_side(zh, "R"), "hemi": "R"}
    register("ho-cort", META["ho-cort"], split, affine, labels)

    simple = (
        ("juelich", "atlases/Juelich/Juelich-maxprob-thr25-2mm.nii.gz", "atlases/Juelich.xml", zh_juelich, None),
        ("cerebellum", "atlases/Cerebellum/Cerebellum-MNIfnirt-maxprob-thr25-2mm.nii.gz", "atlases/Cerebellum_MNIfnirt.xml",
         lambda name: zh_sided_en("cerebellum", name), lambda name: name if name.startswith("Vermis") else f"{name} lobule".replace("Crus I lobule", "Crus I").replace("Crus II lobule", "Crus II")),
        ("thalamus", "atlases/Thalamus/Thalamus-maxprob-thr25-2mm.nii.gz", "atlases/Thalamus.xml",
         lambda name: zh_lookup("thalamus", name), lambda name: f"Thalamus, {name.lower()} projection zone"),
        ("striatum", "atlases/Striatum/striatum-con-label-thr25-7sub-2mm.nii.gz", "atlases/Striatum-Connectivity-7sub.xml",
         lambda name: zh_lookup("striatum", name), lambda name: f"Striatum, {name.lower().replace('-', ' ')} zone"),
        ("jhu-tracts", "atlases/JHU/JHU-ICBM-tracts-maxprob-thr25-2mm.nii.gz", "atlases/JHU-tracts.xml",
         lambda name: zh_sided_en("jhu_tracts", name), None),
        ("mni-lobes", "atlases/MNI/MNI-maxprob-thr25-2mm.nii.gz", "atlases/MNI.xml", lambda name: zh_lookup("mni", name), None),
    )
    for aid, volume_path, xml_path, translate, rename in simple:
        data, affine = load_labels_ras(fetch(FSL + volume_path))
        assert_reference_grid(aid, data, affine)
        names = fsl_xml_labels(fetch(FSL + xml_path))
        labels = {label_id: {"name": rename(name) if rename else name, "zh": translate(name)} for label_id, name in names.items()}
        register(aid, META[aid], data, affine, labels)


def build_cbig() -> None:
    base = CBIG + "Schaefer2018_LocalGlobal/Parcellations/MNI/"
    for parcels in (100, 200, 400):
        for networks in (7, 17):
            stem = f"Schaefer2018_{parcels}Parcels_{networks}Networks_order"
            data, affine = load_labels_ras(fetch(f"{base}{stem}_FSLMNI152_2mm.nii.gz"))
            aid = f"schaefer{parcels}-{networks}"
            assert_reference_grid(aid, data, affine)
            labels = {}
            for label_id, name, rgb in lut_rows(fetch(f"{base}freeview_lut/{stem}.txt")):
                labels[label_id] = {**schaefer_label(name), "rgb": rgb, "hemi": "L" if "_LH_" in name else "R"}
            meta = {**META["schaefer"], "name": {"en": f"Schaefer {parcels} parcels ({networks} networks)",
                                                 "zh": f"Schaefer {parcels} 分区（{networks} 网络）"},
                    "short": f"Schaefer {parcels}/{networks}", "family": "schaefer"}
            register(aid, meta, data, affine, labels)

    base = CBIG + "Yeo2011_fcMRI_clustering/1000subjects_reference/Yeo_JNeurophysiol11_SplitLabels/MNI152/"
    for networks in (7, 17):
        aid = f"yeo{networks}"
        data, affine = load_labels_ras(fetch(f"{base}Yeo2011_{networks}Networks_N1000.split_components.FSL_MNI152_2mm.nii.gz"))
        assert_reference_grid(aid, data, affine)
        order: list[str] = []
        colours: dict[str, list[int]] = {}
        component_network: dict[int, str] = {}
        for label_id, name, rgb in lut_rows(fetch(f"{base}{networks}Networks_ColorLUT_freeview.txt")):
            network = name.split("_")[2]
            component_network[label_id] = network
            if network not in colours:
                order.append(network)
                colours[network] = rgb
        if networks == 7:
            order = NETWORK_ORDER_7
        merged = np.zeros_like(data)
        for component, network in component_network.items():
            merged[data == component] = order.index(network) + 1
        labels = {}
        for index, network in enumerate(order, start=1):
            labels[index] = {"name": ZH["networks_en"].get(network, network), "zh": ZH["networks"].get(network, network),
                             "abbr": network, "rgb": colours[network], "hemi": "B", "grp": network}
        register(aid, META[aid], merged, affine, labels)


def build_template(manifest: dict) -> dict:
    data, affine = load_ras(fetch(FSL + "standard/MNI152_T1_1mm_brain.nii.gz"))
    data = data.astype(np.float32)
    upper = np.percentile(data[data > 0], 99.6)
    scaled = np.clip(data / upper, 0, 1)
    scaled = np.where(data > 0, np.maximum(np.rint(scaled * 255), 1), 0).astype(np.uint8)
    template = write_volume("template/t1-1mm.bin.gz", scaled, affine)

    legacy = manifest["template"]
    two_mm = np.frombuffer((LEGACY / legacy["data"]).read_bytes(), dtype="uint8").reshape(REF_SHAPE, order="F")
    mask = ndimage.binary_dilation(two_mm > 0, iterations=1).astype(np.uint8)
    brain_mask = write_volume("template/brain-mask-2mm.bin.gz", mask, REF_AFFINE)
    print(f"template t1-1mm {template['bytes'] / 1024:.0f} KB · brain mask {int(mask.sum())} voxels", flush=True)
    return {
        "t1": {**template, "name": "FSL MNI152 T1 1 mm (brain)", "space": "MNI152NLin6Asym"},
        "brainMask": {**brain_mask, "voxels": int(mask.sum())},
    }


META = json.loads((Path(__file__).parent / "atlas_meta.json").read_text(encoding="utf-8"))


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = json.loads((LEGACY / "manifest.json").read_text(encoding="utf-8"))
    build_legacy(manifest)
    build_cbig()
    build_fsl()
    template = build_template(manifest)

    order = META["_order"]
    ATLASES.sort(key=lambda atlas: order.index(atlas["id"]))
    registry = {
        "schema": "neuroatlas-registry-v5",
        "space": "MNI152NLin6Asym",
        "referenceGrid": {"shape": list(REF_SHAPE), "affine": [float(v) for v in REF_AFFINE.flatten()]},
        "template": template,
        "atlases": ATLASES,
    }
    (OUT / "registry.json").write_text(json.dumps(registry, ensure_ascii=False, indent=1), encoding="utf-8")
    # Every label table in one file, so the app starts with two requests instead of twenty-two.
    bundle = json.dumps({atlas["id"]: ALL_LABELS[atlas["id"]] for atlas in ATLASES}, ensure_ascii=False, separators=(",", ":"))
    (OUT / "labels.json.gz").write_bytes(gzip.compress(bundle.encode("utf-8"), compresslevel=9, mtime=0))
    SOURCES.mkdir(parents=True, exist_ok=True)
    (SOURCES / "downloads.json").write_text(json.dumps(DOWNLOADS, indent=1), encoding="utf-8")
    total = sum(atlas["bytes"] for atlas in ATLASES)
    print(f"\n{len(ATLASES)} atlases · {sum(a['count'] for a in ATLASES)} regions · {total / 1024:.0f} KB compressed")


if __name__ == "__main__":
    sys.exit(main())
