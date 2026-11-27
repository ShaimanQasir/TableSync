/** Runtime settings. Everything is optional: the defaults work with the Next.js rewrite and a local backend. */
export const env = {
  /** The browser calls its own origin; `next.config.ts` forwards `/v1/*` to the backend, which keeps the refresh cookie first-party. */
  apiBaseUrl: process.env.NEXT_PUBLIC_API_BASE_URL ?? '/v1',
  /**
   * Socket.IO address. By default the local API, since the app then runs apart from it (`next dev` or `next start`).
   * An empty value means "the page's own origin", which the Docker build sets: behind one reverse proxy any domain works.
   */
  socketUrl: process.env.NEXT_PUBLIC_SOCKET_URL ?? 'http://localhost:3001',
  /** Identifies this build; the offline worker is versioned with it (set in next.config.ts). */
  buildId: process.env.NEXT_PUBLIC_BUILD_ID ?? 'dev',
} as const;
