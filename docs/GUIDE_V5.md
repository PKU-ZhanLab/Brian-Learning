# NeuroAtlas 5.2.0-rc.1 使用指南

[English quick guide](#english-quick-guide)

## 开始学习

在顶栏选择“学习”。手机上点学士帽图标。每章有三步探索、一次定位和一道理解题。定位时可直接在大脑、切片或左侧区域列表选择，再点“核对位置”。选错时会提示依据，允许重试。点课程栏右侧的关闭按钮恢复原工作视图。课程期间下载完整项目和本机自动保存会保留进入课程前的视图。

课程中可随时切换语言。本机进度记录当前步骤、待复习题和复习日期，不收集身份信息。答错的题可以立即复习。完成后复习间隔按 1、3、7、14、30 天递增，不会发送通知。点击课程下方“清除进度”并确认即可重置。

- 在“解剖词典”搜索迷走神经，查看双语解释与来源。仅在已有直接图谱对应时提供定位，例如左皮质脊髓束。
- “通路与网络”分开展示群体纤维束核心、白质分区、投射分区和静息态功能网络。它们有不同的定义，均不能代替个体连接或传递方向测量。
- 脑区、词典、功能词、论文或原文结果旁的书签会加入“我的资料”。可按名称或笔记内容检索，点击记录回到相应位置。这些资料会进入完整项目文件。

## 内侧面和小脑

在三维视图点“展开内侧”，左右皮层会分别转向你。点击任一侧可联动切片，点“合拢半球”回到普通视图。分开后仅显示皮层，深部结构与论文峰值在合拢时查看。请用切片或 ROI 工具测量距离与体积。图像导出选择“当前三维视角”可保留内侧展开，标准侧面图仍用正常姿态。

仅显示皮层图谱时默认隐藏小脑表面。全脑图谱、小脑图谱和影像图层默认显示小脑。点“小脑”手动切换，点“自动”恢复随图层显示。该开关只控制三维表面，切片仍保留完整数据。查看小脑标签时可选“小脑小叶图谱”、AAL 或 AAL3。

搜索 FreeSurfer 可找到 DK。搜索 HCP 会显示方法专题与原始论文。Destrieux、DKT 和 HCP-MMP1.0 目前仅供阅读，未提供可计算图层。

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

## 按功能读论文

1. 以右额上回为例，点“论文 → 工作记忆”。同一区域可以查看运动、注意等不同功能。点“检索词”核对分组词。每篇论文可以匹配多个主题，同一列表只计一次。
2. 先读精选记录，点标题展开摘要、来源与局限。推荐顺序按阅读专题编排，优先提供问题背景、代表性研究和不同证据。跨图谱匹配显示关联区域及所占比例。可改按被引数、年份排列，或仅看综述与荟萃分析。
3. 在下方坐标数据库中，“主题优先”先列出题名含功能词的研究，再看题名是否提及脑区英文名，最后按整篇论文被引数排序。选择“被引最多”时直接按被引数排列。原始坐标清单还可按年代、标题、作者、期刊、PMID、DOI 过滤。CSV 包含所有命中项和筛选依据。
4. 返回上一页时保留功能、年代和排序。切换脑区会清除上一区域的筛选。自由输入的检索词不写入公开链接。
5. 人工整理与自动检索是两种阅读入口。自动检索只要求论文中有峰值位于区域内，且论文摘要命中主题。两者不一定来自同一个实验对比。引用数据为 Europe PMC 在 2026-12-13 的快照，较老论文有更多引用积累。Neurosynth v7 数据中的论文发表于 1997 至 2018 年，更新的阅读材料不参与旧库的空间统计。

## 对照研究

从原表、整理文献或自动检索的论文中选择“加入论文对照”。在“学习 → 论文对照”中最多同时核对三项。试试左右 FFA 的例子，注意两列来自同一研究。也可以选择三种方法的例子，比较 fMRI、MEG 和干预证据。下载 CSV 可保留条目来源和方法。表格中的破折号表示资料缺失。

按 PMID 搜索 28077513 和 25714434，分别选择 Neurosynth 一栏下的研究，点击“叠加峰值”。不同颜色标记不同论文。展开峰值坐标，可将切片移动到指定位置。分享的是当前显式绘制的研究 ID 与公开视图，私人收藏与其他对照条目不会写入链接。未注明坐标空间的研究默认不绘制。原表记录保留作者给出的空间限定。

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

### 本机草稿

只在个人设备上勾选“在本机自动保存此项目”。草稿包含原始影像、文件名、笔记和当前工作，保存在此站点的浏览器存储中，没有加密。更换设备、清除网站数据、关闭隐私会话或浏览器回收空间后可能无法恢复。等待“本机草稿已保存”再离开，长期保存仍需下载文件。

重新打开网页后，选择“项目 → 恢复本机草稿”，核对摘要后确认。恢复将为这个项目续存草稿。普通打开文件或新建项目后需重新选择是否开启。两个标签页修改同一份草稿时，版本较旧的页面停止自动写入。此时可先下载自己的版本。关闭自动保存后可单独删除草稿，不会删除已经打开的工作或已下载的文件。

### 图片与报告

从“更多操作”或项目窗口打开“图片与报告”，或从比较结果直接导出图文报告。选择视图、尺寸、图题和背景。PNG 可用透明背景，SVG 内嵌栅格脑图并保留可编辑的文字和图例，离线 HTML 可直接打印为 PDF。活动的 ROI 比较会加入当前网格和配对表。交集只在切片上标紫。3D 不可用时仍可导出三切片。可见本地数据可能出现在图中，分享前请检查。

## English quick guide

Use **Learn** to start a chapter, locate a structure and test your understanding. You can resume missed tasks, reset learning progress and browse 188 bilingual entries. The **Pathways** page distinguishes tractography cores from labelled white matter and functional networks. In **Compare papers**, choose up to three records, inspect comparable fields and optionally map peaks from eligible Neurosynth records. **My library** searches bookmarks and personal records in the project.

1. **Explore** offers worked examples. Click a region, type a coordinate or search by title, term or DOI. The cursor can be away from the region anchor. Expand the coordinate section to compare atlas names.
2. **Function** shows study frequencies inside and outside the ROI. Choose a term to view the map. **Papers** lists curated reading and automatically matched studies. Select a peak to move the slices. Review original tables before interpreting results.
3. **Pin to compare** marks regions A–H. Choose the comparison grid, locate a shared voxel and download CSV, source JSON or intersection masks. The purple overlay is confined to slices. **Keep result** retains the original for a later comparison.
4. **More actions** imports a single 3D NIfTI-1 file. Inspect file axes and verify NLin6Asym alignment. A valid affine alone cannot confirm registration. Signed maps can create masks on their source grid.
5. **Project** saves files, notes, results and views locally. Download the complete project before closing. Hand off private data only through an authorized channel. The 4.x reader handles old projects independently.
