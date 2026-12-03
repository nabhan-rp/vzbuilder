import type { Metadata } from 'next';
import TenantPreviewPage, {
  generateMetadata as generateRootPreviewMetadata,
} from '../page';

export const dynamic = 'force-dynamic';

function resolveSlugSearchParams(slugSegments: string[]): {
  post?: string;
  page?: string;
} {
  if (!Array.isArray(slugSegments) || slugSegments.length === 0) {
    return {};
  }
  const cleanSegments = slugSegments.map((s) => decodeURIComponent(s).trim()).filter(Boolean);
  if (cleanSegments[0]?.toLowerCase() === 'post' && cleanSegments[1]) {
    return { post: cleanSegments[1] };
  }
  return { page: cleanSegments.join('/') };
}

export async function generateMetadata(props: {
  params: Promise<{ host: string; slug: string[] }>;
}): Promise<Metadata> {
  const { host, slug } = await props.params;
  const resolved = resolveSlugSearchParams(slug);
  return generateRootPreviewMetadata({
    params: Promise.resolve({ host }),
    searchParams: Promise.resolve(resolved),
  });
}

export default async function TenantSubPagePreviewRoute(props: {
  params: Promise<{ host: string; slug: string[] }>;
}) {
  const { host, slug } = await props.params;
  const resolved = resolveSlugSearchParams(slug);
  return TenantPreviewPage({
    params: Promise.resolve({ host }),
    searchParams: Promise.resolve(resolved),
  });
}
