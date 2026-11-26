import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { BuilderShell } from '@/components/BuilderShell';
import { resolveAuth0Config } from '@/lib/auth0Helpers';
import { readWorkspaceStore } from '@/lib/serverStore';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Kotak Masuk Abuse — VZ Builder Moderation',
  description: 'Panel moderasi laporan abuse dan DMCA khusus Owner ekosistem vz.gay.',
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default async function ModerationPage() {
  const headerList = await headers();
  const hostHeader =
    headerList.get('x-vz-portal-host') ||
    headerList.get('x-forwarded-host') ||
    headerList.get('host') ||
    'builder.vz.gay';

  const store = readWorkspaceStore();
  const auth0Config = resolveAuth0Config();

  return (
    <BuilderShell
      initialData={store}
      initialHostHeader={hostHeader}
      auth0Config={auth0Config}
      initialView="moderation"
    />
  );
}
