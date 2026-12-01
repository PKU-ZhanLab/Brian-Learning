# NeuroAtlas

[中文](README.md) · **4.3.0** · [Open NeuroAtlas](https://pku-zhanlab.github.io/Brian-Learning/?lang=en) · [Browse published results](https://pku-zhanlab.github.io/Brian-Learning/results/index.en.html)

Start with coordinates, atlas labels, an image or a paper. Confirm reference space and provenance, compare ROIs, return to the source, and save the research project.

Version 4.3.0 groups common actions under **Research tasks**, with keyboard navigation for region search and the evidence library. Slices, ROI calculations, and project recovery are available on browsers without WebGL. The [live build record](https://pku-zhanlab.github.io/Brian-Learning/build-source.json) identifies the version and source commit on the public site.

- [User guide / 使用指南](docs/USER_GUIDE.md): navigation, selection, projects and recovery.
- [Results and evidence](docs/RESULTS_WORKFLOW.md): search, source records, standalone evidence and fixed versions.
- [Spaces and methods](docs/SPACE_ALIGNMENT.md) · [Shared brain geometry](docs/UNIFIED_BRAIN.md) · [Data licences](docs/PUBLIC_DATA_LICENSES.md).
- [Current acceptance](docs/acceptance/STATUS.md) · [Three research journeys](docs/acceptance/RESEARCH_WORKFLOWS.md) · [Build and rollback](docs/acceptance/RELEASE_CHECKLIST.md).

For local development, use Node.js 22 or newer. Run `npm ci`, then `npm run dev`. Use `npm run check` to validate the data and code, and `npm run build:public` to build the website. The 4.2.0 release includes a full CI run and a Pages deployment record. [Main branch CI](https://github.com/PKU-ZhanLab/Brian-Learning/actions/runs/44703296584) · [Pages deployment](https://github.com/PKU-ZhanLab/Brian-Learning/actions/runs/44705722541)

A project file carries this project's images, evidence, notes, drafts, views and numerical history. Public view links omit private content. Images stay local by default. Open and merge are separate operations; a failed import preserves the active study.

Check the named reference space and registration source before comparing images. A 1 mm grid describes the sampling interval. Native Colin27 has its own view, and results with an unknown space can be inspected in their reported frame. Human review of anatomy and sources is pending. [Validation coverage](docs/acceptance/STATUS.md)
