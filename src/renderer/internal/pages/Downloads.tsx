import { Download, FolderOpen } from 'lucide-react';
import { DownloadItem } from '@common/DownloadItem';
import { useEffect, useState } from 'react';
import type { DownloadInfo } from '@shared/types';
import { call, on } from '@common/api';
import { useT } from '@common/i18n';
import { Empty } from '@common/ui';
import { PageHeader } from '../Shell';

import { DOWNLOAD_CATEGORIES, DOWNLOAD_CATEGORY_LABELS, downloadCategory, type DownloadCategory } from '@shared/downloads';

export { formatBytes } from '@shared/downloads';

export default function Downloads() {
  const { t } = useT();
  const [items, setItems] = useState<DownloadInfo[]>([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<DownloadCategory | 'all'>('all');
  useEffect(() => {
    void call('downloads:list').then(setItems);
    return on('downloads', setItems);
  }, []);
  const shown = items
    .filter((d) => !query || d.filename.toLowerCase().includes(query.toLowerCase()) || d.url.includes(query))
    .filter((d) => category === 'all' || downloadCategory(d.filename) === category)
    .sort((a, b) => b.startedAt - a.startedAt);
  const counts = new Map<DownloadCategory, number>();
  for (const d of items) counts.set(downloadCategory(d.filename), (counts.get(downloadCategory(d.filename)) ?? 0) + 1);
  return (
    <div className="max-w-4xl mx-auto px-8 py-10">
      <PageHeader
        title={t('Downloads')}
        icon={<Download size={26} />}
        actions={
          <div className="flex gap-2">
            <input className="ae-input !w-64" placeholder={t('Search downloads')} value={query} onChange={(e) => setQuery(e.target.value)} />
            <button className="ae-btn subtle" onClick={() => void call('downloads:openFolder')}>
              <FolderOpen /> {t('Open folder')}
            </button>
            <button className="ae-btn subtle" onClick={() => void call('downloads:clear')}>
              {t('Clear finished')}
            </button>
          </div>
        }
      />
      <div className="flex flex-wrap gap-1.5 mb-3" data-testid="download-categories">
        <button className={`ae-btn !h-7 ${category === 'all' ? 'primary' : 'subtle'}`} aria-pressed={category === 'all'} onClick={() => setCategory('all')}>
          {t('All')} · {items.length}
        </button>
        {DOWNLOAD_CATEGORIES.filter((c) => counts.get(c)).map((c) => (
          <button key={c} data-category={c} className={`ae-btn !h-7 ${category === c ? 'primary' : 'subtle'}`} aria-pressed={category === c} onClick={() => setCategory(c)}>
            {t(DOWNLOAD_CATEGORY_LABELS[c])} · {counts.get(c)}
          </button>
        ))}
      </div>
      <div className="glass rim ae-card p-2">
        {shown.length === 0 ? <Empty icon={<Download size={24} />} title={t('No downloads')} /> : null}
        {shown.map((d) => (
          <DownloadItem key={d.id} d={d} />
        ))}
      </div>
    </div>
  );
}
