'use client';

import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { writeCachedLegalConsent } from '@/lib/legalConsent';
import type { Language, LegalConsentRecord } from '@/lib/types';
import { LegalConsentScrollBox } from './LegalConsentScrollBox';

interface FirstLoginConsentModalProps {
  isOpen: boolean;
  lang: Language;
  email: string;
  getAuthHeaders?: () => Promise<Record<string, string>>;
  onAccepted: (record: LegalConsentRecord) => void;
}

export function FirstLoginConsentModal({
  isOpen,
  lang,
  email,
  getAuthHeaders,
  onAccepted,
}: FirstLoginConsentModalProps) {
  const [scrolledToBottom, setScrolledToBottom] = useState(false);
  const [checked, setChecked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !email) return null;

  const isId = lang === 'id';

  const handleConfirm = async () => {
    if (!scrolledToBottom || !checked) {
      setError(
        isId
          ? 'Gulir dokumen hingga paling bawah lalu centang kotak persetujuan.'
          : 'Scroll the document to the bottom and check the agreement box.'
      );
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const authHeaders = getAuthHeaders ? await getAuthHeaders() : {};
      const res = await fetch('/api/legal/consent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          email,
          acceptedTerms: true,
          acceptedPrivacy: true,
          scrolledToBottom: true,
          source: 'sso_onboarding',
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        record?: LegalConsentRecord;
        error?: string;
      };
      if (!res.ok || !data.record) {
        setError(data.error ?? 'Gagal menyimpan persetujuan hukum.');
        return;
      }
      writeCachedLegalConsent(data.record);
      onAccepted(data.record);
    } catch {
      setError('Kesalahan jaringan saat menyimpan persetujuan.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={isId ? 'Persetujuan Pengguna Baru SSO' : 'SSO User Legal Agreement'}
    >
      <div className="w-full max-w-xl rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-6 space-y-4 my-8 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-lg bg-blue-600/10 text-blue-600 dark:text-blue-400 shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {isId
                ? 'Selamat Datang — Konfirmasi Ketentuan Akun SSO'
                : 'Welcome — Confirm SSO Account Legal Terms'}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {isId
                ? `Akun ${email} baru masuk pertama kali. Silakan baca dan gulir sampai bawah sebelum melanjutkan ke dasbor.`
                : `Account ${email} signed in for the first time. Read and scroll to the bottom before continuing.`}
            </p>
          </div>
        </div>

        <LegalConsentScrollBox
          lang={lang}
          ownerEmail={email}
          onConsentChange={({ scrolledToBottom: scrolled, checked: agreed }) => {
            setScrolledToBottom(scrolled);
            setChecked(agreed);
            if (error) setError(null);
          }}
        />

        {error && (
          <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={!scrolledToBottom || !checked || submitting}
            onClick={() => void handleConfirm()}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer"
          >
            {submitting
              ? isId
                ? 'Menyimpan...'
                : 'Saving...'
              : isId
                ? 'Setuju & Lanjutkan ke Dasbor'
                : 'Agree & Continue'}
          </button>
        </div>
      </div>
    </div>
  );
}
