import { useEffect, useState } from 'react';
import {
  MAX_ELEMENT_NAME_LEN,
  RULES_ACCENT_SWATCHES,
  RULES_ICON_OPTIONS,
  sanitizeRulesHexColor,
  type PersonalElement,
} from '../../lib/rules';
import { RulesIcon } from './RulesIcon';
import { RulesModal } from './RulesModal';

interface ElementEditorModalProps {
  open: boolean;
  onClose: () => void;
  element: PersonalElement | null;
  currentPoints: number;
  ruleCount: number;
  onSave: (
    elementId: string,
    patch: { name: string; icon: string; accentColor: string },
  ) => Promise<boolean>;
}

export function ElementEditorModal({
  open,
  onClose,
  element,
  currentPoints,
  ruleCount,
  onSave,
}: ElementEditorModalProps) {
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('compass');
  const [accentColor, setAccentColor] = useState('#8B5CF6');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !element) return;
    setName(element.name);
    setIcon(element.icon);
    setAccentColor(element.accentColor);
    setError(null);
  }, [open, element]);

  if (!element) return null;

  const previewColor = sanitizeRulesHexColor(accentColor, '#8B5CF6');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Element name cannot be empty.');
      return;
    }
    if (!/^#[0-9A-Fa-f]{6}$/.test(accentColor.trim())) {
      setError('Accent color must be a valid 6-digit hex code (e.g. #8B5CF6).');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const ok = await onSave(element.id, {
        name: cleanName,
        icon,
        accentColor: accentColor.trim().toUpperCase(),
      });
      if (ok) onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <RulesModal
      open={open}
      onClose={onClose}
      title={`Customize Element 0${element.slot}`}
      subtitle="Renaming or restyling preserves this slot's stable identity, rule assignments, and accumulated points."
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div
            role="alert"
            className="rounded-[4px] border border-[rgba(248,113,113,0.45)] bg-[rgba(127,29,29,0.28)] px-3.5 py-2.5 text-xs text-[#FEE2E2]"
          >
            {error}
          </div>
        )}

        {/* Live Element Preview */}
        <div
          className="relative p-4 rounded-[6px] border flex items-center justify-between gap-4 overflow-hidden"
          style={{
            borderColor: `${previewColor}55`,
            background: `linear-gradient(140deg, ${previewColor}20, rgba(16,11,28,0.94))`,
          }}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[6px] border"
              style={{
                color: previewColor,
                borderColor: `${previewColor}66`,
                backgroundColor: `${previewColor}18`,
              }}
            >
              <RulesIcon icon={icon} size={22} />
            </div>
            <div className="min-w-0">
              <span className="block text-xs rules-font-mono text-[#AAA0BC]">Slot 0{element.slot}</span>
              <strong className="block rules-font-display text-lg font-bold text-[#F5F0FF] truncate">
                {name.trim() || `ELEMENT 0${element.slot}`}
              </strong>
            </div>
          </div>
          <div className="text-end shrink-0">
            <span className="block rules-font-mono text-2xl font-bold text-[#F5F0FF]">{currentPoints}</span>
            <span className="block text-xs text-[#AAA0BC]">
              pts · {ruleCount} {ruleCount === 1 ? 'rule' : 'rules'}
            </span>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="element-editor-name" className="block text-xs font-semibold tracking-wider uppercase text-[#C4B5FD]">
            Element Name
          </label>
          <input
            id="element-editor-name"
            className="rules-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={MAX_ELEMENT_NAME_LEN}
            placeholder={`ELEMENT 0${element.slot}`}
            required
          />
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-semibold tracking-wider uppercase text-[#C4B5FD]">Icon</span>
          <div className="grid grid-cols-4 sm:grid-cols-8 gap-2" role="radiogroup" aria-label="Element icon">
            {RULES_ICON_OPTIONS.map((opt) => {
              const selected = opt.id === icon;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={opt.label}
                  title={opt.label}
                  onClick={() => setIcon(opt.id)}
                  className="flex h-11 items-center justify-center rounded-[4px] border transition"
                  style={{
                    color: selected ? previewColor : '#AAA0BC',
                    borderColor: selected ? previewColor : 'rgba(196,181,253,0.14)',
                    backgroundColor: selected ? `${previewColor}22` : 'rgba(10,7,18,0.72)',
                  }}
                >
                  <RulesIcon icon={opt.id} size={18} />
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-semibold tracking-wider uppercase text-[#C4B5FD]">Accent Color</span>
          <div className="flex flex-wrap gap-2">
            {RULES_ACCENT_SWATCHES.map((swatch) => {
              const selected = accentColor.toUpperCase() === swatch.hex.toUpperCase();
              return (
                <button
                  key={swatch.hex}
                  type="button"
                  aria-label={`Select color ${swatch.label}`}
                  title={swatch.label}
                  onClick={() => setAccentColor(swatch.hex)}
                  className="h-11 w-11 rounded-[4px] border-2 transition"
                  style={{
                    backgroundColor: swatch.hex,
                    borderColor: selected ? '#F5F0FF' : 'transparent',
                    transform: selected ? 'scale(1.06)' : undefined,
                  }}
                />
              );
            })}
          </div>
          <div className="flex items-center gap-2.5 pt-1">
            <label htmlFor="element-editor-hex" className="text-xs text-[#AAA0BC] whitespace-nowrap">
              Custom Hex
            </label>
            <input
              id="element-editor-hex"
              className="rules-input max-w-[140px] rules-font-mono"
              value={accentColor}
              onChange={(e) => setAccentColor(e.target.value)}
              maxLength={7}
              placeholder="#8B5CF6"
            />
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2">
          <button type="button" onClick={onClose} className="rules-btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="rules-btn-primary">
            {saving ? 'Saving…' : 'Save Element'}
          </button>
        </div>
      </form>
    </RulesModal>
  );
}
