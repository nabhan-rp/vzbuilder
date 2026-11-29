import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/'],
        disallow: ['/api/', '/moderation', '/edit/', '/preview/'],
      },
    ],
    sitemap: 'https://builder.vz.gay/sitemap.xml',
  };
}
