'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, FileText, Lock, ShieldCheck } from 'lucide-react';
import {
  CURRENT_LEGAL_VERSION,
  evaluateScrollToBottomState,
} from '@/lib/legalConsent';
import { LEGAL_DOCS } from '@/lib/legalData';
import type { Language, LegalConsentRecord } from '@/lib/types';

interface LegalConsentScrollBoxProps {
  lang: Language;
  ownerEmail?: string;
  existingConsent?: LegalConsentRecord | null;
  onConsentChange: (state: { scrolledToBottom: boolean; checked: boolean }) => void;
}

export function LegalConsentScrollBox({
  lang,
  ownerEmail,
  existingConsent,
  onConsentChange,
}: LegalConsentScrollBoxProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const privacyAnchorRef = useRef<HTMLDivElement | null>(null);

  const [progressPct, setProgressPct] = useState(0);
  const [scrolledToBottom, setScrolledToBottom] = useState(false);
  const [checked, setChecked] = useState(false);

  const docs = LEGAL_DOCS[lang];
  const isId = lang === 'id';

  const updateScrollProgress = () => {
    const el = scrollRef.current;
    if (!el) return;
    const state = evaluateScrollToBottomState({
      scrollTop: el.scrollTop,
      clientHeight: el.clientHeight,
      scrollHeight: el.scrollHeight,
    });
    setProgressPct(state.progressPct);
    if (state.reachedBottom && !scrolledToBottom) {
      setScrolledToBottom(true);
      onConsentChange({ scrolledToBottom: true, checked });
    }
  };

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const state = evaluateScrollToBottomState({
      scrollTop: el.scrollTop,
      clientHeight: el.clientHeight,
      scrollHeight: el.scrollHeight,
    });
    setProgressPct(state.progressPct);
    if (state.reachedBottom) {
      setScrolledToBottom(true);
      onConsentChange({ scrolledToBottom: true, checked });
    }
    // Only evaluate initial viewport overflow when mounted or language toggles
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  const handleJumpTo = (target: 'terms' | 'privacy') => {
    const container = scrollRef.current;
    if (!container) return;
    if (target === 'terms') {
      container.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const anchor = privacyAnchorRef.current;
    if (anchor) {
      container.scrollTo({
        top: Math.max(0, anchor.offsetTop - 12),
        behavior: 'smooth',
      });
    }
  };

  const handleToggleCheckbox = (nextChecked: boolean) => {
    if (!scrolledToBottom) return;
    setChecked(nextChecked);
    onConsentChange({ scrolledToBottom: true, checked: nextChecked });
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] p-3.5 space-y-3">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
            {isId
              ? 'Syarat & Ketentuan serta Kebijakan Privasi'
              : 'Terms of Service & Privacy Policy'}
          </span>
          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-[#1E2330] text-slate-700 dark:text-slate-300 shrink-0">
            v{CURRENT_LEGAL_VERSION}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleJumpTo('terms')}
            className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            {isId ? 'Syarat & Ketentuan' : 'Terms'}
          </button>
          <span className="text-slate-300 dark:text-slate-700">|</span>
          <button
            type="button"
            onClick={() => handleJumpTo('privacy')}
            className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            {isId ? 'Kebijakan Privasi' : 'Privacy'}
          </button>
          <span
            data-testid="legal-scroll-progress"
            className={`font-mono tabular-nums text-[11px] font-semibold px-1.5 py-0.5 rounded ${
              scrolledToBottom
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
            }`}
          >
            {scrolledToBottom ? '100%' : `${progressPct}%`}
          </span>
        </div>
      </div>

      {/* Scrollable EULA container (Windows installer pattern) */}
      <div
        ref={scrollRef}
        onScroll={updateScrollProgress}
        data-testid="legal-eula-scrollbox"
        tabIndex={0}
        aria-label={
          isId
            ? 'Dokumen Syarat dan Ketentuan serta Kebijakan Privasi'
            : 'Terms of Service and Privacy Policy document'
        }
        className="relative h-52 overflow-y-auto rounded-lg border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] p-3.5 space-y-4 text-xs leading-relaxed text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
      >
        {/* Section A: Terms of Service */}
        <div className="space-y-3">
          <div className="pb-1.5 border-b border-slate-200 dark:border-[#232732] flex items-center justify-between gap-2">
            <span className="font-display text-xs font-bold uppercase tracking-wide text-slate-900 dark:text-white">
              {isId ? 'Bagian I — Syarat & Ketentuan Layanan' : 'Part I — Terms of Service'}
            </span>
            <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
              galbay · vz.gay
            </span>
          </div>
          {docs.terms.map((section) => (
            <div key={`tos-${section.id}`} className="space-y-1.5">
              <h4 className="font-semibold text-slate-900 dark:text-white text-xs">
                {section.heading}
              </h4>
              {section.paragraphs.map((p, idx) => (
                <p key={idx} className="text-[11px] text-slate-600 dark:text-slate-300">
                  {p}
                </p>
              ))}
              {section.bullets && (
                <ul className="list-disc pl-4 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                  {section.bullets.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>

        {/* Section B: Privacy Policy */}
        <div
          ref={privacyAnchorRef}
          className="pt-2 space-y-3 border-t border-slate-200 dark:border-[#232732]"
        >
          <div className="pb-1.5 border-b border-slate-200 dark:border-[#232732] flex items-center justify-between gap-2">
            <span className="font-display text-xs font-bold uppercase tracking-wide text-slate-900 dark:text-white">
              {isId ? 'Bagian II — Kebijakan Privasi (UU PDP RI)' : 'Part II — Privacy Policy'}
            </span>
            <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
              accounts.vz.gay
            </span>
          </div>
          {docs.privacy.map((section) => (
            <div key={`priv-${section.id}`} className="space-y-1.5">
              <h4 className="font-semibold text-slate-900 dark:text-white text-xs">
                {section.heading}
              </h4>
              {section.paragraphs.map((p, idx) => (
                <p key={idx} className="text-[11px] text-slate-600 dark:text-slate-300">
                  {p}
                </p>
              ))}
              {section.bullets && (
                <ul className="list-disc pl-4 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                  {section.bullets.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}

          {/* End of document marker */}
          <div className="pt-2 border-t border-dashed border-slate-200 dark:border-[#232732] text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {isId
              ? '— Akhir dokumen Syarat & Ketentuan dan Kebijakan Privasi PT Galeri Langkah Bahagia Yuwana —'
              : '— End of Terms of Service and Privacy Policy —'}
          </div>
        </div>
      </div>

      {/* Existing server consent audit note if previously accepted */}
      {existingConsent && (
        <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-emerald-800 dark:text-emerald-300">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          <span>
            {isId
              ? `Tercatat sebelumnya di akun ${existingConsent.email}. Tetap gulir sampai bawah untuk konfirmasi pembuatan situs ini.`
              : `Previously recorded for ${existingConsent.email}. Please scroll and confirm again for this site.`}
          </span>
        </div>
      )}

      {/* Checkbox row — stays disabled until scrolled to bottom */}
      <label
        className={`flex items-start gap-2.5 p-2.5 rounded-lg border transition-colors ${
          scrolledToBottom
            ? checked
              ? 'border-blue-600 bg-blue-600/5 dark:bg-blue-500/10 cursor-pointer'
              : 'border-slate-300 dark:border-[#394154] bg-white dark:bg-[#13161C] cursor-pointer hover:border-blue-500'
            : 'border-slate-200 dark:border-[#232732] bg-slate-100/70 dark:bg-[#13161C]/60 opacity-75 cursor-not-allowed'
        }`}
      >
        <input
          type="checkbox"
          data-testid="legal-consent-checkbox"
          checked={checked}
          disabled={!scrolledToBottom}
          onChange={(e) => handleToggleCheckbox(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600 disabled:cursor-not-allowed"
        />
        <div className="flex-1 min-w-0 space-y-1">
          <div className="text-xs font-medium text-slate-800 dark:text-slate-200 leading-snug">
            {isId
              ? 'Saya telah membaca dan menyetujui Syarat & Ketentuan serta Kebijakan Privasi ekosistem vz.gay (Go-Blog, VZ Builder, VZ Business).'
              : 'I have read and agree to the Terms of Service and Privacy Policy of the vz.gay ecosystem.'}
          </div>
          <div className="flex items-center gap-1.5 text-[11px]">
            {scrolledToBottom ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="text-emerald-700 dark:text-emerald-300 font-medium">
                  {ownerEmail
                    ? isId
                      ? `Kotak persetujuan aktif untuk ${ownerEmail}.`
                      : `Consent unlocked for ${ownerEmail}.`
                    : isId
                      ? 'Dokumen telah dibaca hingga bawah — centang untuk melanjutkan.'
                      : 'Document read to bottom — check the box to proceed.'}
                </span>
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                <span className="text-amber-700 dark:text-amber-300">
                  {isId
                    ? 'Terkunci: gulir kotak dokumen di atas sampai ke paling bawah (100%) untuk mengaktifkan centang.'
                    : 'Locked: scroll the document pane above to the bottom (100%) to enable this checkbox.'}
                </span>
              </>
            )}
          </div>
        </div>
      </label>
    </div>
  );
}
