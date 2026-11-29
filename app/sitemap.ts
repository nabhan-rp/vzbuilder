import type { MetadataRoute } from 'next';
import { readWorkspaceStore } from '@/lib/serverStore';

export default function sitemap(): MetadataRoute.Sitemap {
  const store = readWorkspaceStore();
  const baseEntries: MetadataRoute.Sitemap = [
    { url: 'https://builder.vz.gay/', lastModified: new Date(), changeFrequency: 'daily', priority: 1 },
    { url: 'https://business.vz.gay/', lastModified: new Date(), changeFrequency: 'daily', priority: 0.9 },
    { url: 'https://go-blog.vz.gay/', lastModified: new Date(), changeFrequency: 'daily', priority: 0.9 },
  ];

  const tenantEntries: MetadataRoute.Sitemap = store.sites
    .filter((s) => s.status === 'published' && !s.deletedAt)
    .map((s) => ({
      url: `https://${s.hostname}/`,
      lastModified: new Date(s.updatedAt),
      changeFrequency: 'weekly',
      priority: 0.8,
    }));

  return [...baseEntries, ...tenantEntries];
}
