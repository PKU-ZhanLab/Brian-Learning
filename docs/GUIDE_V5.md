# NeuroAtlas 5 使用指南

[English quick guide](#english-quick-guide)

## 看懂当前位置

点大脑表面、切片或左栏脑区。选中区域会高亮。右侧“定位点”是靠近区域质心的区内体素，“此坐标的图谱名称”指十字线所在的点。两者可以不同。展开图谱名称可查同一点在其他图谱中的标签。不同名称可能反映解剖、细胞构筑或功能网络的不同划分。

拖动旋转，滚轮或双指缩放。切片上的方向键移动十字线，Page Up 和 Page Down 换层，按住 Shift 加速。切片默认左脑在左。通过更多操作切换放射学惯例。可用斜杠或 Ctrl/⌘ 加 K 聚焦搜索，用方向键、回车和 Escape 操作搜索结果。坐标按 x、y、z 顺序输入，以毫米为单位，保留一位小数。

手机上先选位置，再点底部“解读”。切换矢状、冠状、轴位查看单张主切片。点“图层”切换图谱，再点一次当前底栏即可收起面板。没有可用的 WebGL 2 时自动进入切片视图。

## 从解剖到论文，再回到脑区

1. 在“探索示例”选择左中央前回，阅读“笔记与来源”中的依据与局限。整理条目只覆盖部分区域，没有直接说明时会标明参考结构及所占比例。
2. 在“功能”查看报告该区域峰值的论文中哪些摘要词更常出现。每行同时列出两组频率和关联 z。选择一个词查看全脑正关联图、显示阈值和相应论文。原始 FDR 阈值与手动显示阈值分开标注。
3. 在“论文”选择研究，点坐标行联动切片。原论文未逐条人工复核。空间未知时默认只能阅读，文献题录仍可搜索。通过 Neurosynth 按钮查看当前纳入范围。
4. 输入 FFA 或论文 DOI，例如 `10.1371/journal.pone.0117126`，选择“原文与结果”。可直接访问表 1、表 2 和带版本的整理记录。保留论文原始空间限定。不要把无模板变体说明的坐标直接升级为 NLin6Asym。
5. 展开“我的笔记”写个人观察，或记录题名、出处、方法、发现与局限。记录与整理库分开。项目面板可导出个人记录。

## 计算重叠

1. 对每个脑区点“加入比较”。A、B 等字母对应固定顺序。球形区域可以在坐标栏右端新建。注意同名脑区可以来自不同图谱。
2. 点击“比较”。每次运算共用一张网格。先核对输入名称、图谱编号、网格与体积，再读结果。点“在切片定位交集”或表中的配对名称，紫色显示实际交集。点击非零共有体积可下载交集掩膜。
3. 点“保留结果”再切换网格，保留重算结果。原始结果仍可展开查看并恢复条件。CSV 给出指标，来源 JSON 记录形状、仿射、来源和算法。下载单个脑区的 NIfTI 则保留它自己的网格。
4. 如果区域在目标网格消失，相关值显示为不可用。改用原网格或更细的网格。Dice 和 Jaccard 描述掩膜交叠，不能据此断言两个脑区的功能相同。

## 使用自己的文件

在更多操作中导入单个三维 NIfTI-1 文件（.nii 或 .nii.gz）。原始预览使用文件轴序，尚未叠到模板上。核对配准报告和空间单位，选择标签图、掩膜或连续图。只有已实际配准到 MNI152NLin6Asym 的影像才能确认。扫描仪、Talairach 和未知单位的文件仅支持独立预览。切勿只改文件头来代替配准。

连续图的阈值沿用文件数值单位。原始网格生成 ROI 时可选择正、负或双侧，并在确认前预览二值掩膜。3D 同时显示最上方五个可见图谱和两张数值图，切片显示全部可见图层。

## 保存与恢复

“保存当前视图”记录视角、图层、阈值和固定区域。要在关闭页面后保留工作，请下载完整的 `.neuroatlas` 文件。该文件包含原始影像和私人笔记，没有加密。打开前核对项目名，先下载当前尚未保存的工作。打开失败不会替换当前项目。

公开链接不含本地文件、笔记或历史记录。依赖本地层的视图使用项目文件传递。旧版项目和完整的 4.x 证据整理工具从项目面板的 4.x 入口打开，旧链接继续由原版读取。

## English quick guide

1. **Explore** offers worked examples. Click a region, type a coordinate or search by title, term or DOI. The cursor can be away from the region anchor. Expand the coordinate section to compare atlas names.
2. **Function** shows study frequencies inside and outside the ROI. Choose a term to view the map. **Papers** lists curated reading and automatically matched studies. Select a peak to move the slices. Review original tables before interpreting results.
3. **Pin to compare** marks regions A–H. Choose the comparison grid, locate a shared voxel and download CSV, source JSON or intersection masks. The purple overlay is confined to slices. **Keep result** retains the original for a later comparison.
4. **More actions** imports a single 3D NIfTI-1 file. Inspect file axes and verify NLin6Asym alignment. A valid affine alone cannot confirm registration. Signed maps can create masks on their source grid.
5. **Project** saves files, notes, results and views locally. Download the complete project before closing. Hand off private data only through an authorized channel. The 4.x reader handles old projects independently.
