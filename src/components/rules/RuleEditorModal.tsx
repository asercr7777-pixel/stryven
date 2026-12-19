import { useEffect, useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import {
  MAX_RULE_DESC_LEN,
  MAX_RULE_TITLE_LEN,
  type PersonalElement,
  type PersonalRule,
} from '../../lib/rules';
import { RulesIcon } from './RulesIcon';
import { RulesModal } from './RulesModal';

interface RuleEditorModalProps {
  open: boolean;
  onClose: () => void;
  elements: PersonalElement[];
  initialRule?: PersonalRule | null;
  defaultElementId?: string;
  onSave: (input: { title: string; description: string; elementId: string }) => Promise<boolean>;
}

export function RuleEditorModal({
  open,
  onClose,
  elements,
  initialRule,
  defaultElementId,
  onSave,
}: RuleEditorModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [elementId, setElementId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(initialRule?.title ?? '');
    setDescription(initialRule?.description ?? '');
    setElementId(initialRule?.elementId ?? defaultElementId ?? elements[0]?.id ?? '');
    setError(null);
  }, [open, initialRule, defaultElementId, elements]);

  const selectedElement = elements.find((e) => e.id === elementId) ?? elements[0];
  const elementChanged = Boolean(initialRule && elementId && initialRule.elementId !== elementId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Rule name is required.');
      return;
    }
    if (!elementId) {
      setError('Select one of the seven elements.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const ok = await onSave({
        title: cleanTitle,
        description: description.trim(),
        elementId,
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
      title={initialRule ? 'Edit Personal Rule' : 'Create Personal Rule'}
      subtitle="Every valid execution awards +1 permanent point to the assigned element."
      size="lg"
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

        <div className="space-y-1.5">
          <label htmlFor="rules-editor-title" className="block text-xs font-semibold tracking-wider uppercase text-[#C4B5FD]">
            Rule Name
          </label>
          <input
            id="rules-editor-title"
            className="rules-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={MAX_RULE_TITLE_LEN}
            placeholder="e.g., Speak calmly under pressure"
            required
          />
          <p className="text-xs text-[#8D82A4] text-end rules-font-mono">
            {title.length}/{MAX_RULE_TITLE_LEN}
          </p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="rules-editor-desc" className="block text-xs font-semibold tracking-wider uppercase text-[#C4B5FD]">
            Rule Description <span className="font-normal normal-case text-[#8D82A4]">(Optional)</span>
          </label>
          <textarea
            id="rules-editor-desc"
            className="rules-input min-h-[88px] resize-y"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={MAX_RULE_DESC_LEN}
            placeholder="Describe what genuinely following this principle looks like."
          />
          <p className="text-xs text-[#8D82A4] text-end rules-font-mono">
            {description.length}/{MAX_RULE_DESC_LEN}
          </p>
        </div>

        <div className="space-y-2.5">
          <span className="block text-xs font-semibold tracking-wider uppercase text-[#C4B5FD]">
            Assigned Element
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" role="radiogroup" aria-label="Assigned element">
            {elements.map((el) => {
              const selected = el.id === elementId;
              return (
                <button
                  key={el.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setElementId(el.id)}
                  className="flex items-center gap-3 min-h-[50px] px-3.5 py-2.5 rounded-[4px] border text-start transition"
                  style={{
                    borderColor: selected ? el.accentColor : 'rgba(196,181,253,0.14)',
                    backgroundColor: selected ? `${el.accentColor}22` : 'rgba(10,7,18,0.72)',
                  }}
                >
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border"
                    style={{
                      color: el.accentColor,
                      borderColor: `${el.accentColor}55`,
                      backgroundColor: `${el.accentColor}14`,
                    }}
                  >
                    <RulesIcon icon={el.icon} size={16} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold text-[#F5F0FF] truncate">{el.name}</span>
                    <span className="block text-xs text-[#8D82A4] rules-font-mono">Slot 0{el.slot}</span>
                  </span>
                  {selected && <Check size={16} style={{ color: el.accentColor }} className="shrink-0" />}
                </button>
              );
            })}
          </div>
          {elementChanged && (
            <p className="text-xs text-[#C4B5FD]">
              Changing the assigned element applies to future completions only. Previously recorded points stay with the original element.
            </p>
          )}
        </div>

        {/* Reward Preview */}
        {selectedElement && (
          <div
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-[4px] border"
            style={{
              borderColor: `${selectedElement.accentColor}44`,
              background: `linear-gradient(90deg, ${selectedElement.accentColor}1A, rgba(16,11,28,0.85))`,
            }}
          >
            <div className="flex items-center gap-2 text-xs text-[#AAA0BC]">
              <span className="rules-font-mono font-bold text-[#F5F0FF]">+1 POINT</span>
              <ArrowRight size={14} className="rtl:rotate-180 text-[#8D82A4]" />
              <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: selectedElement.accentColor }}>
                <RulesIcon icon={selectedElement.icon} size={14} />
                <span>{selectedElement.name}</span>
              </span>
            </div>
            <span className="text-xs text-[#AAA0BC]">Permanent · No daily limit</span>
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2">
          <button type="button" onClick={onClose} className="rules-btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="rules-btn-primary">
            {saving ? 'Saving…' : initialRule ? 'Save Changes' : 'Create Rule'}
          </button>
        </div>
      </form>
    </RulesModal>
  );
}
