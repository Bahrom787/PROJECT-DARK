/**
 * Eight clock faces drawn by Aether itself (no images): Analog Classic, Digital Minimal, Flip,
 * OLED, Glass, Neon, World and Focus. Used by the new tab page and the widget panel.
 */
import { useEffect, useState, type CSSProperties } from 'react';
import { clockParts, hour12Setting, validZone, zoneCity, type ClockSettings } from '@shared/clock';
import { useT } from './i18n';

const FONTS: Record<ClockSettings['font'], string> = {
  inter: 'var(--ae-font)',
  mono: "'JetBrains Mono', 'Cascadia Code', 'SF Mono', Consolas, monospace",
  serif: "'Iowan Old Style', 'Palatino Linotype', Georgia, serif",
  system: "system-ui, -apple-system, 'Segoe UI', sans-serif",
};

/** The current time, refreshed every `ms` (aligned to whole seconds), or never when paused. */
export function useClockNow(ms: number | null): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (ms === null) return;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      setNow(new Date());
      timer = setTimeout(tick, ms - (Date.now() % Math.min(ms, 1000)));
    };
    timer = setTimeout(tick, ms - (Date.now() % Math.min(ms, 1000)));
    return () => clearTimeout(timer);
  }, [ms]);
  return now;
}

function Analog({ hours, minutes, seconds, showSeconds, color, smooth }: { hours: number; minutes: number; seconds: number; showSeconds: boolean; color: string; smooth: boolean }) {
  const hourAngle = ((hours % 12) + minutes / 60) * 30;
  const minuteAngle = (minutes + seconds / 60) * 6;
  const secondAngle = seconds * 6;
  const hand = (angle: number, length: number, width: number, stroke: string) => (
    <line x1="50" y1="50" x2="50" y2={50 - length} stroke={stroke} strokeWidth={width} strokeLinecap="round" transform={`rotate(${angle} 50 50)`} style={smooth ? { transition: 'transform 0.25s' } : undefined} />
  );
  return (
    <svg viewBox="0 0 100 100" className="h-full max-h-full aspect-square" role="img" aria-hidden>
      <circle cx="50" cy="50" r="47" fill="none" stroke="var(--ae-border)" strokeWidth="2" />
      {Array.from({ length: 12 }, (_, i) => (
        <line key={i} x1="50" y1="6" x2="50" y2={i % 3 === 0 ? 13 : 10} stroke={color} strokeOpacity={i % 3 === 0 ? 0.9 : 0.45} strokeWidth={i % 3 === 0 ? 2.2 : 1.4} transform={`rotate(${i * 30} 50 50)`} />
      ))}
      {hand(hourAngle, 24, 3.6, color)}
      {hand(minuteAngle, 35, 2.4, color)}
      {showSeconds ? hand(secondAngle, 38, 1, 'var(--ae-accent)') : null}
      <circle cx="50" cy="50" r="2.4" fill="var(--ae-accent)" />
    </svg>
  );
}

function FlipDigit({ digit, animate }: { digit: string; animate: boolean }) {
  return (
    <span
      key={animate ? digit : undefined}
      className={`inline-grid place-items-center rounded-md bg-[var(--ae-raised)] shadow-inner px-[0.12em] min-w-[0.72em] ${animate ? 'ae-flip' : ''}`}
      style={{ boxShadow: 'inset 0 -1px 0 rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.08)' }}
    >
      {digit}
    </span>
  );
}

export function ClockFace({ settings, now, compact = false, testId }: { settings: ClockSettings; now: Date; compact?: boolean; testId?: string }) {
  const { locale, t } = useT();
  const hour12 = hour12Setting(settings.hours);
  const local = clockParts(now, locale, settings.timeZone, hour12);
  const color = settings.color ?? (settings.face === 'neon' ? 'var(--ae-accent)' : 'var(--ae-text)');
  const scale = settings.size * (compact ? 0.62 : 1);
  const align = settings.align === 'left' ? 'items-start text-left' : settings.align === 'right' ? 'items-end text-right' : 'items-center text-center';
  const base: CSSProperties = { opacity: settings.opacity, fontFamily: FONTS[settings.font], color };
  const secondsText = settings.seconds ? `:${String(local.seconds).padStart(2, '0')}` : '';
  const zoneLabel = validZone(settings.timeZone) ? zoneCity(settings.timeZone as string) : null;
  const big = { fontSize: `${3 * scale}rem`, lineHeight: 1 };

  let body;
  switch (settings.face) {
    case 'analog':
      body = (
        <div className="h-full w-full flex justify-center py-1" style={{ maxHeight: `${9 * scale}rem` }}>
          <Analog hours={local.hours} minutes={local.minutes} seconds={local.seconds} showSeconds={settings.seconds} color={color} smooth={settings.animations} />
        </div>
      );
      break;
    case 'flip':
      body = (
        <div className="flex gap-1 font-semibold tabular-nums" style={big}>
          {[...local.hm, ...(settings.seconds ? secondsText : '')].map((ch, i) => (ch === ':' ? <span key={i} className="opacity-60">:</span> : <FlipDigit key={i} digit={ch} animate={settings.animations} />))}
        </div>
      );
      break;
    case 'oled': {
      // Shifts a few pixels every minute so a still screen does not keep one spot lit.
      const shift = (local.minutes % 5) - 2;
      body = (
        <div className="rounded-xl px-4 py-3" style={{ background: '#000', transform: `translate(${shift}px, ${-shift}px)` }}>
          <div className="font-light tabular-nums" style={{ ...big, color: settings.color ?? 'rgba(255,255,255,0.82)' }}>
            {local.hm}
            <span className="text-[0.45em] opacity-60">{secondsText}</span>
          </div>
        </div>
      );
      break;
    }
    case 'glass':
      body = (
        <div className="glass rim rounded-2xl px-5 py-3">
          <div className="font-semibold tabular-nums tracking-tight" style={big}>
            {local.hm}
            <span className="text-[0.4em] opacity-60">{secondsText}</span>
          </div>
        </div>
      );
      break;
    case 'neon': {
      const glow = settings.animations ? 'ae-neon' : '';
      body = (
        <div className={`font-semibold tabular-nums tracking-wide ${glow}`} style={{ ...big, textShadow: `0 0 6px ${color}, 0 0 18px ${color}, 0 0 36px ${color}` }}>
          {local.hm}
          <span className="text-[0.45em]">{secondsText}</span>
        </div>
      );
      break;
    }
    case 'world': {
      const other = clockParts(now, locale, settings.secondZone, hour12);
      body = (
        <div className={`flex gap-6 ${compact ? 'flex-col gap-1' : ''}`}>
          {[
            { label: zoneLabel ?? t('Here'), parts: local },
            { label: zoneCity(settings.secondZone), parts: other },
          ].map(({ label, parts }) => (
            <div key={label} className="flex flex-col">
              <span className="text-xs text-muted">{label}</span>
              <span className="font-semibold tabular-nums" style={{ fontSize: `${2.2 * scale}rem`, lineHeight: 1.05 }}>
                {parts.hm}
                {parts.dayPeriod ? <span className="text-[0.4em] ml-1 opacity-70">{parts.dayPeriod}</span> : null}
              </span>
            </div>
          ))}
        </div>
      );
      break;
    }
    case 'focus': {
      const minuteOfHour = local.minutes + local.seconds / 60;
      const r = 42;
      const length = 2 * Math.PI * r;
      body = (
        <div className="relative grid place-items-center" style={{ width: `${8 * scale}rem`, height: `${8 * scale}rem` }}>
          <svg viewBox="0 0 100 100" className="absolute inset-0" aria-hidden>
            <circle cx="50" cy="50" r={r} fill="none" stroke="var(--ae-border)" strokeWidth="3" />
            <circle cx="50" cy="50" r={r} fill="none" stroke="var(--ae-accent)" strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(minuteOfHour / 60) * length} ${length}`} transform="rotate(-90 50 50)" />
          </svg>
          <div className="font-medium tabular-nums" style={{ fontSize: `${1.9 * scale}rem` }}>
            {local.hm}
          </div>
        </div>
      );
      break;
    }
    default:
      body = (
        <div className="font-extralight tabular-nums tracking-tight" style={big}>
          {local.hm}
          {local.dayPeriod ? <span className="text-[0.35em] ml-1 opacity-70">{local.dayPeriod}</span> : null}
          <span className="text-[0.4em] opacity-55">{secondsText}</span>
        </div>
      );
  }
  return (
    <div className={`h-full w-full flex flex-col justify-center ${align}`} style={base} data-testid={testId} data-face={settings.face}>
      {body}
      {settings.face !== 'world' && settings.face !== 'analog' && !compact ? <div className="text-xs text-muted mt-1.5">{local.date}{zoneLabel ? ` · ${zoneLabel}` : ''}</div> : null}
    </div>
  );
}
