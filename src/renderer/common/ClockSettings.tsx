/** Settings of a clock face, used by the new tab page's Customize panel and the widget panel. */
import { CLOCK_FACES, CLOCK_FACE_LABELS, COMMON_ZONES, zoneCity, type ClockSettings } from '@shared/clock';
import { useT } from './i18n';

export function ClockSettingsEditor({ value, onChange }: { value: ClockSettings; onChange: (next: ClockSettings) => void }) {
  const { t } = useT();
  const set = (patch: Partial<ClockSettings>) => onChange({ ...value, ...patch });
  const row = 'flex items-center gap-2 text-xs';
  return (
    <div className="flex flex-col gap-2" data-testid="clock-settings">
      <div className="grid grid-cols-2 gap-1">
        {CLOCK_FACES.map((face) => (
          <button key={face} data-face={face} aria-pressed={value.face === face} className={`ae-btn !h-7 !text-xs ${value.face === face ? 'primary' : 'subtle'}`} onClick={() => set({ face })}>
            {t(CLOCK_FACE_LABELS[face])}
          </button>
        ))}
      </div>
      <label className={row}>
        <span className="w-24 text-muted">{t('Hours')}</span>
        <select className="ae-input !h-7 !text-xs" value={value.hours} onChange={(e) => set({ hours: e.target.value as ClockSettings['hours'] })}>
          <option value="auto">{t('As in the language')}</option>
          <option value="24">{t('24 hours')}</option>
          <option value="12">{t('12 hours')}</option>
        </select>
      </label>
      <label className={row}>
        <input type="checkbox" checked={value.seconds} onChange={(e) => set({ seconds: e.target.checked })} /> {t('Show seconds')}
      </label>
      <label className={row}>
        <input type="checkbox" checked={value.animations} onChange={(e) => set({ animations: e.target.checked })} /> {t('Animations')}
      </label>
      <label className={row}>
        <span className="w-24 text-muted">{t('Size')}</span>
        <input type="range" className="ae-range" aria-label={t('Clock size')} min={0.6} max={1.6} step={0.05} value={value.size} onChange={(e) => set({ size: Number(e.target.value) })} />
      </label>
      <label className={row}>
        <span className="w-24 text-muted">{t('Opacity')}</span>
        <input type="range" className="ae-range" aria-label={t('Clock opacity')} min={0.3} max={1} step={0.05} value={value.opacity} onChange={(e) => set({ opacity: Number(e.target.value) })} />
      </label>
      <label className={row}>
        <input type="checkbox" checked={value.color !== null} onChange={(e) => set({ color: e.target.checked ? '#7c9cff' : null })} /> {t('Own colour')}
        {value.color !== null ? <input type="color" aria-label={t('Clock colour')} value={/^#[0-9a-f]{6}$/i.test(value.color) ? value.color : '#7c9cff'} onChange={(e) => set({ color: e.target.value })} className="w-7 h-7 rounded border border-ae-border bg-transparent p-0" /> : null}
      </label>
      <label className={row}>
        <span className="w-24 text-muted">{t('Font')}</span>
        <select className="ae-input !h-7 !text-xs" value={value.font} onChange={(e) => set({ font: e.target.value as ClockSettings['font'] })}>
          <option value="inter">Inter</option>
          <option value="system">{t('System')}</option>
          <option value="mono">{t('Monospace')}</option>
          <option value="serif">{t('Serif')}</option>
        </select>
      </label>
      <label className={row}>
        <span className="w-24 text-muted">{t('Time zone')}</span>
        <select className="ae-input !h-7 !text-xs" value={value.timeZone ?? ''} onChange={(e) => set({ timeZone: e.target.value || null })}>
          <option value="">{t('This computer')}</option>
          {COMMON_ZONES.map((z) => (
            <option key={z} value={z}>
              {zoneCity(z)}
            </option>
          ))}
        </select>
      </label>
      {value.face === 'world' ? (
        <label className={row}>
          <span className="w-24 text-muted">{t('Second city')}</span>
          <select className="ae-input !h-7 !text-xs" value={value.secondZone} onChange={(e) => set({ secondZone: e.target.value })}>
            {COMMON_ZONES.map((z) => (
              <option key={z} value={z}>
                {zoneCity(z)}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <label className={row}>
        <span className="w-24 text-muted">{t('Position')}</span>
        <select className="ae-input !h-7 !text-xs" value={value.align} onChange={(e) => set({ align: e.target.value as ClockSettings['align'] })}>
          <option value="left">{t('Left')}</option>
          <option value="center">{t('Centre')}</option>
          <option value="right">{t('Right')}</option>
        </select>
      </label>
    </div>
  );
}
