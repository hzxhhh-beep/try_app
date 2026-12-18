# 研舟 · 每日研究简报

Windows 与安卓本地应用。用选定的学科和正式期刊、会议生成每日研究推荐，搭配独立的 GitHub 项目推荐。无需注册或部署服务器。

<img src="preview/android-1.3-robot.png" width="240" alt="机器人方向的最新论文及登记日期"> <img src="preview/android-1.3-publication.png" width="240" alt="按发表日期排序"> <img src="preview/android-1.2-import.png" width="240" alt="按刊号查找期刊">

## 1.3 版

- 「全部论文」从第一条记录开始，顶部展示当前列表的最新发表日与最近 DOI 登记日。大图推荐保留在「每日精选」。
- 「最新优先」默认按发表时间倒序。对于仅有年份或月份的期刊论文，若 DOI 登记日落在同一时段，就按登记日排序并明确标注。选择「按发表日」可排除登记时间对排序的影响。
- 联网时一并查询 OpenAlex 和 Crossref。按 DOI 合并两边的元数据，优先采用明确的在线发表时间。点检查状态了解哪些来源更新成功，点论文查看日期依据。数据库收录有延迟，日期只代表当前列表。
- 在「期刊与会议 → 导入期刊」输入英文刊名或 ISSN，选定方向后添加并保存。支持最多 40 本自定义期刊，保留已收藏论文。直接录入的刊号通过格式与校验码检查，能否取到论文取决于数据库收录情况。
- 详情页从公开摘要中选择作者贡献、主要结果与研究问题的原句，突出百分比等数值。可展开摘要核对。缺少可靠依据时只展示可用信息。
- 每日提醒先使用本机内容，有网络时尝试更新同一条通知。没有新增论文时仍会提醒。打开应用可补发当天错过的简报。

## 使用

按下方步骤构建后，在 release 目录运行 Yanzhou.exe 或将 Yanzhou.apk 传到 Android 8 及以上设备安装。详见[使用说明](使用说明.txt)。测试程序使用隔离配置。

选择「计算机视觉」，在「期刊与会议」中按需勾选 CVPR、IEEE TPAMI、IEEE TIP 等来源。点击铃铛开启本机推送。Windows 需要保留托盘进程，安卓需要系统通知权限。若显示「普通提醒」，可点「允许闹钟和提醒」开启准时提醒。设备省电和后台限制仍可能影响送达。两端数据独立。

## 数据

- 首版包含 21 个研究方向、60 本期刊、6 个会议。名单为应用选编，支持按来源增减。12 本期刊属于 IEEE Transactions 系列。
- 期刊使用 OpenAlex 按 ISSN 查询并复核主来源 ID。没有来源 ID 的导入期刊按期刊类型和 ISSN 复核。Crossref 也核对返回的 ISSN。每本期刊查询近 500 天最多 20 条发表记录，并查询近 45 天最多 50 条 DOI 登记记录。按刊号筛选和去重后条数可能更少。单次请求不能保证收齐同一天的全部论文。
- 内置索引有 10,714 个不同的文献链接。其中 [CVPR 2026](https://openaccess.thecvf.com/CVPR2026) 有 4,042 条，[ICCV 2025](https://openaccess.thecvf.com/ICCV2025) 有 2,701 条，[ICML 2025](https://proceedings.mlr.press/v267/) 有 3,330 条。另有 ICRA、DAC、KDD 2026 各 80 条，以及 401 条期刊记录。会议按版本收录，按日轮换。在线期刊与 GitHub 数据按需刷新。
- 本地内容仅含引用信息、作者节选和链接等，未打包论文全文。打开部分会议详情时请求出版方的公开摘要。浏览器负责打开外链，不保证全文免费。
- 期刊和会议来源开关对学术内容生效。GitHub 匹配方向标签，科普信息默认关闭。收藏和浏览记录只保存在当前设备。无自建云服务。

## 构建

使用 Windows x64、PowerShell、系统 .NET Framework 4.8 编译器、curl 和 tar。命令在仓库根目录执行。构建组件位于 .tools 文件夹，默认重用本地工具。首次缺失时 prepare.ps1 会从官方地址下载指定版本并验证 SHA-256。使用 Android SDK 前请确认其许可条款。

```powershell
./scripts/prepare.ps1
./scripts/windows.ps1
./scripts/android.ps1
node --test tests/*.test.cjs
```

- Windows 使用 WebView2，前端和加载组件嵌入 EXE。发行时一并提供 WebView2-LICENSE.txt。启动时仅在启用自动启动且用户保存后写入当前用户的登录启动项。
- Android 使用 API 35 构建，最低 API 26。脚本通过 AAPT2、javac、D8 和 apksigner 完成打包。首次构建生成个人签名资料。请私下备份整个 `.private` 文件夹，覆盖升级必须保留同一密钥。不要将它发给其他人或提交到版本库。应用分发包与源码压缩包均不包含密钥。
- 共享前端在 web 目录。engine.js 实现订阅来源核验、过滤、每日轮换及检索，app.js 管理阅读和书签。windows 和 android 分别提供原生网络、调度、权限与外部浏览器操作。浏览器直接打开 HTML 无法使用原生能力。
- 可选维护脚本需 Python、requests 和 Pillow。icons.py 绘制图标。venues.py 采集论文元数据，index-papers.py 离线生成索引。它们面向当前收录年份，更新会议年度时还需要核对论文集格式、来源映射、年份和测试预期。collect.py 与 index-seed.cjs 是首次生成科普选读时的辅助脚本，导读与具体标题绑定，不应在更新订阅数据后直接覆盖。

## 验证方式

```powershell
./scripts/windows.ps1 -Smoke
Start-Process -FilePath .build\Yanzhou-Smoke.exe -WindowStyle Hidden -Wait
Get-Content .build\smoke\tests.txt -Encoding utf8
```

Windows 集成测试使用自己的 WebView2 配置，定时器走真实业务路径，通知交给测试记录器。该测试要求网络可用，不改变用户自动启动项。测试日志及界面截图在 .build/smoke。开发版 Windows 程序用 -QA 构建。

安卓模拟器验证为可选开发步骤。用 `./scripts/prepare.ps1 -Emulator` 准备镜像，再执行 `./scripts/phone-test.ps1 -Boot`，等待启动并执行 `./scripts/phone-test.ps1 -Install`。测试设备为 emulator-5582，ADB 本地服务端口 5041。UI 验证后可在独立模拟器内使用 tests/android 的仪器测试，它会覆盖模拟器的研舟提醒配置。结束时运行 `./scripts/phone-test.ps1 -Stop`。该测试包不随应用分发。

[查看本次验证记录](验证记录.md)
