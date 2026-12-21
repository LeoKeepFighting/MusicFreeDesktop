/** IPC 通道 */
export const IPC = {
    AUTO_UPDATE: '@infra/autoUpdate/auto-update',
    AUTO_UPDATE_PROGRESS: '@infra/autoUpdate/auto-update-progress',
} as const;

/** contextBridge key */
export const CONTEXT_BRIDGE_KEY = '@infra/autoUpdate';

/** 个人 fork 仓库：安装包与校验和从该仓库的 Releases 获取 */
export const FORK_REPO = 'LeoKeepFighting/MusicFreeDesktop';

/** 安装包直链模板，按顺序尝试：直连优先，失败后走镜像 */
export const INSTALLER_URL_TEMPLATES = [
    'https://github.com/{repo}/releases/download/v{version}/MusicFree-{version}-win32-x64-setup.exe',
    'https://gh-proxy.com/https://github.com/{repo}/releases/download/v{version}/MusicFree-{version}-win32-x64-setup.exe',
    'https://gh-proxy.org/https://github.com/{repo}/releases/download/v{version}/MusicFree-{version}-win32-x64-setup.exe',
    'https://hk.gh-proxy.org/https://github.com/{repo}/releases/download/v{version}/MusicFree-{version}-win32-x64-setup.exe',
];

/** SHA256 校验和文件模板，与安装包同样的镜像策略 */
export const SHA256_URL_TEMPLATES = [
    'https://github.com/{repo}/releases/download/v{version}/SHA256SUMS.txt',
    'https://gh-proxy.com/https://github.com/{repo}/releases/download/v{version}/SHA256SUMS.txt',
    'https://gh-proxy.org/https://github.com/{repo}/releases/download/v{version}/SHA256SUMS.txt',
    'https://hk.gh-proxy.org/https://github.com/{repo}/releases/download/v{version}/SHA256SUMS.txt',
];
