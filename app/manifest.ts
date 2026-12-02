import type { MetadataRoute } from 'next';
import { buildPortalWebManifest } from '@/lib/pwaManifest';

export default function manifest(): MetadataRoute.Manifest {
  const data = buildPortalWebManifest({ portalQuery: 'builder' });
  return {
    id: data.id,
    name: data.name,
    short_name: data.short_name,
    description: data.description,
    start_url: data.start_url,
    scope: data.scope,
    display: data.display,
    orientation: data.orientation,
    background_color: data.background_color,
    theme_color: data.theme_color,
    lang: data.lang,
    categories: data.categories,
    icons: data.icons,
    shortcuts: data.shortcuts,
  };
}
