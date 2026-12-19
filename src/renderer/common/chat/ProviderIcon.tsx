/**
 * A small badge that tells connection types apart at a glance. It is a neutral monogram in
 * Aether's own colours, not a copy of any company's logo.
 */
import { Cloud, Cpu } from 'lucide-react';
import type { AiProviderKind } from '@shared/settings';

const BADGES: Record<AiProviderKind, { label: string; hue: number; local: boolean }> = {
  magnitude: { label: 'Mg', hue: 265, local: true },
  lmstudio: { label: 'LM', hue: 215, local: true },
  ollama: { label: 'Ol', hue: 160, local: true },
  'openai-compatible': { label: 'API', hue: 30, local: true },
  openai: { label: 'OA', hue: 150, local: false },
  anthropic: { label: 'An', hue: 20, local: false },
  gemini: { label: 'Ge', hue: 200, local: false },
  deepseek: { label: 'DS', hue: 230, local: false },
  openrouter: { label: 'OR', hue: 290, local: false },
};

export function ProviderIcon({ kind, size = 22 }: { kind: AiProviderKind; size?: number }) {
  const badge = BADGES[kind];
  const Mark = badge.local ? Cpu : Cloud;
  return (
    <span
      aria-hidden
      className="relative inline-flex items-center justify-center rounded-[6px] font-semibold shrink-0 select-none"
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * (badge.label.length > 2 ? 0.34 : 0.42)),
        color: `hsl(${badge.hue} 70% 72%)`,
        background: `hsl(${badge.hue} 60% 50% / 0.16)`,
        border: `1px solid hsl(${badge.hue} 60% 60% / 0.35)`,
      }}
    >
      {badge.label}
      <Mark size={Math.max(7, Math.round(size * 0.36))} className="absolute -right-1 -bottom-1 rounded-full bg-[var(--ae-raised)] p-[1px]" style={{ color: `hsl(${badge.hue} 60% 70%)` }} />
    </span>
  );
}
