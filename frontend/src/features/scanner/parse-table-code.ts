import { qrToken as qrTokenRule, slug as slugRule } from '@tablesync/contracts';
import { ROUTES } from '@/config/routes';

const TABLE_PATH = /^\/r\/([^/]+)\/t\/([^/]+)\/?$/;

/**
 * Reads the text inside a scanned code. Only a TableSync table address is accepted, and the answer is a path **inside this app**:
 * whatever website a code names, scanning it can never send the guest anywhere else.
 */
export function parseTableCode(text: string): string | null {
  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  const [, slug, token] = TABLE_PATH.exec(url.pathname) ?? [];
  const valid = slugRule.safeParse(slug).success && qrTokenRule.safeParse(token).success;
  return valid ? ROUTES.tableEntry(slug, token) : null;
}
