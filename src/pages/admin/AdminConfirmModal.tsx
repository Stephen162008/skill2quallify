import React from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface AdminConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  tone?: 'primary' | 'danger' | 'success';
  busy?: boolean;
  children?: React.ReactNode;
  onCancel: () => void;
  onConfirm: () => void;
}

export function AdminConfirmModal({
  open,
  title,
  description,
  confirmLabel,
  tone = 'primary',
  busy = false,
  children,
  onCancel,
  onConfirm,
}: AdminConfirmModalProps) {
  if (!open) return null;

  const confirmBtnCls =
    tone === 'danger'
      ? 'bg-[#B91C1C] hover:bg-[#991B1B] text-white'
      : tone === 'success'
      ? 'bg-[#15803D] hover:bg-[#166534] text-white'
      : 'bg-[#1D5FA7] hover:bg-[#164A85] text-white';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-confirm-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onClick={busy ? undefined : onCancel}
    >
      <div
        className="w-full max-w-md rounded-[12px] bg-white border border-[#111827]/10 shadow-xl p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-[8px] bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] flex items-center justify-center shrink-0 mt-0.5">
              <AlertTriangle className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <div>
              <h3 id="admin-confirm-title" className="text-[16px] font-medium text-[#111827]">
                {title}
              </h3>
              <p className="text-[13px] text-[#475569] mt-1 leading-relaxed">{description}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="Close dialog"
            className="h-8 w-8 rounded-[6px] inline-flex items-center justify-center text-[#64748B] hover:bg-[#F4F6F9]"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        {children && <div className="space-y-3">{children}</div>}

        <div className="pt-2 border-t border-[#111827]/10 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="h-9 px-3.5 rounded-[8px] border border-[#111827]/15 bg-white hover:bg-[#F4F6F9] text-[13px] font-medium text-[#111827]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`h-9 px-4 rounded-[8px] disabled:opacity-50 text-[13px] font-medium transition-colors ${confirmBtnCls}`}
          >
            {busy ? 'Saving...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
