'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import { completeVzOidcCallback } from '@/lib/auth0Client';
import { parseAuth0CallbackParams, resolveAuth0Config } from '@/lib/auth0Helpers';

function sanitizeReturnPath(raw: string | undefined): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '/';
  if (raw.startsWith('/auth/callback')) return '/';
  return raw;
}

export default function VzOidcCallbackPage() {
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const finishLogin = async () => {
      const query = parseAuth0CallbackParams(window.location.search);

      if (query.kind === 'error') {
        const msg = query.description ? `${query.error}: ${query.description}` : query.error;
        if (window.opener && window.opener !== window) {
          window.opener.postMessage(
            { type: 'vz_oidc_callback', ok: false, error: msg },
            window.location.origin
          );
          window.close();
          return;
        }
        if (active) setErrorMsg(msg);
        return;
      }

      if (query.kind !== 'callback') {
        window.location.replace('/');
        return;
      }

      const config = resolveAuth0Config();
      const result = await completeVzOidcCallback(config, query.code, query.state);

      if (window.opener && window.opener !== window) {
        const host = (window.location.hostname || 'default_host')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 48) || 'default_host';
        let session = null;
        try {
          const raw = window.sessionStorage.getItem(`${host}::vz_oidc_session`);
          if (raw) session = JSON.parse(raw);
        } catch {
          session = null;
        }
        window.opener.postMessage(
          {
            type: 'vz_oidc_callback',
            ok: !result.error && result.user.isAuthenticated,
            session,
            error: result.error,
          },
          window.location.origin
        );
        window.close();
        return;
      }

      if (result.error) {
        if (active) setErrorMsg(result.error);
        return;
      }

      window.location.replace(sanitizeReturnPath(result.returnTo));
    };

    void finishLogin();
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="min-h-screen bg-[#FAFAFA] dark:bg-[#0B0D11] flex items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] p-6 text-center space-y-4">
        {errorMsg ? (
          <>
            <div className="w-10 h-10 rounded-full bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h1 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Gagal Menyelesaikan Login
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {errorMsg}
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.location.replace('/')}
              className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              Kembali ke Dasbor
            </button>
          </>
        ) : (
          <>
            <Loader2 className="w-6 h-6 animate-spin text-blue-600 dark:text-blue-400 mx-auto" />
            <div className="space-y-1">
              <h1 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Menyelesaikan Masuk Akun VZ
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Mohon tunggu sebentar, Anda akan diarahkan kembali ke ruang kerja...
              </p>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
