/**
 * autoUpdate — Preload 层
 *
 * 通过 contextBridge 向渲染进程暴露应用内自动更新 API。仅主窗口 preload 引入。
 */
import { contextBridge, ipcRenderer } from 'electron';
import { IPC, CONTEXT_BRIDGE_KEY } from './common/constant';
import type { IAutoUpdateProgress } from '@appTypes/infra/autoUpdate';

const mod = {
    /** 开始自动更新：安装器已派生（应用即将退出）时 resolve，失败 reject */
    start: (version: string): Promise<void> => ipcRenderer.invoke(IPC.AUTO_UPDATE, version),
    /** 订阅更新进度事件 */
    onProgress: (callback: (progress: IAutoUpdateProgress) => void) => {
        ipcRenderer.on(IPC.AUTO_UPDATE_PROGRESS, (_evt, progress: IAutoUpdateProgress) =>
            callback(progress),
        );
    },
};

contextBridge.exposeInMainWorld(CONTEXT_BRIDGE_KEY, mod);
