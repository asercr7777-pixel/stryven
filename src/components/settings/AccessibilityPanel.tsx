import type { AccessibilitySettings } from '../../store/types';
import { ToggleRow } from './SharedControls';

interface AccessibilityPanelProps {
  accessibility: AccessibilitySettings;
  onUpdate: (patch: Partial<AccessibilitySettings>) => void;
}

export function AccessibilityPanel({ accessibility, onUpdate }: AccessibilityPanelProps) {
  return (
    <section className="sv-panel p-5 sm:p-6 space-y-4">
      <div>
        <h2 className="font-display text-lg font-bold text-ink-100">Accessibility Controls</h2>
        <p className="text-xs text-ink-400 mt-0.5">Adjust motion, contrast, and spacing density immediately across STRYVEN.</p>
      </div>
      <ToggleRow
        label="Reduced Motion"
        description="Minimizes animations and transitions across all pages."
        enabled={accessibility.reducedMotion}
        onToggle={() => onUpdate({ reducedMotion: !accessibility.reducedMotion })}
      />
      <ToggleRow
        label="High Contrast Mode"
        description="Boosts card borders and foreground text contrast for maximum legibility."
        enabled={accessibility.highContrast}
        onToggle={() => onUpdate({ highContrast: !accessibility.highContrast })}
      />
      <ToggleRow
        label="Compact Density"
        description="Reduces card padding to display more information per screen."
        enabled={accessibility.compactDensity}
        onToggle={() => onUpdate({ compactDensity: !accessibility.compactDensity })}
      />
    </section>
  );
}
