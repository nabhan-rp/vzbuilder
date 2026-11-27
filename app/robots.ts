import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/preview/'],
        disallow: ['/api/', '/moderation', '/edit/'],
      },
    ],
    sitemap: 'https://builder.vz.gay/sitemap.xml',
  };
}
