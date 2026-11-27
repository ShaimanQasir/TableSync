import { resolve } from 'node:path';
import type { NextConfig } from 'next';

/** Where `/v1/*` is forwarded when the app is reached directly (the Docker stack puts a reverse proxy in front and routes `/v1` itself). */
const API_ORIGIN = process.env.API_ORIGIN ?? 'http://localhost:3001';

/** The shared contracts package lives next door in backend/, so the bundler and the file tracer must be allowed to read outside frontend/. */
const MONOREPO_ROOT = resolve(import.meta.dirname, '..');

/**
 * One id per build (CI can pass BUILD_ID, for example the commit). The offline worker is versioned with it, so every deploy
 * reaches installed phones. Stored in the environment so the build's worker processes, which load this file again, agree.
 */
process.env.BUILD_ID ||= Date.now().toString(36);
const BUILD_ID = process.env.BUILD_ID;

const nextConfig: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: MONOREPO_ROOT,
  poweredByHeader: false,
  generateBuildId: () => BUILD_ID,
  env: { NEXT_PUBLIC_BUILD_ID: BUILD_ID },
  transpilePackages: ['@tablesync/contracts', '@tablesync/games'],
  turbopack: {
    root: MONOREPO_ROOT,
    rules: { '*.css': { loaders: ['@tailwindcss/turbopack'], as: '*.css' } },
  },
  /** The browser talks to its own origin, so the httpOnly refresh cookie is first-party and CORS is not needed. */
  async rewrites() {
    return [{ source: '/v1/:path*', destination: `${API_ORIGIN}/v1/:path*` }];
  },
  async headers() {
    return [
      {
        // The offline worker must always be checked for a new version, never served from a cache.
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          // The camera is allowed for this site only: the table code scanner needs it.
          { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
};

export default nextConfig;
