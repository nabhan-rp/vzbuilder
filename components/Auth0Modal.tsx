'use client';

import { useState } from 'react';
import { ExternalLink, LogOut, ShieldCheck, X } from 'lucide-react';
import type { AuthSessionUser, Language } from '@/lib/types';

interface Auth0ModalProps {
  isOpen: boolean;
  lang: Language;
  user: AuthSessionUser;
  onSignIn: (email: string, name: string) => void;
  onSignOut: () => void;
  onClose: () => void;
}

const ACCOUNT_PORTAL_URL = process.env.NEXT_PUBLIC_ACCOUNT_PORTAL_URL || '';

export function Auth0Modal({
  isOpen,
  lang,
  user,
  onSignIn,
  onSignOut,
  onClose,
}: Auth0ModalProps) {
  const [email, setEmail] = useState(user.email || 'nabhan@vz.gay');
  const [name, setName] = useState(user.name || 'Nabhan RP');

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Account Panel"
    >
      <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-mono text-xs text-blue-600 dark:text-blue-400">
              accounts.vz.gay
            </p>
            <h2 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-white">
              {lang === 'id' ? 'Akun Ekosistem vz.gay' : 'vz.gay Ecosystem Account'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel akun"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-[#1E232F] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          {lang === 'id'
            ? 'Satu akun vz.gay menghubungkan akses Anda di builder.vz.gay, business.vz.gay, go-blog.vz.gay, app.vz.gay, desk.vz.gay, mail.vz.gay, dan files.vz.gay.'
            : 'One vz.gay account connects your access across builder.vz.gay, business.vz.gay, go-blog.vz.gay, app.vz.gay, desk.vz.gay, mail.vz.gay, and files.vz.gay.'}
        </p>

        {user.isAuthenticated ? (
          <div className="p-4 rounded-xl bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-200 dark:border-[#232732] space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {user.name}
                </p>
                <p className="font-mono text-xs text-slate-500 dark:text-slate-400 truncate">
                  {user.email}
                </p>
              </div>
              <span className="font-mono text-xs text-emerald-700 dark:text-emerald-400 shrink-0">
                {lang === 'id' ? 'Aktif' : 'Active'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {ACCOUNT_PORTAL_URL && (
                <a
                  href={ACCOUNT_PORTAL_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium whitespace-nowrap"
                >
                  <span>{lang === 'id' ? 'Kelola Akun' : 'Manage Account'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1C212D] cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{lang === 'id' ? 'Keluar Sesi' : 'Sign Out'}</span>
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!email.includes('@')) return;
              onSignIn(email.trim(), name.trim() || 'Member');
            }}
            className="space-y-3"
          >
            <div>
              <label
                htmlFor="sso-name"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                {lang === 'id' ? 'Nama Tampilan' : 'Display Name'}
              </label>
              <input
                id="sso-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label
                htmlFor="sso-email"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                {lang === 'id' ? 'Email Akun vz.gay' : 'vz.gay Account Email'}
              </label>
              <input
                id="sso-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-sm text-slate-900 dark:text-white font-mono"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>
                {lang === 'id' ? 'Masuk ke Ruang Kerja' : 'Sign In to Workspace'}
              </span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
