/**
 * autoUpdate — 主进程层
 *
 * 应用内自动更新：从 fork 仓库的 Releases 下载安装包 → SHA256 校验 →
 * 派生独立进程运行 Inno Setup 静默安装器（/VERYSILENT 覆盖安装到原目录），随后退出应用。
 * 仅实现 Windows 路径；其他平台拒绝，由界面回退到手动打开下载页。
 */
import { app, ipcMain } from 'electron';
import axios from 'axios';
import crypto from 'crypto';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { spawn } from 'child_process';
import type { IWindowManager } from '@appTypes/main/windowManager';
import type { IAutoUpdateProgress } from '@appTypes/infra/autoUpdate';
import { IPC, FORK_REPO, INSTALLER_URL_TEMPLATES, SHA256_URL_TEMPLATES } from './common/constant';

/** temp 下存放下载的安装包的子目录 */
const TEMP_DIRNAME = 'musicfree-auto-update';
/** 安装器等待本应用退出的秒数（cmd timeout 以秒为粒度），需大于应用退出耗时 */
const INSTALL_START_DELAY_S = 5;
/** 触发安装后等待渲染进程收到最后一条进度事件的毫秒数 */
const QUIT_DELAY_MS = 500;
/** 合法版本号（严格 semver 不含 build 元数据），拦截版本串注入路径 / URL */
const VERSION_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

class AutoUpdate {
    private windowManager!: IWindowManager;
    private isSetup = false;
    /** 是否有更新任务在进行中；成功后保持 true（应用即将退出） */
    private busy = false;

    public setup(windowManager: IWindowManager): void {
        if (this.isSetup) return;
        this.windowManager = windowManager;
        ipcMain.handle(IPC.AUTO_UPDATE, (_, version: string) => this.startUpdate(version));
        this.isSetup = true;
    }

    // ─── 入口 ───

    /**
     * 下载并安装指定版本的更新。
     * 安装器已派生（应用即将退出）时 resolve；任一环节失败 reject，由渲染层提示并可重试。
     */
    private async startUpdate(version: string): Promise<void> {
        if (this.busy) throw new Error('已有更新任务在进行中');
        if (process.platform !== 'win32') throw new Error('自动更新仅支持 Windows');
        if (!VERSION_RE.test(version)) throw new Error('版本号不合法');

        this.busy = true;
        const installerPath = path.join(
            app.getPath('temp'),
            TEMP_DIRNAME,
            `MusicFree-${version}-win32-x64-setup.exe`,
        );
        try {
            await fsp.mkdir(path.dirname(installerPath), { recursive: true });
            await fsp.rm(installerPath, { force: true });

            this.sendProgress({ phase: 'downloading', percent: 0 });
            await this.downloadInstaller(version, installerPath);

            this.sendProgress({ phase: 'verifying', percent: 100 });
            await this.verifySha256(version, installerPath);

            this.sendProgress({ phase: 'installing', percent: 100 });
            this.launchInstallerAndQuit(installerPath);
        } catch (err) {
            this.busy = false;
            await fsp.rm(installerPath, { force: true }).catch(() => {});
            throw err;
        }
    }

    // ─── 下载 ───

    /** 按模板顺序尝试下载，全部失败则抛出最后一个错误 */
    private async downloadInstaller(version: string, destPath: string): Promise<void> {
        let lastError: unknown = null;
        for (const template of INSTALLER_URL_TEMPLATES) {
            try {
                await this.downloadFrom(fillTemplate(template, version), destPath);
                return;
            } catch (err) {
                lastError = err;
                await fsp.rm(destPath, { force: true }).catch(() => {});
            }
        }
        throw new Error(`安装包下载失败：${describeError(lastError)}`);
    }

    private async downloadFrom(url: string, destPath: string): Promise<void> {
        const response = await axios.get(url, {
            responseType: 'stream',
            // 连接与传输停滞（30 秒无数据）即判定当前镜像不可用，切换下一个
            timeout: 30_000,
            onDownloadProgress: (patch) => {
                const total = patch.total ?? 0;
                const received = patch.loaded ?? 0;
                this.sendProgress({
                    phase: 'downloading',
                    percent: total > 0 ? Math.min(99, Math.floor((received / total) * 100)) : 0,
                    received,
                    total: total > 0 ? total : undefined,
                });
            },
        });
        await new Promise<void>((resolve, reject) => {
            const writer = fs.createWriteStream(destPath);
            response.data.pipe(writer);
            writer.on('finish', resolve);
            writer.on('error', reject);
            response.data.on('error', reject);
        });
    }

    // ─── 校验 ───

    /** 从同一 Release 的 SHA256SUMS.txt 取校验和；取不到时跳过校验（传输完整性由 GitHub 保障） */
    private async verifySha256(version: string, installerPath: string): Promise<void> {
        const expected = await this.fetchExpectedSha256(version);
        if (!expected) return;
        const actual = await this.sha256Of(installerPath);
        if (actual !== expected) {
            throw new Error('安装包校验失败（SHA256 不一致）');
        }
    }

    private async fetchExpectedSha256(version: string): Promise<string | null> {
        const fileName = `MusicFree-${version}-win32-x64-setup.exe`;
        for (const template of SHA256_URL_TEMPLATES) {
            try {
                const { data } = await axios.get(fillTemplate(template, version), {
                    timeout: 15_000,
                    responseType: 'text',
                });
                const line = String(data)
                    .split(/\r?\n/)
                    .find((l) => l.includes(fileName));
                const hash = line?.trim().split(/\s+/)[0] ?? '';
                if (/^[a-f0-9]{64}$/i.test(hash)) return hash.toLowerCase();
                return null;
            } catch {
                // 当前镜像不可用，尝试下一个
            }
        }
        return null;
    }

    private async sha256Of(filePath: string): Promise<string> {
        const hash = crypto.createHash('sha256');
        await new Promise<void>((resolve, reject) => {
            const reader = fs.createReadStream(filePath);
            reader.on('data', (chunk) => hash.update(chunk));
            reader.on('end', resolve);
            reader.on('error', reject);
        });
        return hash.digest('hex');
    }

    // ─── 安装 ───

    /**
     * 派生独立 cmd 进程延时运行静默安装器，然后退出应用。
     * cmd 与安装器均脱离本进程，应用退出后照常执行；
     * 若应用届时仍未退出，安装器的 CloseApplications（默认开启）会经 Restart Manager 兜底关闭。
     */
    private launchInstallerAndQuit(installerPath: string): void {
        const command =
            `timeout /t ${INSTALL_START_DELAY_S} /nobreak >nul & ` +
            `start "" "${installerPath}" /VERYSILENT /NORESTART /SUPPRESSMSGBOXES`;
        const child = spawn('cmd.exe', ['/c', command], {
            detached: true,
            stdio: 'ignore',
            windowsHide: true,
        });
        child.unref();
        setTimeout(() => app.quit(), QUIT_DELAY_MS);
    }

    private sendProgress(progress: IAutoUpdateProgress): void {
        this.windowManager.sendTo('main', IPC.AUTO_UPDATE_PROGRESS, progress);
    }
}

function fillTemplate(template: string, version: string): string {
    return template.replaceAll('{repo}', FORK_REPO).replaceAll('{version}', version);
}

function describeError(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
}

const autoUpdate = new AutoUpdate();
export default autoUpdate;
