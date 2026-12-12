# NeuroAtlas 5

[中文](README.md) · [User guide](docs/GUIDE_V5.md) · [Methods and release checks](docs/RELEASE_V5.md)

A bilingual, browser-based brain atlas for neuroscience and medical education. Pick a brain region to read about its anatomy, follow the evidence to a paper, inspect its reported peaks, or compare two atlas definitions on a common grid.

## Get started

Choose **Explore** to try four questions with real data. Select a region on the surface or a slice, or search for a name, coordinates, a PMID, a DOI or a term. The inspector distinguishes the current point from the selected region. The Papers tab separates curated reading from automatic peak matches.

**Pin to compare** collects up to eight regions of interest. Review the source atlas and label, choose a grid, inspect the intersection in the slices and export the measurements. Keeping a result records the inputs and metrics separately from a later recalculation.

**Project** downloads a local file containing images, saved views, private notes and retained comparisons. A public URL shares reproducible public layers and settings. Local images are read on the device. A downloaded project can contain identifiable source files. Share it only with authorized recipients.

## Data and limits

The library contains 21 atlases with 2,169 labels, 82 anatomy entries, 73 curated papers, and 14,371 Neurosynth v7 studies with 507,714 coordinates. Default spatial queries use the 12,539 studies reporting MNI or Talairach space. The other 1,832 remain searchable by text. An explicit exploratory option assumes MNI for them. The selected population travels with the link and project.

Same-grid comparisons retain source voxels. Mixed grids default to 1 mm nearest-neighbour labels and voxel-centre spheres. The 2 mm spatial index omits vanished labels. Statistical association cannot identify an individual's anatomy, establish causality or support a clinical diagnosis.

## Development

Use Node.js 22 or later, Git and npm. Install with `npm ci`, then start `npm run dev` and [open the workspace](http://127.0.0.1:5190/). Keep the pinned 4.3.1 Pages revision in the local Git object store. The build retrieves it from the upstream repository when necessary. Legacy projects and the original evidence editor open in `classic/`, and versioned public records remain at `results/`.

Run `npm run check`, `npx playwright install chromium firefox webkit` and `npm run test:browsers`. A clean commit can produce a static Pages artifact using `npm run build:public` and `npm run verify:public`. Building does not publish it.

Code is [MIT licensed](LICENSE-MIT). Datasets and fonts retain their own licences. Some FSL assets are restricted to non-commercial use. See the [data notice](public/data/licenses/NOTICE-V5.md), [FSL terms](https://fsl.fmrib.ox.ac.uk/fsl/docs/license.html) and [Neurosynth data](https://github.com/neurosynth/neurosynth-data).
