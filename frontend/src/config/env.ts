/** Runtime settings. Everything is optional: the defaults work with the Next.js rewrite and a local backend. */
export const env = {
  /** The browser calls its own origin; `next.config.ts` forwards `/v1/*` to the backend, which keeps the refresh cookie first-party. */
  apiBaseUrl: process.env.NEXT_PUBLIC_API_BASE_URL ?? '/v1',
  /**
   * Socket.IO address. Empty means "the page's own origin", which is what a deployment behind one reverse proxy needs
   * (any domain works, nothing is baked into the build). `next dev` runs apart from the API, so it defaults to the local API.
   */
  socketUrl: process.env.NEXT_PUBLIC_SOCKET_URL ?? (process.env.NODE_ENV === 'development' ? 'http://localhost:3001' : ''),
} as const;
