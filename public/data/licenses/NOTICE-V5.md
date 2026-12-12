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

## Registered cortical surfaces

The pial, inflated and registered-sphere meshes are paired files from the
[CBIG template](https://github.com/ThomasYeoLab/CBIG/tree/634f676630929a71297852d01dd92a287103e861/data/templates/volume/FSL_MNI152_FS4.5.0/surf).
CBIG-MIT.txt and FreeSurfer-Part-B-NOTICE.txt apply. For both lh and rh,
place *.inflated and *.sphere.reg under data-cache/v5/extended. Use the
fsaverage directory supplied by MNE's fetch_fsaverage for the source spheres,
aparc and aparc.a2009s annotations. Destrieux et al. 2010,
https://doi.org/10.1016/j.neuroimage.2010.06.010 . For DKT use the two
[DKTatlas40 annotations](https://bigbrain-ftp.loris.ca/bigbrain-ftp/BigBrainRelease.2015/Surface_Parcellations/fsaverage/DKT/)
in the same extended cache. Klein & Tourville 2012, https://doi.org/10.3389/fnins.2012.00171 .
Retain the MGH Part B notice and FreeSurfer Software License.

HCP-MMP1.0 derives from Glasser et al. 2016,
https://doi.org/10.1038/nature18933 and the fsaverage projection by Kathryn
Mills, https://doi.org/10.6084/m9.figshare.3498446.v2 . Obtain the uncombined
fsaverage HCPMMP1 annotations under the applicable terms using
[MNE](https://mne.tools/stable/generated/mne.datasets.fetch_hcp_mmp_parcellation.html).
The derived HCP labels and projected volumes remain subject to the WU-Minn
HCP Open Access Data Use Terms in [HCP-TERMS.txt](HCP-TERMS.txt).
Data were provided in part by the Human Connectome Project, WU-Minn Consortium
(Principal Investigators: David Van Essen and Kamil Ugurbil; 1U54MH091657)
funded by the 16 NIH Institutes and Centers that support the NIH Blueprint for
Neuroscience Research; and by the McDonnell Center for Systems Neuroscience
at Washington University.

See data-sources/v5/cortical-inputs.json for the input hashes. Annotation
values were mapped to the registered sphere using nearest neighbours. Native
vertex indices select display labels. Volumes are approximate project-specific
projections within the ipsilateral template ribbon. Both H labels lack a
ribbon representation and are supplied as surfaces only.

## Open table selection

data-sources/v5/recent.json contains author credits, identifiers and selected
MNI result rows from open papers retrieved through Europe PMC. Each record
links to its DOI and original PMC table, and specifies the article licence.
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) where indicated.
Coordinate signs and whitespace have been normalized and reading topics added.
The selected results are separate from the Neurosynth database.

## First-view files

`v5/start/shells.bin.gz` is a lossless re-encoding of the four surface
meshes under their respective terms above. The opening T1 planes use
unmodified intensities sampled from the same FSL template. The per-atlas
summary tables in `v5/start/` are derived from Neurosynth v7 under ODbL
1.0 and the respective atlas data. They retain the same paper-level
counts, eligibility criteria, label identities and source attributions.
The build procedure and input hashes are distributed with this release.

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
