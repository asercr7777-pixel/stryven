import { useEffect, useState } from 'react';
import {
  MAX_REVERSAL_REASON_LEN,
  formatRulesTimestamp,
  type PersonalElement,
  type PersonalRuleCompletion,
} from '../../lib/rules';
import { RulesModal } from './RulesModal';

interface ReverseCompletionModalProps {
  open: boolean;
  onClose: () => void;
  completion: PersonalRuleCompletion | null;
  element: PersonalElement | undefined;
  onConfirm: (completionId: string, reason: string) => Promise<boolean>;
}

export function ReverseCompletionModal({
  open,
  onClose,
  completion,
  element,
  onConfirm,
}: ReverseCompletionModalProps) {
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) setReason('');
  }, [open]);

  if (!completion) return null;

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      const ok = await onConfirm(completion.id, reason.trim());
      if (ok) onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <RulesModal
      open={open}
      onClose={onClose}
      title="Reverse Recorded Completion"
      subtitle="Reversals keep the historical record intact and deduct 1 point from the credited element."
      size="sm"
    >
      <div className="space-y-4">
        <div className="p-3.5 rounded-[4px] border border-[rgba(196,181,253,0.16)] bg-[rgba(10,7,18,0.68)] space-y-1 text-xs">
          <p className="font-semibold text-[#F5F0FF]">{completion.ruleTitleSnapshot}</p>
          <p className="text-[#AAA0BC]">
            {element?.name ?? 'Unknown element'} · {formatRulesTimestamp(completion.completedAt)}
          </p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="reverse-reason" className="block text-xs font-semibold tracking-wider uppercase text-[#C4B5FD]">
            Reason <span className="font-normal normal-case text-[#8D82A4]">(Optional)</span>
          </label>
          <input
            id="reverse-reason"
            className="rules-input"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={MAX_REVERSAL_REASON_LEN}
            placeholder="e.g., Accidental double tap"
          />
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2">
          <button type="button" onClick={onClose} className="rules-btn-secondary">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={submitting}
            className="rules-btn-danger"
          >
            {submitting ? 'Reversing…' : 'Confirm Reversal (-1 pt)'}
          </button>
        </div>
      </div>
    </RulesModal>
  );
}
