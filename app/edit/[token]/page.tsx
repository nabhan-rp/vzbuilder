import type { Metadata } from 'next';
import { resolveAuth0Config } from '@/lib/auth0Helpers';
import { SharedEditorView } from '@/components/SharedEditorView';

export const metadata: Metadata = {
  title: 'Shared Collaborative Editor — VZ Builder (No-Index)',
  description: 'Sesi tampilan editor kolaboratif real-time dengan proteksi anti-indeks mesin pencari.',
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
};

export default async function SharedEditorPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const auth0Config = resolveAuth0Config({
    domain:
      process.env.NEXT_PUBLIC_VZ_ACCOUNTS_URL ||
      process.env.VZ_ACCOUNTS_URL ||
      process.env.NEXT_PUBLIC_AUTH0_DOMAIN,
    clientId:
      process.env.NEXT_PUBLIC_VZ_OIDC_CLIENT_ID ||
      process.env.VZ_OIDC_CLIENT_ID ||
      process.env.NEXT_PUBLIC_AUTH0_CLIENT_ID,
  });
  return <SharedEditorView shareToken={token} auth0Config={auth0Config} />;
}
