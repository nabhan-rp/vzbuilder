'use client';

import { UI_COPY } from '@/lib/i18n';
import { SERVICE_BRANDS } from '@/lib/serviceBrand';
import type { Language, LegalTabId } from '@/lib/types';

interface BrandFooterProps {
  lang: Language;
  onOpenLegal: (tab: LegalTabId) => void;
  onOpenChangelog: () => void;
}

export function BrandFooter({
  lang,
  onOpenLegal,
  onOpenChangelog,
}: BrandFooterProps) {
  const t = UI_COPY[lang].footer;

  return (
    <footer className="mt-auto border-t border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C]">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
          <div className="md:col-span-5 space-y-2">
            <div className="flex items-center gap-2">
              <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
                VZ Web Builder · Go-Blog · VZ Business
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {SERVICE_BRANDS.builder.tagline} <span aria-hidden="true">·</span>{' '}
              {SERVICE_BRANDS.blog.tagline} <span aria-hidden="true">·</span>{' '}
              {SERVICE_BRANDS.business.tagline}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {t.operatorLabel}
            </p>
            <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {t.sponsorLabel}
            </p>
          </div>

          <div className="md:col-span-3 space-y-2">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
              {t.ecosystemHeading}
            </h3>
            <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
              <li>
                <a
                  href="https://myaccount.vz.gay"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                >
                  myaccount.vz.gay — Akun VZ
                </a>
              </li>
              <li>
                <a
                  href="https://vz.gay"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                >
                  vz.gay — Portal Utama
                </a>
              </li>
              <li>
                <a
                  href="https://app.vz.gay"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                >
                  app.vz.gay — VZ App Hub
                </a>
              </li>
              <li>
                <a
                  href="https://desk.vz.gay"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                >
                  desk.vz.gay — VZ Desk
                </a>
              </li>
              <li>
                <a
                  href="https://mail.vz.gay"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                >
                  mail.vz.gay &amp; links.vz.gay
                </a>
              </li>
              <li>
                <a
                  href="https://files.vz.gay"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                >
                  files.vz.gay — VZ Files
                </a>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-2">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
              {t.legalHeading}
            </h3>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-600 dark:text-slate-400">
              <button
                type="button"
                onClick={() => onOpenLegal('terms')}
                className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer"
              >
                {t.terms}
              </button>
              <button
                type="button"
                onClick={() => onOpenLegal('privacy')}
                className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer"
              >
                {t.privacy}
              </button>
              <button
                type="button"
                onClick={() => onOpenLegal('storage')}
                className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer"
              >
                {t.storage}
              </button>
              <button
                type="button"
                onClick={() => onOpenLegal('abuse')}
                className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer"
              >
                {t.abuse}
              </button>
              <button
                type="button"
                onClick={onOpenChangelog}
                className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer font-mono"
              >
                {t.changelog}
              </button>
            </div>
            <p className="pt-2 text-[11px] font-mono text-slate-400 dark:text-slate-500">
              Wildcard: *.kaca.blog · *.orgz.top · *.jajanan.online · *.kopi.pw
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
