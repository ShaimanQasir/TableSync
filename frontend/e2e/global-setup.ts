import { BACKEND_ORIGIN as origin } from './helpers';

/** Fails fast with a clear message when the backend is not running, instead of a wall of timeouts. */
export default async function globalSetup(): Promise<void> {
  const ready = await fetch(`${origin}/health/ready`).then((r) => r.ok).catch(() => false);
  if (!ready) throw new Error(`The backend is not ready at ${origin}. In backend/: npm run infra:up, then npm run start (demo data seeded), or point E2E_BASE_URL (and E2E_API_URL) at a running deployment.`);
}
