"""Transfer fsaverage categorical labels to the paired CBIG template.
Run after build_surfaces.mjs. Inputs and their hashes are in cortical-inputs.json.
FSAVERAGE_DIR points at fsaverage, never at participant data.
"""
from pathlib import Path
import gzip
import hashlib
import json
import os

import nibabel as nib
import numpy as np
from scipy.spatial import cKDTree

from build_atlases import write_volume, region_stats, ROOT, OUT, CACHE, SOURCES

FS = Path(os.environ.get("FSAVERAGE_DIR", Path.home() / "mne_data/MNE-fsaverage-data/fsaverage"))
DK = ROOT / "data-sources/dk"
EX = CACHE / "extended"
read = lambda p: json.loads(p.read_text(encoding="utf8"))
meta = read(Path(__file__).with_name("atlas_meta.json"))
registry = read(OUT / "registry.json")
inputs = {}
evidence = {}
expected = {"hcp": 180, "destrieux": 74, "dkt": 31}
dk = {r["src"]: r for r in read(OUT / "atlas/dk.labels.json")[:34]}
destrieux = """额缘回沟 枕下回沟 中央旁小叶及沟 中央下回沟 横额极回沟 前扣带回沟 中前扣带回沟 中后扣带回沟 后扣带回背侧 后扣带回腹侧 楔叶 额下回盖部 额下回眶部 额下回三角部 额中回 额上回 岛长回与岛中央沟 岛短回 枕中回 枕上回 梭状回 舌回 海马旁回 眶回 角回 缘上回 顶上小叶 中央后回 中央前回 楔前叶 直回 胼胝体下回 颞横回 颞上回外侧部 颞极平面 颞平面 颞下回 颞中回 外侧裂前水平支 外侧裂前垂直支 外侧裂后支 枕极 颞极 距状沟 中央沟 扣带沟边缘支 岛环沟前部 岛环沟下部 岛环沟上部 前侧副横沟 后侧副横沟 额下沟 额中沟 额上沟 Jensen中间沟 顶内沟与顶横沟 枕中沟与月状沟 枕上沟与枕横沟 枕前沟 枕颞外侧沟 枕颞内侧沟与舌沟 眶外侧沟 眶内侧沟与嗅沟 H形眶沟 顶枕沟 胼胝体沟 中央后沟 中央前沟下部 中央前沟上部 眶下沟 顶下沟 颞下沟 颞上沟 颞横沟""".split()
assert len(destrieux) == 74

def checked(path, key):
    inputs[key] = hashlib.sha256(path.read_bytes()).hexdigest()
    return str(path)

def surface(path, key):
    return nib.freesurfer.read_geometry(checked(path, key))

def unit(v):
    return v / np.linalg.norm(v, axis=1, keepdims=True)

def binary(name, arr):
    data = arr.tobytes()
    file = "surface/" + name + ".bin.gz"
    blob = gzip.compress(data, compresslevel=9, mtime=0)
    (OUT / file).write_bytes(blob)
    return dict(file="v5/" + file, bytes=len(blob), sha256=hashlib.sha256(data).hexdigest())

orig = nib.load(DK / "mri/orig.mgz")
transform = orig.affine @ np.linalg.inv(orig.header.get_vox2ras_tkr())
mask = nib.as_closest_canonical(nib.load(DK / "mri/aparc+aseg_182x218x182.nii.gz"))
parc = np.asarray(mask.dataobj)
volumes = {a: np.zeros(parc.shape, dtype=np.uint16) for a in expected}
labels = {a: [] for a in expected}
vertices = {a: [] for a in expected}
inflation = []
for side, (h, name, en, zh) in enumerate([("lh", "left", "Left", "左"), ("rh", "right", "Right", "右")]):
    fs_sphere, _ = surface(FS / f"surf/{h}.sphere.reg", f"fsaverage/surf/{h}.sphere.reg")
    sphere, faces = surface(EX / f"{h}.sphere.reg", h+".sphere.reg")
    inflated, itri = surface(EX / f"{h}.inflated", h+".inflated")
    pial, ptri = surface(DK / f"surf/{h}.pial", "dk/"+h+".pial")
    white, wtri = surface(DK / f"surf/{h}.white", "dk/"+h+".white")
    assert all(np.array_equal(faces, t) for t in (itri, ptri, wtri))
    dist, index = cKDTree(unit(fs_sphere)).query(unit(sphere))
    assert dist.max() < .04
    legacy = read(ROOT / f"data-sources/legacy-v4/public-data/dk-v2/cortex-{name}.json")
    sample = np.array(legacy["positions"]).reshape(-1, 3)
    offset, pick = cKDTree(nib.affines.apply_affine(transform, pial)).query(sample)
    assert offset.max() < .01 and len(set(pick)) == len(pick)
    # A common display scale only. Pial locations are never overwritten.
    shown = inflated[pick] * .58 + np.array([33 if side else -33, -17, 9])
    inflation.append(np.round(shown * 100).astype("<i2"))
    # Use only ipsilateral cortical ribbon voxels, not empty space or white matter.
    vox = np.nonzero((parc > (side+1)*1000) & (parc < (side+1)*1000+36) & (parc != (side+1)*1000+4))
    world = nib.affines.apply_affine(mask.affine, np.column_stack(vox))
    rays = np.concatenate([nib.affines.apply_affine(transform, white*(1-f)+pial*f) for f in (.1,.3,.5,.7,.9)])
    delta, closest = cKDTree(rays).query(world)
    nearest = closest % len(pial)
    # Independent check against the reconstruction's own DK annotation.
    fsdk = nib.freesurfer.read_annot(checked(FS / f"label/{h}.aparc.annot",f"fsaverage/label/{h}.aparc.annot"))[0]
    native = nib.freesurfer.read_annot(str(DK / f"label/{h}.aparc.annot"))[0]
    keep = native > 0
    agreement = float((fsdk[index][keep] == native[keep]).mean())
    assert agreement > .70, agreement
    evidence[h] = dict(vertices=len(pial),display=len(pick),maxPialErrorMm=float(offset.max()),
                       sphereMaxChord=float(dist.max()),dkTransferAgreement=agreement)
    for atlas, count in expected.items():
        file = {"hcp": h+".HCPMMP1.annot", "destrieux": h+".aparc.a2009s.annot", "dkt": h+".DKTatlas40.annot"}[atlas]
        path = EX / file if atlas == "dkt" else FS / "label" / file
        if atlas == "hcp":
            assert hashlib.md5(path.read_bytes()).hexdigest() == ("46a102b59b2fb1bb4bd62d51bf02e975","75e96b331940227bbcb07c1c791c2463")[side]
        original, _, names = nib.freesurfer.read_annot(checked(path, "fsaverage/label/"+file))
        assert len(original)==len(fs_sphere)
        codes = [v for v in np.unique(original) if v > 0 and names[v] != b"Medial_wall"]
        assert len(codes) == count
        lut = np.zeros(len(names)+1, np.uint16)
        for j, code in enumerate(codes):
            key = names[code].decode()
            if atlas == "dkt":
                ename, cname = dk[key]["name"][5:], dk[key]["zh"][1:]
            elif atlas == "destrieux":
                ename, cname = key.replace("_"," "), destrieux[j]
            else:
                assert key.startswith(("R_" if side else "L_"))
                ename = cname = key[2:].removesuffix("_ROI")
            rid = side*count + j+1
            lut[code] = rid
            labels[atlas].append(dict(id=rid, src=key, sourceIndex=int(code), name=en+" "+ename, zh=zh+cname,
                                      hemi="R" if side else "L"))
        mapped = lut[original[index]]
        # Preserve the source-defined medial boundary on the surface.
        for row in labels[atlas][-count:]:
            if row['src'] in ("L_H_ROI","R_H_ROI"):
                pts = nib.affines.apply_affine(transform, pial[mapped==row['id']])
                point = pts[np.argmin(np.linalg.norm(pts-pts.mean(0),axis=1))]
                row.update(surfaceOnly=True, c=point.round(1).tolist(), n=0, mm3=None)
        dense = mapped[pick]
        assert len(np.unique(dense[dense>0])) == count, (atlas, [row["src"] for row in labels[atlas][-count:] if row["id"] not in dense])
        vertices[atlas].append(dense)
        ribbon = mapped.copy()
        ribbon[~keep] = 0
        volumes[atlas][vox] = np.where(delta <= 2.5, ribbon[nearest], 0)
    print(h, evidence[h],flush=True)

record = SOURCES / "cortical-inputs.json"
if record.exists():
    assert read(record)["sha256"] == inputs, "cortical inputs changed"
else:
    record.write_bytes((json.dumps(dict(sha256=inputs,validation=evidence),indent=2)+"\n").encode())
registry["inflated"] = binary("inflated", np.concatenate(inflation))
items = []
for atlas, volume in volumes.items():
    stats = region_stats(volume, mask.affine)
    for row in labels[atlas]:
        if row.get("surfaceOnly"):
            assert row["id"] not in stats
            continue
        stat = stats[row["id"]]
        assert stat["c"][0] * (1 if row["hemi"]=="R" else -1) >= -2
        row.update({k: stat[k] for k in ("n","c","mm3")})
    vertex = binary(atlas, np.concatenate(vertices[atlas]).astype("<u2"))
    info = write_volume("atlas/"+atlas+".bin.gz", volume, mask.affine)
    label = "atlas/"+atlas+".labels.json"
    (OUT / label).write_text(json.dumps(labels[atlas],ensure_ascii=False,separators=(",",":")),encoding="utf8")
    items.append(dict(id=atlas, **meta[atlas], **info, labels="v5/"+label,count=len(labels[atlas]), vertex=vertex))
    print(atlas,len(labels[atlas]),len(stats),min(v['n'] for v in stats.values()))
existing = [a for a in registry["atlases"] if a["id"] not in expected]
registry["atlases"] = existing[:5]+items+existing[5:]
(OUT/"registry.json").write_bytes(json.dumps(registry, ensure_ascii=False, indent=1).encode())
bundle = {a["id"]:read(OUT.parent / a["labels"]) for a in registry["atlases"]}
(OUT/"labels.json.gz").write_bytes(gzip.compress(json.dumps(bundle, ensure_ascii=False, separators=(",",":")).encode(),mtime=0))
