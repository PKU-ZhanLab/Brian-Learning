# 发布与验收 / Releases and acceptance

## 4.3.1 三维点选 / 3D picking

轻点可以选择结构或数据点。拖动再回到起点、双指操作、系统取消手势，均应保留当前选择。主脑、图谱浏览器和论文结果坐标视图共用此规则。

A tap picks a structure or a reported point. Rotating the view, using two contacts or cancelling a gesture preserves the current selection.

## 4.3.0 工作区更新 / Workspace update

本版涉及紧凑导航、键盘搜索、ROI 工作流、2D 恢复和固定论文结果页入口。候选版本的 CI 记录对应各自的提交。上线版本以[正式站点构建标识](https://pku-zhanlab.github.io/Brian-Learning/build-source.json)为准。

## 4.2.0 发布记录 / Release record

4.2.0 已于 2026-11-20 发布。合并提交 `2402e965` 通过 453 项 Node 测试、145 项主应用浏览器测试和 13 项公开版浏览器测试。科研来源与人工解剖审阅的范围见下方分项记录。[正式站点](https://pku-zhanlab.github.io/Brian-Learning/) · [主分支回归](https://github.com/PKU-ZhanLab/Brian-Learning/actions/runs/44703296584) · [部署记录](https://github.com/PKU-ZhanLab/Brian-Learning/actions/runs/44705722541)

Version 4.2.0 went live on 20 November 2026. The pre-release findings below are retained with the commits and checks they describe.

## 发布前记录 / Pre-release record

当前软件代码 **aa20e40f2e6261492f4ef8d63ba4f89204fca386** 的归属/合并/恢复/验证与旅程修正及450/450整合检查，见[当前软件状态](FINAL_SOFTWARE_STATUS.md)。最后两项残留由ROOT直接关闭；此前独立范围复审仍是WITH FIXES，不能改称后来的独立全分支通过。cdeb6ed的归档/全新构建保持WITHHELD中间产物。本页记录代码aa20e40；实际文档后继提交、全新安装/构建/恢复结果与文件哈希，另见交付产物的build-source、不可变清单及分发核验报告。4.2.0未发布。

下列50R/31任务矩阵保留任务实施时的源提交与历史验收范围；当前软件结论以上述新状态页为准，不能用旧截图替代最终浏览器/科研验收。

**pass** = named action/check actually completed at its recorded source; **fail** = observed failure with retained witness; **not-run** = no execution; **pending-review** = genuine participant/scientific review absent. Implementation status is separate from acceptance. Every task's software report/review is snapshotted with hashes in [evidence inventory](evidence/task-evidence.json). Current integrated commands appear in [G1 validation](VALIDATION_RESULTS.md). No test count certifies anatomy or usability.

## 31 tasks

| Task | Current implementation | Source commit / integrated snapshot | Evidence | Remaining acceptance |
|---|---|---|---|---|
| G0 基线、契约与统一验证入口 | complete | b73910b (integrated) | [implementation-report](evidence/task-records/G0-report.md) | final integrated isolated browser acceptance; historical observations remain version-scoped |
| G1 整体验收、文档与可回退交付 | software corrected; artifact outcome recorded separately; external acceptance pending | aa20e40 (reviewed code) | [current software](FINAL_SOFTWARE_STATUS.md) / [historical G1 validation](VALIDATION_RESULTS.md) | artifact identity/outcome: distribution verification; isolated UI, native zoom/picker/reader; independent users/human science; deployment |
| S1 建立标签身份与有依据的概念关系 | complete | 28c9610 | [implementation-report](evidence/task-records/S1-report.md) | final integrated isolated browser acceptance; historical observations remain version-scoped |
| S2 每个实际标签均可独立选择与恢复 | implemented-reviewed | 51ff82f | [implementation-report](evidence/task-records/S2-report.md) / [actual-CUA-record](evidence/task-records/S2-cua.md) | final integrated isolated browser acceptance; historical observations remain version-scoped |
| S3 使查询状态与异步图谱严格一致 | implemented-reviewed | 2644ab30be16b90b03073033829de0f92996fad5 | [implementation-report](evidence/task-records/S3-report.md) / [code-review](evidence/task-records/S3-review.md) / [actual-CUA-record](evidence/task-records/S3-cua.md) | final integrated isolated browser acceptance; historical observations remain version-scoped |
| S4 允许选择 1/2 mm 共同网格并报告标签损失 | complete | a9267cf | [implementation-report](evidence/task-records/S4-report.md) / [actual-CUA-record](evidence/task-records/S4-cua.md) | final integrated isolated browser acceptance; historical observations remain version-scoped |
| S5 每次计算均带独立可核对的来源清单 | implemented-reviewed | 604abd6 | [implementation-report](evidence/task-records/S5-report.md) / [actual-CUA-record](evidence/task-records/S5-cua.md) | final integrated isolated browser acceptance; historical observations remain version-scoped |
| S6 独立空间 QC 与示意分区替换门槛 | implemented-reviewed | fe498c3 | [implementation-report](evidence/task-records/S6-report.md) / [code-review](evidence/task-records/S6-fix1-review.md) | independent references/measurements and human review; 14 gaps; no eligible replacement |
| W1 统一导入、导出与内存准入规则 | complete | 61ca448 | [implementation-report](evidence/task-records/W1-report.md) | final integrated isolated browser acceptance; historical observations remain version-scoped |
| W2 原子打开与显式合并，建立项目资产所有权 | implemented-reviewed | f4c17aa | [implementation-report](evidence/task-records/W2-report.md) / [actual-CUA-record](evidence/task-records/W2-cua.md) | final integrated isolated browser acceptance; historical observations remain version-scoped |
| W3 资产移除、依赖检查与按选择导出 | implemented-reviewed | ee4af54018b2506eb4a57aa1143cddb3e409b788 | [implementation-report](evidence/task-records/W3-report.md) / [actual-CUA-record](evidence/task-records/W3-cua.md) | final integrated isolated browser acceptance; historical observations remain version-scoped |
| W4 每个 NIfTI 文件独立确认空间与标签表 | implemented-reviewed | e379fdeb442cc3387570ea59a16485a3015b1f5d | [implementation-report](evidence/task-records/W4-report.md) / [code-review](evidence/task-records/W4-review.md) / [actual-CUA-record](evidence/task-records/W4-cua.md) | final integrated isolated browser acceptance; historical observations remain version-scoped |
| W5 保存完整研究结果图层并约束公开分享 | implemented-reviewed | bf1d5f19a445b7974f3530fcb26178a037bb9429 | [implementation-report](evidence/task-records/W5-report.md) / [code-review](evidence/task-records/W5-fix1-review.md) / [actual-CUA-record](evidence/task-records/W5-cua.md) | final integrated isolated browser acceptance; historical observations remain version-scoped |
| W6 项目 v2 计算身份、历史快照与显式重新计算 | complete | a30cc08c33d449db65d85c031a1c5b63693411ff | [implementation-report](evidence/task-records/W6-report.md) / [code-review](evidence/task-records/W6-review.md) / [actual-CUA-record](evidence/task-records/W6-cua.md) | final integrated isolated browser acceptance; historical observations remain version-scoped |
| E1 修正每条映射的物种、支持类型与侧化语义 | complete | f6ae1d1 | [implementation-report](evidence/task-records/E1-report.md) | final integrated isolated browser acceptance; historical observations remain version-scoped |
| E2 建立实验、结果、位置与审阅状态的结构化模型 | implemented-reviewed | 453d390 | [implementation-report](evidence/task-records/E2-report.md) / [actual-CUA-record](evidence/task-records/E2-cua.md) | final integrated isolated browser acceptance; historical observations remain version-scoped |
| E3 补齐双语、功能区别名与论文方法检索 | implemented-reviewed | 0842373414ab585e96caeda92305866ff922a720 | [implementation-report](evidence/task-records/E3-report.md) / [code-review](evidence/task-records/E3-fix2-review.md) / [actual-CUA-record](evidence/task-records/E3-cua.md) | final integrated isolated browser acceptance; historical observations remain version-scoped |
| E4 使原文证据材料可离线复核且保留版权边界 | complete | 281ec2372b46b1e5cf5288ea035cbf944a833f14 | [implementation-report](evidence/task-records/E4-report.md) / [code-review](evidence/task-records/E4-fix2-review.md) / [actual-CUA-record](evidence/task-records/E4-cua.md) | final integrated isolated browser acceptance; historical observations remain version-scoped |
| E5 导出无需内置库解释的完整证据包 | complete | 8f7b6f19948e847ba923aaa43fc329eab3a0eae6 | [implementation-report](evidence/task-records/E5-report.md) / [code-review](evidence/task-records/E5-fix1-review.md) / [actual-CUA-record](evidence/task-records/E5-cua.md) | final integrated isolated browser acceptance; historical observations remain version-scoped |
| E6 建设有限专题的可追溯案例与统计图来源链 | implemented-reviewed | 1a773a16f559240ab4bd6b08be56e0d595656385 | [implementation-report](evidence/task-records/E6-report.md) / [code-review](evidence/task-records/E6-fix1-review.md) | exact source-space/image scientific closure and human review; new UI |
| X1 精确坐标与任务入口 | complete | b73910b (integrated) | [implementation-report](evidence/task-records/X1-report.md) | final integrated isolated browser acceptance; historical observations remain version-scoped |
| X2 多选交接与研究导航历史 | complete | b73910b (integrated) | [implementation-report](evidence/task-records/X2-report.md) | final integrated isolated browser acceptance; historical observations remain version-scoped |
| X3 证据阅读布局与论文比较篮 | implemented-reviewed | b73910b (integrated) | [implementation-report](evidence/task-records/X3-report.md) | final integrated isolated browser acceptance; historical observations remain version-scoped |
| X4 结果图层、来源回访和选择视觉 | implemented-reviewed | c0bd8e27054aeba490526135330a935a779984b2 | [implementation-report](evidence/task-records/X4-report.md) / [code-review](evidence/task-records/X4-fix1-review.md) / [actual-CUA-record](evidence/task-records/X4-cua.md) | final integrated isolated browser acceptance; historical observations remain version-scoped |
| X5 自动草稿、删除撤销与编辑离开保护 | complete | eaed1996da77e7575afce9cd6dadd793f3a1e053 | [implementation-report](evidence/task-records/X5-report.md) / [code-review](evidence/task-records/X5-fix1-review.md) / [actual-CUA-record](evidence/task-records/X5-cua.md) | final integrated isolated browser acceptance; historical observations remain version-scoped |
| X6 统一弹窗、键盘与可读取的状态 | implemented-reviewed | 1480254 | [implementation-report](evidence/task-records/X6-report.md) | native picker cancel and screen-reader announcements |
| X7 视觉规范、响应式设置和长内容可读性 | implemented-reviewed | e531eb1 | [implementation-report](evidence/task-records/X7-report.md) / [code-review](evidence/task-records/X7-fix3-review.md) / [actual-CUA-record](evidence/task-records/X7-cua.md) | final 768/1920 viewport matrix, native 200%, actual touch/readability |
| X8 统一反馈、精确数量与保存导出解释 | implemented-reviewed | c95d1fd | [implementation-report](evidence/task-records/X8-report.md) / [code-review](evidence/task-records/X8-fix1-review.md) / [actual-CUA-record](evidence/task-records/X8-cua.md) | final integrated isolated browser acceptance; historical observations remain version-scoped |
| X9 性能预算与可取消影像处理 | implemented-reviewed | 6248f7c | [implementation-report](evidence/task-records/X9-report.md) / [code-review](evidence/task-records/X9-fix1-review.md) / [actual-CUA-record](evidence/task-records/X9-cua.md) | browser p95, peak heap, first paint and timed cancellation; low-end device |
| X10 成熟查看器评估与同步比较视图 | implemented-reviewed | 3f2325643b60698727008e46d81294d6d8bc106f | [implementation-report](evidence/task-records/X10-report.md) / [code-review](evidence/task-records/X10-fix1-review.md) | linked/prototype browser, GPU and matched performance comparison |
| X11 版本化公开结果页的入口与可发现性 | implemented-reviewed | b73910b22f7b44d49a7ec0bd692682349372ccef | [implementation-report](evidence/task-records/X11-report.md) / [code-review](evidence/task-records/X11-review.md) | final dedicated UI/no-script/locale/privacy execution; live deployment |

## 50 requirements

All rows retain the original evidence class and task ownership. Software checks and dated CUA observations are the available evidence; final new-source UI remains not-run. Scientific/user review rows explicitly remain open.

| R | Original evidence class / requirement | Owner | Available evidence / software disposition | Final gate |
|---|---|---|---|---|
| R01 | 确认缺陷: 停止名称模糊匹配充当分区身份；修复扣带灰质到白质束及BA单区错配 | S1 | [S1](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped |
| R02 | 流程缺口: 所有真实标签独立可选与有最小详情；颞极等不同分区不合并身份 | S2 | [S2](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped |
| R03 | 代码确认: 表面点击后切片移动或图谱切换清除陈旧标签 | S3 | [S3](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped |
| R04 | 代码确认: 异步图谱加载期间不混用新图谱名称与旧体积 | S3 | [S3](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped |
| R05 | 采样限制: 可选1/2 mm共同网格；逐标签采样损失与源目标体积提示 | S4 | [S4](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped |
| R06 | 复现缺口: 计算及CSV带源/目标网格、输入哈希、变换链及算法身份 | S5 | [S5](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped |
| R07 | 复现缺口: 项目保存原始指标及版本；变化时显式重算而不覆盖历史结果 | W6 | [W6](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped |
| R08 | 科学验证: 扩展全脑与重点小核团独立配准/QC检查并记录真实人审范围 | S6 | [S6](#31-tasks); pass software QC; pending-review scientific admission | independent references/measurements and human review; 14 gaps; no eligible replacement |
| R09 | 条件性数据改进: 脑干及小脑示意分段仅在有可靠分割源时替换 | S6 | [S6](#31-tasks); pass software QC; pending-review scientific admission | independent references/measurements and human review; 14 gaps; no eligible replacement |
| R10 | 实测缺陷: 项目导入全量预检并原子提交；失败零覆盖 | W2 | [W2](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped |
| R11 | 实测缺陷: 项目资产归属；明确打开与合并及ID冲突策略 | W2 | [W2](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped |
| R12 | 实测缺陷: 统一元数据与导入导出容量限制；有界解码 | W1 | [W1](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped |
| R13 | 操作缺口: 资产列表、移除、选择导出与依赖预览 | W3 | [W3](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped |
| R14 | 代码确认: 每次换影像重置文件专属空间、配准确认与标签表 | W4 | [W4](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped |
| R15 | 代码确认: 结果坐标图层及设置可随项目/公开视图按权限恢复 | W5;X4 | [W5](#31-tasks) / [X4](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped |
| R16 | 代码确认: 共享manifest/atlas加载状态与会话内重试 | S3;X8 | [S3](#31-tasks) / [X8](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped |
| R17 | 数据确认: 区分原研究直接测量和对人体目标的支持；纠正8当前脑及3旧脊髓跨物种错标 | E1 | [E1](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped |
| R18 | 代码确认: 定位按钮与高亮表达直接、背景、侧化和限制 | E1 | [E1](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped |
| R19 | 科研模型缺口: 实验-对比/结果-位置模型；样本、统计校正、效应、时间频率和不确定性字段 | E2 | [E2](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped |
| R20 | 检索缺陷: 双语与功能区别名索引；论文方法与结果模态分开 | E3 | [E3](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped |
| R21 | 追溯缺口: 来源版本、最小合法摘录、表格行/段定位及哈希的离线审计 | E4 | [E4](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped |
| R22 | 导出缺口: 证据包包括reading、claims、映射、限制及来源和审阅信息 | E5 | [E5](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped |
| R23 | 内容建设: 有限专题的完整研究结果集与清晰核对状态 | E6 | [E6](#31-tasks); implemented; scope/decision recorded, scientific/runtime gates open | exact source-space/image scientific closure and human review; new UI |
| R24 | 数据集成: DOI关联原始统计图/ROI及上游版本与变换记录 | E6;X11 | [E6](#31-tasks) / [X11](#31-tasks); implemented; scope/decision recorded, scientific/runtime gates open | exact source-space/image scientific closure and human review; new UI; final dedicated UI/no-script/locale/privacy execution; live deployment |
| R25 | 发布能力: 可引用的版本化公开结果页、引用说明、勘误与变更历史 | E6;X11 | [E6](#31-tasks) / [X11](#31-tasks); pass in scoped software reports; final integration command separate | exact source-space/image scientific closure and human review; new UI; final dedicated UI/no-script/locale/privacy execution; live deployment |
| R26 | 方法评估: 定量证据评分与元分析先评估纳入、独立性、异质性和统计方法 | E6 | [E6](#31-tasks); implemented; scope/decision recorded, scientific/runtime gates open | exact source-space/image scientific closure and human review; new UI |
| R27 | 精确操作缺口: XYZ单点/批量输入粘贴、空间/约定、步进、复制与还原中心 | X1 | [X1](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped |
| R28 | 比较能力: 双脑/双切片、相机与十字线联动及差异查看 | X10 | [X10](#31-tasks); implemented; scope/decision recorded, scientific/runtime gates open | linked/prototype browser, GPU and matched performance comparison |
| R29 | 交接缺陷: 图谱多选选择篮与设为A/B；保留另一侧参数 | X2 | [X2](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped |
| R30 | 交互缺陷: 论文比较篮、最多3篇明确反馈及返回原比较现场 | X2;X3 | [X2](#31-tasks) / [X3](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped |
| R31 | 图层缺口: 结果层来源、显隐、清空与点选回到原文结果 | X4 | [X4](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped |
| R32 | 草稿缺陷: 自动草稿、未保存状态、离开保护与不完整草稿保存 | X5 | [X5](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped |
| R33 | 恢复缺口: 普通删除撤销、级联影响提示、最近访问和前后返回 | X2;X5 | [X2](#31-tasks) / [X5](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped |
| R34 | 键盘缺陷: 弹窗焦点进入/限制/返回及Esc关闭顶层 | X6 | [X6](#31-tasks); pass in scoped software reports; final integration command separate | native picker cancel and screen-reader announcements |
| R35 | 可访问性缺陷: 可见焦点、选中语义、可键盘JSON导入及可达控制 | X6;X7 | [X6](#31-tasks) / [X7](#31-tasks); pass in scoped software reports; final integration command separate | native picker cancel and screen-reader announcements; final 768/1920 viewport matrix, native 200%, actual touch/readability |
| R36 | 响应式缺陷/待验: 窄屏显示设置有替代入口；验证长内容、短视口和缩放裁切 | X7 | [X7](#31-tasks); pass in scoped software reports; final integration command separate | final 768/1920 viewport matrix, native 200%, actual touch/readability |
| R37 | 视觉问题: 提升正文、坐标、来源/限制的字号和对比；统一间距与密度 | X7 | [X7](#31-tasks); pass in scoped software reports; final integration command separate | final 768/1920 viewport matrix, native 200%, actual touch/readability |
| R38 | 视觉交互: 分类色、选中轮廓、A/B/交集、证据状态与上下文图例分工 | X4;X7 | [X4](#31-tasks) / [X7](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped; final 768/1920 viewport matrix, native 200%, actual touch/readability |
| R39 | 信息架构: 按定位/文献/比较组织任务入口与可跳过示例引导 | X1 | [X1](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped |
| R40 | 布局缺口: 可拖分栏与模型/证据/比较布局；表格展开及固定标题首列 | X3;X7 | [X3](#31-tasks) / [X7](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped; final 768/1920 viewport matrix, native 200%, actual touch/readability |
| R41 | 反馈一致性: 统一loading/empty/error/ready与取消、重试和结果入口 | X8 | [X8](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped |
| R42 | 文案缺陷: 论文数、结果数、匹配数和选择数使用正确单位 | X8 | [X8](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped |
| R43 | 导出易用性: 明确图片/视图/项目/证据/BibTeX用途和省略内容 | W3;X3;X8 | [W3](#31-tasks) / [X3](#31-tasks) / [X8](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped |
| R44 | 性能待测改进: 实测启动/切图谱/大影像；代码与数据按需加载及可取消worker | X9 | [X9](#31-tasks); implemented; scope/decision recorded, scientific/runtime gates open | browser p95, peak heap, first paint and timed cancellation; low-end device |
| R45 | 验证基础: 有意义的状态/数据回归、浏览器故障注入与版本绑定的集成检查 | G0;G1 | [G0](#31-tasks) / [G1](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped; artifact identity/outcome: distribution verification; isolated UI, native zoom/picker/reader; independent users/human science; deployment |
| R46 | 用户验收: 三个科研任务的独立使用验证和耗时/回退记录 | G1 | [G1](#31-tasks); pending-review: no participant records | artifact identity/outcome: distribution verification; isolated UI, native zoom/picker/reader; independent users/human science; deployment |
| R47 | 架构评估: 评估NiiVue等成熟底层的许可/坐标/表面/阈值/性能兼容性 | X10 | [X10](#31-tasks); implemented; scope/decision recorded, scientific/runtime gates open | linked/prototype browser, GPU and matched performance comparison |
| R48 | 保留约束: 保留原始资料、原生T1、统一脑形、隐私边界、旧格式与已有操作 | G0;G1 | [G0](#31-tasks) / [G1](#31-tasks); pass in scoped software reports; final integration command separate | final integrated isolated browser acceptance; historical observations remain version-scoped; artifact identity/outcome: distribution verification; isolated UI, native zoom/picker/reader; independent users/human science; deployment |
| R49 | 交付文档: 更新双语指南、方法/空间/许可说明和可引用版本记录 | G1 | [G1](#31-tasks); pass in scoped software reports; final integration command separate | artifact identity/outcome: distribution verification; isolated UI, native zoom/picker/reader; independent users/human science; deployment |
| R50 | 验收缺口: 完成尚未验证的浏览器文件选择/恢复、移动端、读屏与重点空间审查 | G1;S6;X7 | [G1](#31-tasks) / [S6](#31-tasks) / [X7](#31-tasks); implemented; scope/decision recorded, scientific/runtime gates open | artifact identity/outcome: distribution verification; isolated UI, native zoom/picker/reader; independent users/human science; deployment; independent references/measurements and human review; 14 gaps; no eligible replacement; final 768/1920 viewport matrix, native 200%, actual touch/readability |

## Preserved observations and failures

- S4 registered AAL3-134: source/target 7 at 1 mm; 2 mm target 0 with explicit confirmation. The native historical Colin27 asset had 8. [Actual NIfTI receipt](evidence/receipts/s4-cua--download-verification.json).
- W6 actual reopen preserved both histories and exact fields (camera rounding max 2.84e-13; tolerance 1e-9), without automatic recomputation. [Receipt](evidence/receipts/w6-cua--receipt.json).
- X8 actual atlas 503→200 retained notes/evidence/drafts/voxels/snapshot and coordinate1.25,2.5,3.75. [Receipt](evidence/receipts/x8-cua--single-atlas-retry-receipt.json).
- X9 cancel of 128,000,352-byte input registered no partial image and preserved the prior image. Same-file retry preserved all64m values; browser timing/heap remain unmeasured. [Cancel](evidence/receipts/x9-cua--near-limit-cancel-receipt.json), [retry](evidence/receipts/x9-cua--near-limit-retry-receipt.json).
- E5 old alias-import failure and corrected success are both retained; later title conflict rejected with identical before/after export hashes. [Receipt](evidence/receipts/e5-cua--alias-fixed-receipt.json).
- Full original-source legacy validator passed only with explicit original-root/current-QC location adaptation. Public on-demand edition strict legacy command remains a recorded distribution-scope fail; no expectations were weakened. [Receipt](evidence/receipts/g1-source-preservation--legacy-source-receipt.json).
- Native browser zoom shortcuts did not alter metrics; final 200% is not-run. Prior five4211 ResizeObserver errors and X7 red short-header evidence remain historical failures, alongside bounded green retests.

## Scientific and external gates

S6 remains partial/human=false,14 missing coverage items,0 eligible replacements. E6 has four minimal source artifacts, eight original MNI-unspecified coordinates and174 compared field anchors; no qualified new direct overlays. Human source/anatomical reviewers and independent study participants are absent: names/date/scope/time/success-rate remain null, status pending-review. No human certification or platform ranking is claimed. Browser/desktop execution stopped in the same turn; G1 suites were authored/discovered only. Push authorization and public deployment remain pending. [Decisions](DECISIONS.md), [accessibility](ACCESSIBILITY.md), [release](RELEASE_CHECKLIST.md).
