# Data in NeuroAtlas 5

Everything under `public/data/v5/` is derived from the public sources below by
the scripts in `scripts/v5/`. The licences of the sources continue to apply to
the derived files. Code in this repository is MIT-licensed; that grant does not
relicense any of this data.

## Template and surfaces

| Data | Source | Terms |
|---|---|---|
| `template/t1-1mm.bin.gz`, `template/brain-mask-2mm.bin.gz` | FSL MNI152 T1 (MNI152NLin6Asym), as distributed with FSL 5.0.1 | MNI/ICBM template terms; see `MNI152NLin6Asym-template-license-metadata.json` and `FSL-License-current.txt` |
| `surface/pial-*.bin.gz` | FreeSurfer reconstruction of the FSL MNI152 template, CBIG repository | MIT (`CBIG-MIT.txt`); FreeSurfer attribution in `FreeSurfer-Part-B-NOTICE.txt` |
| `surface/cerebellum.bin.gz`, `surface/brainstem.bin.gz` | Meshed from FSL atlas labels | FSL atlas terms |

## Atlases

The licence, citation and source of each atlas are recorded in
`public/data/v5/registry.json` and shown in the app's atlas library. In summary:

- **MIT (CBIG distribution):** Desikan–Killiany, Yeo 7 and 17 networks, Schaefer 2018 (six variants).
- **GNU GPL:** AAL, AAL3 (registered to MNI152NLin6Asym for this project).
- **FSL atlas terms** (non-commercial conditions apply; see `FSL-License-current.txt`):
  Harvard–Oxford cortical and subcortical, Jülich, Talairach Brodmann labels,
  MNI structural, cerebellar lobules, Oxford thalamic connectivity,
  Oxford–GSK–Imanova striatal connectivity, JHU white-matter labels and tracts.

The atlases added in version 5 (Harvard–Oxford cortical, full Jülich, MNI
structural, cerebellum, thalamus, striatum, JHU tracts) are taken from the same
FSL 5.0.1 distribution that earlier versions already used for the
Harvard–Oxford subcortical, JHU label and Talairach atlases, under the same terms.

## Literature

`lit/` is a reshaped copy of Neurosynth version 7
(https://github.com/neurosynth/neurosynth-data), released under the Open
Database License 1.0 (https://opendatacommons.org/licenses/odbl/1-0/). As a
derived database it is offered under the same licence. Cite: Yarkoni T,
Poldrack RA, Nichols TE, Van Essen DC, Wager TD. Large-scale automated synthesis
of human functional neuroimaging data. Nat Methods. 2011;8(8):665-670.

## Curated content

`curated.json.gz` is exported from `data-sources/curated-v4/`, the editorial
content written for NeuroAtlas 4.x.
