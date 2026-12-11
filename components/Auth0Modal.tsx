'use client';

import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  resolveVzAccountPortalUrl,
  type Auth0RawProfile,
} from '@/lib/auth0Helpers';
import type { AuthSessionUser, Language } from '@/lib/types';

interface Auth0ModalProps {
  isOpen: boolean;
  lang: Language;
  user: AuthSessionUser;
  rawProfile: Auth0RawProfile | null;
  authLoading: boolean;
  authBusy: boolean;
  authError: string | null;
  onLogin: () => void;
  onSignup: () => void;
  onSignOut: () => void;
  onClearError: () => void;
  onClose: () => void;
}

const ACCOUNT_PORTAL_URL = resolveVzAccountPortalUrl();

export function Auth0Modal({
  isOpen,
  lang,
  user,
  rawProfile,
  authLoading,
  authBusy,
  authError,
  onLogin,
  onSignup,
  onSignOut,
  onClearError,
  onClose,
}: Auth0ModalProps) {
  const [showProfileDetails, setShowProfileDetails] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const vzMailDisplay =
    user.vzMail ||
    (typeof rawProfile?.vz_mail === 'string' && rawProfile.vz_mail.trim()
      ? rawProfile.vz_mail.trim()
      : null);
  const usernameDisplay =
    user.username ||
    (typeof rawProfile?.preferred_username === 'string' && rawProfile.preferred_username.trim()
      ? rawProfile.preferred_username.trim()
      : null);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'id' ? 'Akun VZ' : 'VZ Account'}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-mono text-xs text-blue-600 dark:text-blue-400">
              accounts.vz.gay
            </p>
            <h2 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-white">
              {lang === 'id' ? 'Akun VZ' : 'VZ Account'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'id' ? 'Tutup panel akun' : 'Close account panel'}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-[#1E232F] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          {lang === 'id'
            ? 'Satu Akun VZ menghubungkan akses Anda di builder.vz.gay, business.vz.gay, go-blog.vz.gay, dan seluruh layanan ekosistem vz.gay.'
            : 'One VZ Account connects your workspace across builder.vz.gay, business.vz.gay, go-blog.vz.gay, and all vz.gay services.'}
        </p>

        {authError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0 break-words">{authError}</div>
            <button
              type="button"
              onClick={onClearError}
              aria-label={lang === 'id' ? 'Tutup pesan kesalahan' : 'Dismiss error'}
              className="p-0.5 rounded hover:bg-red-100 dark:hover:bg-red-900/40 shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {authLoading ? (
          <div className="p-5 rounded-xl bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-200 dark:border-[#232732] flex items-center justify-center gap-2.5 text-xs text-slate-600 dark:text-slate-300">
            <Loader2 className="w-4 h-4 animate-spin text-blue-600 dark:text-blue-400" />
            <span>{lang === 'id' ? 'Memeriksa sesi Akun VZ...' : 'Checking VZ Account session...'}</span>
          </div>
        ) : user.isAuthenticated ? (
          <div className="space-y-3">
            <div className="p-4 rounded-xl bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-200 dark:border-[#232732] space-y-3">
              <div className="flex items-center gap-3">
                {user.picture ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.picture}
                    alt={user.name}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-full object-cover border border-slate-200 dark:border-[#2A303E] shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {user.name}
                    </p>
                    {user.emailVerified && (
                      <CheckCircle2
                        className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                        aria-label={lang === 'id' ? 'Email terverifikasi' : 'Verified email'}
                      />
                    )}
                  </div>
                  <p className="font-mono text-xs text-slate-500 dark:text-slate-400 truncate">
                    {user.email || user.sub}
                  </p>
                </div>
                <span className="font-mono text-xs text-emerald-700 dark:text-emerald-400 shrink-0">
                  {lang === 'id' ? 'Aktif' : 'Active'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <a
                  href={ACCOUNT_PORTAL_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium whitespace-nowrap"
                >
                  <span>{lang === 'id' ? 'Kelola Akun VZ' : 'Manage VZ Account'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1C212D] disabled:opacity-60 cursor-pointer"
                >
                  {authBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <LogOut className="w-3.5 h-3.5" />
                  )}
                  <span>{lang === 'id' ? 'Keluar Sesi' : 'Sign Out'}</span>
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-[#232732] overflow-hidden">
              <button
                type="button"
                onClick={() => setShowProfileDetails((prev) => !prev)}
                aria-expanded={showProfileDetails}
                className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1A1F2B] cursor-pointer"
              >
                <span>{lang === 'id' ? 'Ringkasan Identitas Akun' : 'Account Identity Summary'}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    showProfileDetails ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {showProfileDetails && (
                <dl className="px-3.5 py-3 bg-[#FAFAFA] dark:bg-[#0B0D11] border-t border-slate-200 dark:border-[#232732] space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">
                      {lang === 'id' ? 'Email Utama' : 'Primary Email'}
                    </dt>
                    <dd className="font-mono text-slate-800 dark:text-slate-200 truncate">
                      {user.email || '—'}
                    </dd>
                  </div>
                  {vzMailDisplay && (
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                        <Mail className="w-3 h-3" />
                        <span>VZ Mail</span>
                      </dt>
                      <dd className="font-mono text-blue-600 dark:text-blue-400 truncate">
                        {vzMailDisplay}
                      </dd>
                    </div>
                  )}
                  {usernameDisplay && (
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-slate-500 dark:text-slate-400">Username</dt>
                      <dd className="font-mono text-slate-800 dark:text-slate-200 truncate">
                        @{usernameDisplay}
                      </dd>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">
                      {lang === 'id' ? 'Status Verifikasi' : 'Verification Status'}
                    </dt>
                    <dd className="text-emerald-700 dark:text-emerald-400 font-medium">
                      {user.emailVerified
                        ? lang === 'id'
                          ? 'Terverifikasi'
                          : 'Verified'
                        : lang === 'id'
                          ? 'Aktif'
                          : 'Active'}
                    </dd>
                  </div>
                </dl>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <button
              type="button"
              disabled={authBusy}
              onClick={onLogin}
              className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {authBusy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <LogIn className="w-4 h-4" />
              )}
              <span>
                {lang === 'id' ? 'Masuk dengan Akun VZ' : 'Sign In with VZ Account'}
              </span>
            </button>

            <button
              type="button"
              disabled={authBusy}
              onClick={onSignup}
              className="w-full py-2.5 px-4 rounded-lg border border-slate-200 dark:border-[#2A303E] hover:bg-slate-50 dark:hover:bg-[#1A1F2B] disabled:opacity-60 text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>
                {lang === 'id' ? 'Daftar Akun VZ Baru' : 'Create New VZ Account'}
              </span>
            </button>

            <a
              href={ACCOUNT_PORTAL_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2 px-4 rounded-lg text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-50 dark:hover:bg-[#1A1F2B] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <span>{lang === 'id' ? 'Buka Dasbor Akun VZ (myaccount.vz.gay)' : 'Open VZ Account Dashboard (myaccount.vz.gay)'}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
