import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const restrictedPaths = ['/api/', '/moderation', '/edit/', '/preview/', '/internal/', '/auth/'];
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/'],
        disallow: restrictedPaths,
      },
      {
        userAgent: ['GPTBot', 'CCBot', 'ClaudeBot', 'Google-Extended', 'Bytespider', 'anthropic-ai'],
        disallow: restrictedPaths,
      },
    ],
    sitemap: 'https://builder.vz.gay/sitemap.xml',
  };
}
