const BACKEND_URL = (
  process.env.BACKEND_URL ||
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  'http://127.0.0.1:5000'
).replace(/\/+$/, '');

const IS_PROD = process.env.NODE_ENV === 'production';
// The staging copy is served over plain http on an IP and port, so it must not
// ask the browser to upgrade its own requests to https or to remember the host
// as https-only. Live is unaffected: STAGING is set only on the staging server.
const IS_STAGING = process.env.STAGING === '1';

const SECURITY_HEADERS = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      // Next.js ships its hydration bootstrap inline.
      // React needs eval() in development; production never gets it.
      `script-src 'self' 'unsafe-inline'${IS_PROD ? '' : " 'unsafe-eval'"}`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      // The dev server pushes hot updates over a websocket.
      `connect-src 'self'${IS_PROD ? '' : ' ws: wss:'}`,
      "form-action 'self'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
      ...(IS_STAGING ? [] : ['upgrade-insecure-requests']),
    ].join('; '),
  },
  ...(IS_PROD && !IS_STAGING
    ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }]
    : []),
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  images: {
    // Served through the built-in optimizer (sharp): resized, AVIF/WebP.
    formats: ['image/avif', 'image/webp'],
    // The source photos here are no wider than about 1400px, so the default
    // 2048 and 3840 candidates would be upscales of the same file under a
    // different URL. The preload scanner and the img element could then pick
    // different candidates and the preloaded copy was downloaded for nothing.
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
  },
  async headers() {
    return [{ source: '/:path*', headers: SECURITY_HEADERS }];
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${BACKEND_URL}/api/:path*`,
      },
      {
        source: '/uploads/:path*',
        destination: `${BACKEND_URL}/uploads/:path*`,
      },
    ];
  },
};

export default nextConfig;
