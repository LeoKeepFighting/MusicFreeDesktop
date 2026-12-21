/**
 * autoUpdate — 跨进程共享类型
 */

/** 更新阶段：下载 / 校验 / 安装 */
export type AutoUpdatePhase = 'downloading' | 'verifying' | 'installing';

/** 主进程推送给渲染进程的进度事件 */
export interface IAutoUpdateProgress {
    phase: AutoUpdatePhase;
    /** 下载进度 0–100（仅 downloading 阶段有意义） */
    percent: number;
    /** 已下载字节数 */
    received?: number;
    /** 总字节数（取不到时为 undefined） */
    total?: number;
}
