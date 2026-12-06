'use client';

import { useState, type ReactNode } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import { validateEmptyTrashConfirmation } from '@/lib/recycleBin';

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning';
  /**
   * When provided, enables GitHub-style typed confirmation: the confirm button
   * remains disabled until the user types this exact phrase.
   */
  requiredTypedPhrase?: string;
  typedPromptLabel?: string;
  busy?: boolean;
  details?: ReactNode;
  onConfirm: (typedPhrase?: string) => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  isOpen,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Batal',
  tone = 'danger',
  requiredTypedPhrase,
  typedPromptLabel,
  busy = false,
  details,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const [typedValue, setTypedValue] = useState('');

  if (!isOpen) return null;

  const isTypedMode = Boolean(requiredTypedPhrase);
  const canSubmit =
    !busy &&
    (!isTypedMode ||
      validateEmptyTrashConfirmation(typedValue, requiredTypedPhrase));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
    >
      <div className="w-[min(460px,calc(100vw-1.5rem))] rounded-2xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] shadow-2xl overflow-hidden">
        <div className="p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  tone === 'danger'
                    ? 'bg-red-100 dark:bg-red-950/50 text-red-600 dark:text-red-400'
                    : 'bg-amber-100 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400'
                }`}
              >
                {tone === 'danger' ? (
                  <Trash2 className="w-5 h-5" />
                ) : (
                  <AlertTriangle className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0">
                <h2
                  id="confirm-dialog-title"
                  className="font-display text-base font-bold text-slate-900 dark:text-white"
                >
                  {title}
                </h2>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {description}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onCancel}
              disabled={busy}
              aria-label="Tutup dialog"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1A1F2B] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {details}

          {isTypedMode && requiredTypedPhrase && (
            <div className="p-3.5 rounded-xl bg-red-50/70 dark:bg-red-950/25 border border-red-200 dark:border-red-900/50 space-y-2.5">
              <p className="text-xs text-red-800 dark:text-red-200 leading-relaxed">
                {typedPromptLabel ||
                  'Untuk mengonfirmasi penghapusan permanen dari database & penyimpanan R2, ketik frasa berikut:'}{' '}
                <code className="px-1.5 py-0.5 rounded bg-red-100 dark:bg-red-950/70 font-mono font-bold text-red-900 dark:text-red-100 select-all">
                  {requiredTypedPhrase}
                </code>
              </p>
              <input
                type="text"
                value={typedValue}
                onChange={(e) => setTypedValue(e.target.value)}
                placeholder={requiredTypedPhrase}
                autoComplete="off"
                spellCheck={false}
                className="w-full px-3 py-2 rounded-lg border border-red-300 dark:border-red-800 bg-white dark:bg-[#0B0D11] text-xs font-mono text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={onCancel}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1A1F2B] cursor-pointer"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              disabled={!canSubmit}
              onClick={() => onConfirm(isTypedMode ? typedValue : undefined)}
              className={`px-4 py-2 rounded-lg text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                tone === 'danger'
                  ? 'bg-red-600 hover:bg-red-700'
                  : 'bg-amber-600 hover:bg-amber-700'
              }`}
            >
              {busy ? 'Memproses...' : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
