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
| `surface/cerebellum.bin.gz`, `surface/brainstem.bin.gz` | Meshed from cerebellar and Harvard–Oxford labels | CC BY-SA 4.0 |

## Atlases

The licence, citation and source of each atlas are recorded in
`public/data/v5/registry.json` and shown in the app's atlas library. In summary:

- **MIT (CBIG distribution):** Desikan–Killiany, Yeo 7 and 17 networks, Schaefer 2018 (six variants).
- **GNU GPL:** AAL, AAL3 (registered to MNI152NLin6Asym for this project).
- **CC BY-SA 4.0:** Harvard–Oxford (Harvard Center for Morphometric Analysis)
  cortical and subcortical atlases and cerebellar lobules (J. Diedrichsen).
  Labels are reoriented, packed and translated. Derived surfaces are meshed
  for display. See CC-BY-SA-4.0.txt and the source and citation per atlas.
- **FSL terms:** Jülich, Oxford thalamic connectivity, Oxford–GSK–Imanova
  striatal connectivity and JHU labels and tracts. Retain the main FSL terms
  for Talairach and MNI structural labels distributed in the FSL collection.
  Distribution of these assets is for non-commercial use without financial
  return. See FSL-License-current.txt and FSL-License-bundled-5.0.1.txt.
  The application code licence does not replace those conditions.

Source: https://fsl.fmrib.ox.ac.uk/fsl/docs/license.html . See also
https://fsl.fmrib.ox.ac.uk/fsl/docs/other/datasets.html . The original
distribution is FSL 5.0.1. Source mappings, hashes and transformations
are recorded in data-sources/v5/ and scripts/v5/.

## Literature

`lit/` is a reshaped copy of Neurosynth version 7
(https://github.com/neurosynth/neurosynth-data), released under the Open
Database License 1.0 (https://opendatacommons.org/licenses/odbl/1-0/). As a
derived database it is offered under the same licence. Cite: Yarkoni T,
Poldrack RA, Nichols TE, Van Essen DC, Wager TD. Large-scale automated synthesis
of human functional neuroimaging data. Nat Methods. 2011;8(8):665-670.

## Curated content

The curated library combines the original NeuroAtlas 4.x collection with
bilingual editorial summaries and bibliographic records in
`data-sources/v5/reading.json`. Sources are linked through DOI and PubMed.
The summaries are based on public abstracts. No new coordinates are implied.

Whole-paper citation counts are a dated snapshot of Europe PMC MED metadata.
The source archive includes the numeric counts and a DOI crosswalk in
`data-sources/v5/citations.json`. Counts reflect coverage at the time of retrieval.
[Europe PMC REST API](https://europepmc.org/RestfulWebService)
and [citation provenance](https://blog.europepmc.org/2018/02/why-every-researcher-should-care-about-open-citations.html).
