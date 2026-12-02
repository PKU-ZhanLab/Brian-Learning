# NeuroAtlas

[English](README.en.md) · **4.3.1** · [打开 NeuroAtlas](https://pku-zhanlab.github.io/Brian-Learning/?lang=zh) · [浏览公开研究结果](https://pku-zhanlab.github.io/Brian-Learning/results/index.html)

从坐标、图谱标签、影像或论文开始：确认参考空间与来源，比较 ROI，返回原文，保存完整研究项目。

4.3.0 将常用操作集中在「研究任务」，可用键盘检索脑区和进入文献工作台。浏览器缺少 WebGL 时仍可使用切片、比较 ROI 和恢复项目。正式站点的应用版本和源提交可从[在线构建记录](https://pku-zhanlab.github.io/Brian-Learning/build-source.json)核对。

- [使用指南](docs/USER_GUIDE.md)：坐标、多选、项目与恢复。
- [论文结果与证据](docs/RESULTS_WORKFLOW.md)：检索、来源、独立证据包和固定版本。
- [空间与方法](docs/SPACE_ALIGNMENT.md) · [共用脑形](docs/UNIFIED_BRAIN.md) · [数据许可](docs/PUBLIC_DATA_LICENSES.md)。
- [当前验收](docs/acceptance/STATUS.md) · [三个科研流程](docs/acceptance/RESEARCH_WORKFLOWS.md) · [构建与回退](docs/acceptance/RELEASE_CHECKLIST.md)。

本地开发需要 Node.js 22 或更新版本。运行 `npm ci` 安装依赖，`npm run dev` 启动工作区。用 `npm run check` 校验数据与代码，`npm run build:public` 生成可部署的网站。4.2.0 的自动回归和发布均有记录。[主分支 CI](https://github.com/PKU-ZhanLab/Brian-Learning/actions/runs/44703296584) · [Pages 部署](https://github.com/PKU-ZhanLab/Brian-Learning/actions/runs/44705722541)

项目文件保存本项目影像、证据、笔记、草稿、视图和计算历史；公开视图链接会省略私有内容。影像默认留在本机；许可允许的最小来源材料随证据包携带。打开和合并项目是不同操作，导入失败保留当前研究。

比较前请核对具体参考空间和配准来源。1 mm 指采样间距。原生 Colin27 使用独立视图，未知空间只支持在原坐标框架内查看。人工解剖与来源审阅仍待完成，覆盖范围见[验收记录](docs/acceptance/STATUS.md)。
