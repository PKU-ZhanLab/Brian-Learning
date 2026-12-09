# NeuroAtlas

[English](README.en.md)

把 21 套人脑图谱叠在同一个大脑上。点任何位置，NeuroAtlas 回答三件事：

- **这里叫什么**：该坐标在每一套图谱里的名称，并排列出。
- **这里做什么**：在此处报告过坐标的研究，摘要里哪些功能词出现得比别处多。
- **谁报告过这里**：在此处报告坐标的论文，以及人工整理的证据（标注 fMRI、MEG、EEG、颅内电极、单神经元、损伤等方法）。

也可以反过来：从一篇论文看它的坐标落在哪些脑区，从一个功能词看它的全脑关联图。

全部在浏览器里完成，没有账户，没有服务器。你导入的影像不会离开本机。

## 能做什么

| | |
|---|---|
| 叠加图谱 | 任意多个图谱作为图层，各自可调不透明度、填充或轮廓、上下顺序。3D 皮层与三视图切片同步显示。 |
| 跨图谱对照 | 点一下，右侧列出该点在全部图谱中的标签；“跨图谱”页给出 ROI 与其他图谱各脑区的重叠比例和 Dice。 |
| 功能解码 | 任意 ROI（图谱脑区、球形 ROI、你导入的掩膜）都能即时算出关联的功能词。 |
| ROI ↔ 文献 | ROI 查论文，论文查坐标，功能词查全脑图和论文，四者互相跳转。 |
| 自带数据 | 导入 NIfTI 标签图或掩膜，它会成为一套可查询的图谱；导入统计图则成为可调阈值的图层。 |
| 比较与导出 | 固定最多 8 个 ROI 做两两 Dice；ROI 导出为 NIfTI，论文列表导出为 CSV，3D 视图导出为 PNG。 |
| 分享 | 图层、选择、视角都写在链接里，复制链接即可分享当前视图。 |
| 语言与主题 | 中英文一键切换；仿莫奈的晨光（浅色）与暮色（深色）两种主题。 |

## 数据

- **图谱**（均在 MNI152NLin6Asym 空间）：Desikan–Killiany、Harvard–Oxford 皮层与皮层下、AAL、AAL3、MNI 脑叶、小脑小叶、Jülich 细胞构筑、Brodmann（Talairach）、Yeo 7/17 网络、Schaefer 100/200/400（7/17 网络）、Oxford 丘脑、Oxford–GSK–Imanova 纹状体、JHU 白质标签与纤维束。每套图谱的引用、来源与许可见应用内“图谱库”。
- **文献**：Neurosynth v7，14,371 篇研究、507,714 个坐标，ODbL 1.0。Talairach 坐标用 Lancaster 变换转到 MNI。
- **人工整理**：`data-sources/curated-v4/` 中的 82 个脑区条目与 73 篇带方法标注的论文记录。

方法说明与局限见应用内“数据与方法”。

## 开发

需要 Node.js 22 或更新版本。

```bash
npm ci
npm run dev        # http://127.0.0.1:5190
npm test           # 单元测试
npm run build      # 生成 dist/，可部署到任何静态主机
npm run test:e2e   # 在生产构建上跑浏览器测试
```

## 重建数据

数据产物已在 `public/data/v5/` 中，日常开发不需要重建。重建需要带 numpy、scipy、pandas、nibabel 的 conda 环境（这里用 `mne`）。

```bash
npm run data:atlases      # 下载并转换图谱，打包皮层表面
npm run data:literature   # 下载 Neurosynth 并生成文献库
npm run data:curated      # 导出人工整理内容
```

下载缓存在 `data-cache/`（不入库）；每个下载文件的地址与校验和记录在 `data-sources/v5/`。

## 结构

```
src/app      状态、路由（URL）、文案
src/data     资源加载、图谱注册表
src/engine   网格与仿射、ROI、统计、表面重建、文献 Worker
src/stage    3D 场景与着色器、切片合成
src/panels   图层、检视器、搜索、图谱库
scripts/v5   数据管线
```

4.x 版本的文档保留在 `docs/`，描述的是旧版界面。

## 许可

代码以 MIT 许可发布（见 `LICENSE-MIT`）。图谱与文献数据各有许可，见应用内说明与 `public/data/licenses/`。使用结果时请引用相应图谱与 Neurosynth 的原始文献。
