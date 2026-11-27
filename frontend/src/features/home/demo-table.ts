import { ROUTES } from '@/config/routes';

/** The demo restaurant's first table, loaded by the demo seed. The home page offers it to visitors who want to try the app. */
export const demoTablePath = (): string => ROUTES.tableEntry('demo-cafe', 'DEMO-CLIFTON-T1');

/** The full address of the demo table on the given origin, as printed in its QR code. */
export const demoTableUrl = (origin: string): string => new URL(demoTablePath(), origin).toString();
