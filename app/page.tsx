import { headers } from 'next/headers';
import { BuilderShell } from '@/components/BuilderShell';
import { resolveAuth0Config } from '@/lib/auth0Helpers';
import { readWorkspaceStore } from '@/lib/serverStore';

export const dynamic = 'force-dynamic';

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ host?: string | string[] }>;
}) {
  const store = readWorkspaceStore();
  const auth0Config = resolveAuth0Config();
  const headerList = await headers();
  const resolvedSearchParams = await searchParams;
  const hostQuery = Array.isArray(resolvedSearchParams.host)
    ? resolvedSearchParams.host[0]
    : resolvedSearchParams.host;

  const hostHeader =
    hostQuery ||
    headerList.get('x-vz-portal-host') ||
    headerList.get('x-forwarded-host') ||
    headerList.get('host') ||
    'builder.vz.gay';

  return (
    <BuilderShell
      initialData={store}
      initialHostHeader={hostHeader}
      auth0Config={auth0Config}
    />
  );
}
