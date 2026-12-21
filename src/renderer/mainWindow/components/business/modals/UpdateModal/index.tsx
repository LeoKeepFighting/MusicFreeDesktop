import { useState, useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@common/cn';
import Modal from '@renderer/mainWindow/components/ui/Modal';
import { Button } from '@renderer/mainWindow/components/ui/Button';
import { Badge } from '@renderer/mainWindow/components/ui/Badge';
import { CheckboxGroup } from '@renderer/mainWindow/components/ui/CheckboxGroup';
import { ProgressBar } from '@renderer/mainWindow/components/ui/ProgressBar';
import { syncKV } from '@renderer/common/kvStore';
import systemUtil from '@infra/systemUtil/renderer';
import autoUpdate from '@infra/autoUpdate/renderer';
import type { IUpdateInfo } from '@appTypes/infra/systemUtil';
import { pickChangeLog, splitChangeLogTag } from './changeLog';
import './index.scss';

export interface UpdateModalProps {
    close: () => void;
    /** 更新详情（version / changeLog / changeLogEn / download） */
    updateInfo: NonNullable<IUpdateInfo['update']>;
}

/** 自动更新按钮状态机：idle → downloading → verifying → installing（应用退出）；失败进入 error，可重试 */
type AutoUpdateState =
    | { phase: 'idle' }
    | { phase: 'downloading'; percent: number }
    | { phase: 'verifying' }
    | { phase: 'installing' }
    | { phase: 'error'; message: string };

/**
 * UpdateModal — 软件更新提示弹窗（业务组件）
 *
 * 启动时检测到新版本后弹出，展示版本号、更新日志和下载链接。
 * 用户可勾选"不再提示此版本"，将版本号写入 localStorage，
 * 下次启动时跳过该版本（及更低版本）的提示。
 * 「自动更新」按钮触发应用内更新：下载 → 校验 → 静默覆盖安装，期间应用会关闭；
 * 原下载链接按钮保留为手动回退。
 */
export default function UpdateModal({ close, updateInfo }: UpdateModalProps) {
    const { t, i18n } = useTranslation();
    const { version, download } = updateInfo;
    const changeLog = pickChangeLog(updateInfo, i18n.language);

    const [skipChecked, setSkipChecked] = useState(
        () => syncKV.get('update.skipVersion') === version,
    );
    const [autoState, setAutoState] = useState<AutoUpdateState>({ phase: 'idle' });

    useEffect(() => {
        autoUpdate.onProgress((progress) => {
            if (progress.phase === 'downloading') {
                setAutoState({ phase: 'downloading', percent: progress.percent });
            } else if (progress.phase === 'verifying') {
                setAutoState({ phase: 'verifying' });
            } else {
                setAutoState({ phase: 'installing' });
            }
        });
    }, []);

    const handleSkipChange = useCallback(
        (value: string[]) => {
            const checked = value.includes('skip');
            setSkipChecked(checked);
            if (checked) {
                syncKV.set('update.skipVersion', version);
            } else {
                syncKV.remove('update.skipVersion');
            }
        },
        [version],
    );

    const handleDownload = useCallback(
        (url: string) => {
            systemUtil.openExternal(url);
            close();
        },
        [close],
    );

    const autoBusy =
        autoState.phase === 'downloading' ||
        autoState.phase === 'verifying' ||
        autoState.phase === 'installing';

    const handleAutoUpdate = useCallback(async () => {
        setAutoState({ phase: 'downloading', percent: 0 });
        try {
            // 安装器派生后 resolve，应用随后退出；失败在此捕获并允许重试
            await autoUpdate.start(version);
        } catch (err) {
            setAutoState({
                phase: 'error',
                message: err instanceof Error ? err.message : String(err),
            });
        }
    }, [version]);

    const autoUpdateLabel =
        autoState.phase === 'downloading'
            ? t('app.auto_update_downloading', { percent: autoState.percent })
            : autoState.phase === 'verifying'
              ? t('app.auto_update_verifying')
              : autoState.phase === 'installing'
                ? t('app.auto_update_installing')
                : t('app.auto_update');

    const hasDownload = download && download.length > 0;

    return (
        <Modal
            open
            onClose={close}
            title={t('app.new_version_found', { version })}
            size="sm"
            footer={
                <div className="update-modal__footer">
                    <CheckboxGroup
                        value={skipChecked ? ['skip'] : []}
                        options={[{ value: 'skip', label: t('app.skip_version') }]}
                        onChange={handleSkipChange}
                    />
                    <div className="update-modal__actions">
                        <Button
                            variant="primary"
                            size="sm"
                            onClick={handleAutoUpdate}
                            loading={autoBusy}
                        >
                            {autoUpdateLabel}
                        </Button>
                        {hasDownload &&
                            download.map((url, i) => (
                                <Button
                                    key={url}
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => handleDownload(url)}
                                    disabled={autoBusy}
                                >
                                    {download.length > 1
                                        ? t('app.download_link', { index: i + 1 })
                                        : t('app.go_download')}
                                </Button>
                            ))}
                    </div>
                </div>
            }
        >
            {autoState.phase === 'downloading' && (
                <div className="update-modal__auto-progress">
                    <ProgressBar value={autoState.percent} variant="thick" interactive={false} />
                </div>
            )}
            {autoState.phase === 'error' && (
                <p className="update-modal__auto-error">
                    {t('app.auto_update_failed', { reason: autoState.message })}
                </p>
            )}
            <p className="update-modal__hint">{t('app.auto_update_hint')}</p>
            {changeLog.length > 0 && (
                <ul className="update-modal__changelog">
                    {changeLog.map((item, i) => {
                        const { tag, text } = splitChangeLogTag(item);
                        return (
                            // li 是 display: contents，Electron 22 的无障碍树会丢掉它的列表项角色，显式补上
                            <li key={i} role="listitem" className="update-modal__changelog-item">
                                {tag && (
                                    <Badge className="update-modal__changelog-tag">{tag}</Badge>
                                )}
                                <span
                                    className={cn(
                                        'update-modal__changelog-text',
                                        !tag && 'update-modal__changelog-text--full',
                                    )}
                                >
                                    {text}
                                </span>
                            </li>
                        );
                    })}
                </ul>
            )}
        </Modal>
    );
}
