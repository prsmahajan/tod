import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site-url';

export default function sitemap(): MetadataRoute.Sitemap {
  return ['', '/mission', '/impact', '/support', '/contact', '/privacy', '/terms', '/refund']
    .map(path => ({ url: SITE_URL + path }));
}
