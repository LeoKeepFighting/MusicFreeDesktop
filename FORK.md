# 个人 Fork 说明

本仓库是 [maotoumao/MusicFreeDesktop](https://github.com/maotoumao/MusicFreeDesktop) 的个人 fork，仅自用，目标：**应用内自动更新 + 自动跟随上游新版本**。

## 与上游的差异

| 位置 | 改动 |
| --- | --- |
| `src/infra/autoUpdate/` | 新增模块：应用内自动更新（下载 → SHA256 校验 → Inno Setup 静默覆盖安装） |
| `src/types/infra/autoUpdate/` | 新增：autoUpdate 跨进程类型 |
| `src/infra/systemUtil/common/constant.ts` | `UPDATE_SOURCES` 改为指向本仓库 master 的 `release/version.json` |
| `src/renderer/.../modals/UpdateModal/` | 更新弹窗新增「自动更新」按钮与下载进度显示（原下载按钮保留为手动回退） |
| `src/main/index.ts`、`src/preload/main.ts` | 装配 autoUpdate 模块（各一行） |
| `res/lang/*.json` | 新增 `app.auto_update*` 文案（三语） |
| `.github/workflows/fork-sync-release.yml` | 新增：跟版发布流水线 |

刻意不改 `CHANGELOG.md`（避免每次合并上游时冲突）；fork 的变更记录以本文件与提交信息为准。

## 自动更新闭环

1. 上游发布新正式版 → fork 的定时工作流（每 6 小时，或手动 `gh workflow run fork-sync-release.yml`）检测到后：合并 `upstream/master` → 构建 Windows 安装包 → 在本仓库发布 Release（`vX.Y.Z`，含 `SHA256SUMS.txt`）→ 更新本仓库 master 的 `release/version.json`。
2. 本机 App 启动时从本仓库的 version.json 检查到新版本 → 更新弹窗点「自动更新」→ 应用内下载安装包（直连 github.com，失败自动切 gh-proxy 镜像）→ 校验 SHA256 → 静默覆盖安装到原目录（AppId 与官方一致，见仓库 secret `MYAPPID`）→ 应用退出，安装完成后即为带自动更新功能的新版。

安装包直链规则（`src/infra/autoUpdate/common/constant.ts`）：
`https://github.com/LeoKeepFighting/MusicFreeDesktop/releases/download/v{版本}/MusicFree-{版本}-win32-x64-setup.exe`

## 维护须知

- **合并冲突**：工作流在合并 `upstream/master` 冲突时会失败。处理：本地 `git fetch upstream && git merge upstream/master`，手动解决后推送，再重跑工作流（可加 `force=true` 强制构建）。冲突高发区：`res/lang/*.json`、`UpdateModal`。
- **同版本重建**：force 模式会先删除同 tag 的旧 Release 再重建。
- **校验和**：安装包旁发布 `SHA256SUMS.txt`，App 下载后校验，不一致则拒绝安装。
- **回退官方**：直接运行官方安装包即可覆盖（AppId 相同）；回退后将失去应用内自动更新，需重新打本 fork 的补丁或改回 `UPDATE_SOURCES`。
- 上游代码版权归 maotoumao 所有，本 fork 沿用 AGPL-3.0-only 协议。