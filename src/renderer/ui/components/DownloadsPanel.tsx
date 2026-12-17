import { Download, FolderOpen, X } from 'lucide-react';
import { DownloadItem } from '@common/DownloadItem';
import type { DownloadInfo } from '@shared/types';
import { call } from '@common/api';
import { useT } from '@common/i18n';
import { Empty } from '@common/ui';
import { useUi } from '../store';

export { formatBytes, downloadStatusText } from '@shared/downloads';

export function DownloadRow({ d }: { d: DownloadInfo }) {
  return <DownloadItem d={d} compact icon={<Download size={15} className="text-muted shrink-0" />} />;
}

export function DownloadsPanel() {
  const downloads = useUi((s) => s.downloads);
  const { t } = useT();
  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-2 px-3 h-11 shrink-0">
        <span className="font-medium text-[13px] flex-1">{t('Downloads')}</span>
        <button className="ae-btn subtle !h-7 text-[12px]" onClick={() => void call('downloads:clear')}>
          {t('Clear finished')}
        </button>
        <button className="ae-icon-btn !w-7 !h-7" aria-label={t('Open downloads folder')} title={t('Open downloads folder')} onClick={() => void call('downloads:openFolder')}>
          <FolderOpen size={14} />
        </button>
        <button className="ae-btn subtle !h-7 text-[12px]" onClick={() => void call('command:run', 'downloads.open')}>
          {t('Open page')}
        </button>
        <button className="ae-icon-btn !w-7 !h-7" aria-label={t('Close downloads')} onClick={() => useUi.getState().set({ sidePanel: null })}>
          <X size={15} />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-1.5 pb-2">
        {downloads.length === 0 ? <Empty icon={<Download size={22} />} title={t('No downloads yet')} /> : null}
        {[...downloads].sort((a, b) => b.startedAt - a.startedAt).map((d) => (
          <DownloadRow key={d.id} d={d} />
        ))}
      </div>
    </div>
  );
}
