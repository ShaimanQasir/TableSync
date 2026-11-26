// Checks that the configured Cloudinary key can really do what TableSync needs: sign in, upload a picture and delete it.
// Uses CLOUDINARY_URL from the environment, else from apps/api/.env, else from the repository's .env. The secret is never printed.
//   npm run check:cloudinary
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { request } from 'node:https';
import { fileURLToPath } from 'node:url';

const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

function configuredUrl() {
  if (process.env.CLOUDINARY_URL) return process.env.CLOUDINARY_URL;
  for (const relative of ['../apps/api/.env', '../../.env']) {
    const file = fileURLToPath(new URL(relative, import.meta.url));
    if (!existsSync(file)) continue;
    const line = readFileSync(file, 'utf8').split(/\r?\n/).find((l) => /^\s*CLOUDINARY_URL\s*=\s*\S/.test(l));
    if (line) return line.slice(line.indexOf('=') + 1).trim();
  }
  return undefined;
}

const value = configuredUrl();
if (!value) {
  console.error('CLOUDINARY_URL is not set (environment, backend/apps/api/.env or .env). Format: cloudinary://<api key>:<api secret>@<cloud name>');
  process.exit(1);
}
const { username: apiKey, password: secret, hostname: cloud } = new URL(value);

function call(method, path, { body, headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const req = request({ host: 'api.cloudinary.com', path: `/v1_1/${cloud}${path}`, method, timeout: 30_000, headers }, (res) => {
      let text = '';
      res.on('data', (chunk) => (text += chunk));
      res.on('end', () => {
        let json = {};
        try { json = JSON.parse(text); } catch { /* not JSON */ }
        resolve({ status: res.statusCode, error: res.headers['x-cld-error'] ?? json.error?.message, json });
      });
    });
    req.on('timeout', () => req.destroy(new Error('Cloudinary did not answer within 30 seconds')));
    req.on('error', reject);
    req.end(body);
  });
}

/** A signed upload API call: SHA-1 over the sorted parameters followed by the secret. */
function signed(action, params, extra = {}) {
  const all = { ...params, timestamp: String(Math.floor(Date.now() / 1000)) };
  const toSign = Object.keys(all).sort().map((k) => `${k}=${all[k]}`).join('&');
  const body = new URLSearchParams({ ...all, ...extra, api_key: apiKey, signature: createHash('sha1').update(toSign + secret).digest('hex') }).toString();
  return call('POST', `/image/${action}`, { body, headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(body) } });
}

function fail(step, result) {
  console.log(`  FAIL ${step} (HTTP ${result.status}) ${result.error ?? ''}`);
  if (result.status === 401) console.log('       The cloud name, API key or API secret is wrong. Copy "API environment variable" from the Cloudinary console again.');
  if (result.status === 403) console.log('       The key is valid but lacks permission. In the Cloudinary console: Settings > API Keys > assign this key a role that may create and delete assets (for example Master Admin), or use a key that has it.');
  process.exit(1);
}

console.log(`Checking Cloudinary cloud "${cloud}"`);
const ping = await call('GET', '/ping', { headers: { Authorization: `Basic ${Buffer.from(`${apiKey}:${secret}`).toString('base64')}` } });
if (ping.status !== 200) fail('sign in', ping);
console.log('  OK   the key and secret are accepted');
const publicId = 'tablesync-connection-check';
const upload = await signed('upload', { public_id: publicId, overwrite: '1' }, { file: PIXEL });
if (upload.status !== 200) fail('upload a picture', upload);
console.log('  OK   upload allowed');
const removed = await signed('destroy', { public_id: publicId });
if (removed.status !== 200 || removed.json.result !== 'ok') fail('delete the picture', removed);
console.log('  OK   delete allowed\nCloudinary is ready: table QR pictures will be uploaded.');
