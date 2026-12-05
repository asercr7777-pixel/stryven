import type { AccessibilitySettings } from '../../store/types';
import { ToggleRow } from './SharedControls';

interface AccessibilityPanelProps {
  accessibility: AccessibilitySettings;
  onUpdate: (patch: Partial<AccessibilitySettings>) => void;
}

export function AccessibilityPanel({ accessibility, onUpdate }: AccessibilityPanelProps) {
  return (
    <div className="divide-y divide-white/[0.08]">
      <section className="p-6 sm:p-7 space-y-2">
        <span className="eyebrow-label text-accent-400">Accessibility</span>
        <h2 className="mt-1 font-display text-xl font-bold text-ink-100">Motion, Contrast &amp; Density</h2>
        <p className="text-xs text-ink-400 leading-relaxed max-w-2xl">
          Apply ergonomic display adjustments immediately across all STRYVEN modules and persist them to your profile.
        </p>
      </section>

      <section className="px-6 sm:px-7 py-2 divide-y divide-white/[0.08]">
        <ToggleRow
          label="Reduced Motion"
          description="Disables celebration confetti bursts and minimizes interface transition animations."
          enabled={accessibility.reducedMotion}
          onToggle={() => onUpdate({ reducedMotion: !accessibility.reducedMotion })}
        />
        <ToggleRow
          label="High Contrast Mode"
          description="Strengthens hairline borders and foreground text contrast across surfaces."
          enabled={accessibility.highContrast}
          onToggle={() => onUpdate({ highContrast: !accessibility.highContrast })}
        />
        <ToggleRow
          label="Compact Density"
          description="Tightens surface spacing and row heights to show more data per viewport."
          enabled={accessibility.compactDensity}
          onToggle={() => onUpdate({ compactDensity: !accessibility.compactDensity })}
        />
      </section>
    </div>
  );
}
