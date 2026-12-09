# NeuroAtlas

[中文](README.md)

Stack 21 human brain atlases on one brain. Click anywhere and NeuroAtlas answers three questions:

- **What is this place called?** The label at that coordinate in every atlas, side by side.
- **What does it do?** The function terms that appear more often in studies reporting coordinates here than in the rest of the literature.
- **Who reported it?** The papers with coordinates here, plus curated evidence tagged by method (fMRI, MEG, EEG, intracranial, single-unit, lesion and more).

It works in the other direction too: open a paper to see which regions its coordinates fall in, or a function term to see its whole-brain association map.

Everything runs in the browser. There are no accounts and no server, and an image you import never leaves your machine.

## What you can do

| | |
|---|---|
| Stack atlases | Any number of atlases as layers, each with its own opacity, fill or outline, and position in the stack. The 3D cortex and three slice views stay in step. |
| Compare across atlases | One click lists the label at that point in every atlas. The Across atlases tab gives the share and Dice of an ROI against regions of the other atlases. |
| Decode function | Any ROI (an atlas region, a sphere, a mask you imported) gets its associated function terms computed on the spot. |
| ROI ↔ literature | From ROI to papers, paper to coordinates, term to brain map and papers; each links to the others. |
| Bring your own | Import a NIfTI label image or mask and it becomes a queryable atlas; import a statistical map and it becomes a thresholded layer. |
| Compare and export | Pin up to 8 ROIs for pairwise Dice. Export an ROI as NIfTI, a paper list as CSV, the 3D view as PNG. |
| Share | Layers, selection and view live in the URL; copy the link to share exactly what you see. |
| Language and theme | Chinese and English; a morning (light) and an evening (dark) theme after Monet. |

## Data

- **Atlases** (all in MNI152NLin6Asym space): Desikan–Killiany, Harvard–Oxford cortical and subcortical, AAL, AAL3, MNI lobes, cerebellar lobules, Jülich cytoarchitectonic, Brodmann (Talairach), Yeo 7/17 networks, Schaefer 100/200/400 (7/17 networks), Oxford thalamus, Oxford–GSK–Imanova striatum, JHU white-matter labels and tracts. Citation, source and licence for each are in the in-app atlas library.
- **Literature**: Neurosynth v7, 14,371 studies and 507,714 coordinates, ODbL 1.0. Talairach coordinates are moved to MNI with the Lancaster transform.
- **Curated**: 82 region entries and 73 method-tagged paper records in `data-sources/curated-v4/`.

Methods and limits are described in the app under Data and methods.

## Develop

Requires Node.js 22 or newer.

```bash
npm ci
npm run dev        # http://127.0.0.1:5190
npm test           # unit tests
npm run build      # writes dist/, deployable to any static host
npm run test:e2e   # browser tests against the production build
```

## Rebuild the data

The built data are already in `public/data/v5/`; day-to-day development does not need this. Rebuilding needs a conda environment with numpy, scipy, pandas and nibabel (here: `mne`).

```bash
npm run data:atlases      # download and convert atlases, pack the cortical surfaces
npm run data:literature   # download Neurosynth and build the literature database
npm run data:curated      # export the curated content
```

Downloads are cached in `data-cache/` (not committed). The URL and checksum of every downloaded file are recorded in `data-sources/v5/`.

## Layout

```
src/app      state, routing (URL), copy
src/data     asset loading, atlas registry
src/engine   grids and affines, ROIs, statistics, surface meshing, literature worker
src/stage    3D scene and shader, slice compositor
src/panels   layers, inspector, search, atlas library
scripts/v5   data pipeline
```

Documents for the 4.x versions remain in `docs/` and describe the previous interface.

## Licence

Code is MIT-licensed (see `LICENSE-MIT`). Atlas and literature data carry their own licences; see the in-app notes and `public/data/licenses/`. Cite the original publications of the atlases and of Neurosynth when you use results.
