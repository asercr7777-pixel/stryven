import { type ReactNode, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Dialog({ open, onClose, title, description, children, size = 'md' }: DialogProps) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const panelRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onCloseRef.current();
      return;
    }
    if (e.key !== 'Tab' || !panelRef.current) return;
    const focusables = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
      (el) => el.offsetParent !== null || el === document.activeElement,
    );
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    const frameId = window.requestAnimationFrame(() => {
      if (!panelRef.current) return;
      const focusables = panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
      if (focusables.length > 0) focusables[0].focus();
      else panelRef.current.focus();
    });

    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previousFocusRef.current && document.contains(previousFocusRef.current)) {
        previousFocusRef.current.focus();
      }
    };
  }, [open, handleKeyDown]);

  if (!open || typeof document === 'undefined') return null;

  const sizeClass = {
    sm: 'max-w-sm',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  }[size];

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Dialog'}
      className="fixed inset-0 z-[1000] flex items-center justify-center p-3 sm:p-5 animate-fade-in"
    >
      <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`relative w-full ${sizeClass} max-h-[calc(100dvh-1.5rem)] sm:max-h-[88dvh] overflow-y-auto overflow-x-hidden sv-monolith p-4 sm:p-6 animate-slide-up focus:outline-none`}
      >
        {title ? (
          <div className="flex items-start justify-between gap-3 mb-4 pb-3 border-b border-white/[0.08]">
            <div className="min-w-0">
              <h3 className="font-display text-lg font-bold text-ink-100 truncate">{title}</h3>
              {description && <p className="mt-0.5 text-xs text-ink-400">{description}</p>}
            </div>
            <button
              type="button"
              aria-label="Close dialog"
              onClick={onClose}
              className="h-11 w-11 rounded-md flex items-center justify-center text-ink-300 hover:bg-white/10 hover:text-ink-100 transition shrink-0"
            >
              <X size={18} />
            </button>
          </div>
        ) : (
          <button
            type="button"
            aria-label="Close dialog"
            onClick={onClose}
            className="absolute top-2.5 right-2.5 h-11 w-11 rounded-md flex items-center justify-center text-ink-300 hover:bg-white/10 hover:text-ink-100 transition z-10"
          >
            <X size={18} />
          </button>
        )}
        <div className="min-w-0">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export const Modal = Dialog;

export interface ConfirmModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  closeOnConfirm?: boolean;
}

export function ConfirmModal({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  danger,
  closeOnConfirm = true,
}: ConfirmModalProps) {
  return (
    <Dialog open={open} onClose={onClose} title={title} size="sm">
      <p className="text-sm text-ink-300 leading-relaxed mb-5">{message}</p>
      <div className="flex gap-2.5 justify-end flex-wrap">
        <button type="button" onClick={onClose} className="btn-ghost">
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            onConfirm();
            if (closeOnConfirm) onClose();
          }}
          className={danger ? 'btn-danger' : 'btn-primary'}
        >
          {confirmLabel}
        </button>
      </div>
    </Dialog>
  );
}
