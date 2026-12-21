/**
 * autoUpdate — 渲染进程层
 *
 * 提供类型安全的应用内自动更新 API。
 */
import { CONTEXT_BRIDGE_KEY } from './common/constant';
import type { IAutoUpdateProgress } from '@appTypes/infra/autoUpdate';

// ─── Preload Bridge ───

interface IMod {
    start(version: string): Promise<void>;
    onProgress(callback: (progress: IAutoUpdateProgress) => void): void;
}

const mod = window[CONTEXT_BRIDGE_KEY as any] as unknown as IMod;

// ─── 模块实现 ───

class AutoUpdateRenderer {
    /**
     * 开始自动更新：下载 → 校验 → 静默安装（安装器启动后应用退出）。
     * 任一环节失败 reject，调用方应展示错误并允许重试。
     */
    public start(version: string): Promise<void> {
        return mod.start(version);
    }

    /** 订阅更新进度事件 */
    public onProgress(callback: (progress: IAutoUpdateProgress) => void): void {
        mod.onProgress(callback);
    }
}

const autoUpdate = new AutoUpdateRenderer();
export default autoUpdate;
