import { headers } from 'next/headers';

function isInternalPortalHost(host: string): boolean {
  const lower = host.toLowerCase().split(':')[0];
  return (
    !lower ||
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === 'builder.vz.gay' ||
    lower === 'business.vz.gay' ||
    lower === 'go-blog.vz.gay' ||
    lower.endsWith('.run.app') ||
    lower.endsWith('.workers.dev')
  );
}

export default async function UnclaimedSubdomainNotFound() {
  const headerList = await headers();
  const candidateHost =
    headerList.get('x-vz-tenant-host') ||
    headerList.get('x-original-host') ||
    headerList.get('x-forwarded-host') ||
    headerList.get('host') ||
    '';
  const displayHost = isInternalPortalHost(candidateHost)
    ? ''
    : candidateHost.toLowerCase().split(':')[0];

  return (
    <main
      data-vz-tenant-status="unclaimed"
      className="min-h-screen flex items-center justify-center p-6 bg-[#FAFAFA] dark:bg-[#0B0D11]"
    >
      <div className="max-w-md w-full p-6 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-4 text-center">
        {displayHost && (
          <p className="font-mono text-xs text-blue-600 dark:text-blue-400 break-all">
            {displayHost}
          </p>
        )}
        <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          Subdomain Belum Terdaftar
        </h1>
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          Subdomain ini tersedia untuk diklaim melalui VZ Builder (builder.vz.gay).
        </p>
        <a
          href="https://builder.vz.gay"
          className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
        >
          Kembali ke VZ Builder
        </a>
      </div>
    </main>
  );
}
