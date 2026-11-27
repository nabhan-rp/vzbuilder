import type { Metadata } from 'next';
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
  return <SharedEditorView shareToken={token} />;
}
