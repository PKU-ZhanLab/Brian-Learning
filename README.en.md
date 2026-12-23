# NeuroAtlas 5.5

[Open the atlas](https://pku-zhanlab.github.io/Brian-Learning/?lang=en) · [中文](README.md) · [User guide](docs/GUIDE_V5.md) · [Methods and release checks](docs/RELEASE_V5.md)

A bilingual, browser-based brain atlas for neuroscience and medical education. Pick a brain region to read about its anatomy, follow the evidence to a paper, inspect its reported peaks, or compare two atlas definitions on a common grid.

[Explore separated regions](https://pku-zhanlab.github.io/Brian-Learning/?lang=en#c=-38,-22,56&l=aal3~f~85&a=aal3&f=r~aal3~1&parts=aal3~65) · [Inspect HCP medial surfaces](https://pku-zhanlab.github.io/Brian-Learning/?lang=en#c=-2.5,7,67&l=hcp~f~85&a=hcp&f=r~hcp~26&medial=1&inflated=1)

![AAL3 with two regions hidden and spacing set to 65%](docs/images/roi-parts.png)

The first view uses losslessly encoded surfaces, three exact planes of the 1 mm template and precomputed regional associations. Moving the cursor loads the full template. Paper searches, term maps and custom masks load the full literature engine on demand. The verified asset cache contains only public files.

## Get started

**Where is the PFC in this paper?** [Open the prefrontal cortex guide](https://pku-zhanlab.github.io/Brian-Learning/?lang=en&concept=PFC), choose a subdivision, filter by atlas and hemisphere, then inspect a parcel. The 73 bilingual entries distinguish atlas labels, anatomical landmarks, functional localizers and network assignments. Try FFA, M1, ACC or DMN.

Copy a guide link to preserve the language, atlas and side. Switch between paired labels from the region panel. You can also paste a PubMed URL, a DOI or `MNI (−27, 43, 26)` in search.

Choose **ROI parts** to hide obstructing regions one at a time. Use **Explode** to separate the parts. Turn off **Hide by tap** to select a region at its original coordinates. Select a target atlas in the overlap tab to export the full crosswalk.

Open **Papers** on a region to filter by function. Search for “face review” or “working memory review”, or open **Learn → Compare papers → Start with a review** to explore twelve guides. Citation counts come from a dated Europe PMC snapshot. The Neurosynth corpus covers 1997–2018.

Use **Medial view** to inspect both cortical surfaces. Picking still uses the original MNI coordinates. The cerebellum is hidden by default for cortical-only atlases. Use **Cerebellum** to override that choice.

Start with **Learn**. Each of the six chapters pairs a guided exploration with a location task and a question. Search the bilingual anatomy dictionary, browse the pathway and network atlases, or compare up to three papers. You can plot eligible Neurosynth peaks together. **My library** collects bookmarks, notes and evidence within a project.

Choose **Explore** to try four questions with real data. Select a region on the surface or a slice, or search for a name, coordinates, a PMID, a DOI or a term. The inspector distinguishes the current point from the selected region. The Papers tab separates curated reading from automatic peak matches.

**Pin to compare** collects up to eight regions of interest. Review the source atlas and label, choose a grid, inspect the intersection in the slices and export the measurements. Keeping a result records the inputs and metrics separately from a later recalculation.

**Project** downloads a local file containing images, saved views, private notes and retained comparisons. A public URL shares reproducible public layers and settings. Local images are read on the device. A downloaded project can contain identifiable source files. Share it only with authorized recipients.

Enable local autosave on your own device to recover an unencrypted draft. A download remains the portable copy. **More actions → Figures & report** exports PNG, SVG with editable text or an offline HTML report with methods and citations.

## Data and limits

The library contains 24 atlases with 2,739 labels, 188 anatomy entries (98 matched to an atlas label and 90 for reading only), 145 curated records, and 14,371 Neurosynth v7 studies with 507,714 coordinates. The 20 open papers published in 2019–2025 contribute 668 MNI rows across 39 separate source tables. HCP-MMP1.0, DKT and Destrieux use spherical transfer and approximate volumes. Both H labels in HCP are surface-only. Default spatial queries use the 12,539 studies reporting MNI or Talairach space. The other 1,832 remain searchable by text. An explicit exploratory option assumes MNI for them. The selected population travels with the link and project.

Same-grid comparisons retain source voxels. Mixed grids default to 1 mm nearest-neighbour labels and voxel-centre spheres. The 2 mm spatial index omits vanished labels. Statistical association cannot identify an individual's anatomy, establish causality or support a clinical diagnosis.

## Development

Use Node.js 22 or later, Git and npm. Install with `npm ci`, then start `npm run dev` and [open the workspace](http://127.0.0.1:5190/). Keep the pinned 4.3.1 Pages revision in the local Git object store. The build retrieves it from the upstream repository when necessary. Legacy projects and the original evidence editor open in `classic/`, and versioned public records remain at `results/`.

Run `npm run check`, `npx playwright install chromium firefox webkit` and `npm run test:browsers`. A clean commit can produce a static Pages artifact using `npm run build:public` and `npm run verify:public`. Building does not publish it.

Code is [MIT licensed](LICENSE-MIT). Datasets and fonts retain their own licences. Some FSL assets are restricted to non-commercial use. See the [data notice](public/data/licenses/NOTICE-V5.md), [FSL terms](https://fsl.fmrib.ox.ac.uk/fsl/docs/license.html) and [Neurosynth data](https://github.com/neurosynth/neurosynth-data).
