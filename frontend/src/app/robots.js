// The staging copy must never be indexed, whatever address it is reached on.
const IS_STAGING = process.env.STAGING === '1';

export default function robots() {
  if (IS_STAGING) {
    return { rules: { userAgent: '*', disallow: '/' } };
  }
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin', '/api/admin/'],
    },
    sitemap: 'https://selbstfahrervermietversicherung.online/sitemap.xml',
  };
}
