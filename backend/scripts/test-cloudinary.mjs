// End-to-end test of the Cloudinary integration without a Cloudinary account: a local stand-in receives the signed upload and
// delete calls the API makes. It checks the signature, decodes the uploaded PNG to prove the code opens the right table,
// and covers reuse, rotation, removal, dish photos and an outage (the picture is kept in the database, then uploaded once the
// service is back).
//   Needs the local database and Redis (npm run infra:up), demo data and a built API (npm run build).
//   npm run test:cloudinary
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';
import selfsigned from 'selfsigned';

const CLOUD = 'democloud';
const KEY = 'key123';
const SECRET = 'secret456';
const API = 'http://127.0.0.1:3011/v1';

const calls = [];
let failing = false;
let passed = 0;
let failed = 0;
const check = (ok, name, detail = '') => {
  if (ok) passed++;
  else failed++;
  console.log(`  ${ok ? 'PASS' : 'FAIL'} ${name}${ok || !detail ? '' : `\n         ${detail}`}`);
};

// --- stand-in for api.cloudinary.com --------------------------------------------------------------------------------------
// The SDK only speaks HTTPS: a throwaway certificate for localhost, trusted by the spawned API alone.
const pems = await selfsigned.generate([{ name: 'commonName', value: 'localhost' }], {
  extensions: [{ name: 'subjectAltName', altNames: [{ type: 2, value: 'localhost' }] }],
});
const certDir = mkdtempSync(join(tmpdir(), 'tablesync-cloudinary-'));
const certFile = join(certDir, 'cert.pem');
writeFileSync(certFile, pems.cert);
const fake = createServer({ key: pems.private, cert: pems.cert }, async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const request = new Request('http://fake', { method: 'POST', headers: { 'content-type': req.headers['content-type'] }, body: Buffer.concat(chunks) });
  const form = Object.fromEntries((await request.formData()).entries());
  const action = req.url.endsWith('/upload') ? 'upload' : req.url.endsWith('/destroy') ? 'destroy' : 'unknown';
  // Cloudinary's signature: SHA-1 over the sorted parameters (without file, key and signature) followed by the API secret.
  const signed = Object.keys(form).filter((k) => !['file', 'api_key', 'signature', 'resource_type'].includes(k)).sort().map((k) => `${k}=${form[k]}`).join('&');
  const signatureOk = createHash('sha1').update(signed + SECRET).digest('hex') === form.signature && form.api_key === KEY;
  calls.push({ action, path: req.url, form, signatureOk });
  const reply = (status, body) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
  if (failing) return reply(500, { error: { message: 'simulated outage' } });
  if (!signatureOk) return reply(401, { error: { message: 'Invalid Signature' } });
  if (action === 'upload') return reply(200, { public_id: form.public_id, secure_url: `https://res.cloudinary.com/${CLOUD}/image/upload/v1/${form.public_id}.png` });
  return reply(200, { result: 'ok' });
});
await new Promise((resolve) => fake.listen(4555, 'localhost', resolve));

// --- the real API, pointed at the stand-in -------------------------------------------------------------------------------
// Whatever the test creates, removed at the end even when a check fails.
let cleanUp = async () => {};
const api = spawn(process.execPath, ['dist/main.js'], {
  cwd: fileURLToPath(new URL('../apps/api', import.meta.url)),
  env: { ...process.env, PORT: '3011', CLOUDINARY_URL: `cloudinary://${KEY}:${SECRET}@${CLOUD}`, CLOUDINARY_API_BASE: 'https://localhost:4555', NODE_EXTRA_CA_CERTS: certFile },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let apiLog = '';
api.stdout.on('data', (d) => (apiLog += d));
api.stderr.on('data', (d) => (apiLog += d));

async function call(method, path, token, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, ...(await res.json()) };
}

const decode = (dataUrl) => {
  const png = PNG.sync.read(Buffer.from(dataUrl.split(',')[1], 'base64'));
  return jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data;
};
const uploads = () => calls.filter((c) => c.action === 'upload');
const destroys = () => calls.filter((c) => c.action === 'destroy');

try {
  for (let i = 0; i < 60; i++) {
    if (await fetch('http://127.0.0.1:3011/health/ready').then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const login = await call('POST', '/auth/login', null, { email: 'manager@democafe.test', password: 'Passw0rd!2026' });
  const token = login.data.accessToken;
  const me = await call('GET', '/auth/me', token);
  const restaurant = me.data.memberships[0].restaurant.id;
  const branches = await call('GET', `/restaurants/${restaurant}/branches`, token);
  const branch = branches.data.find((b) => b.name === 'Clifton').id;
  const area = (await call('POST', `/branches/${branch}/areas`, token, { name: `Cloud ${Date.now()}` })).data.id;
  cleanUp = async () => {
    const floor = await call('GET', `/branches/${branch}/floor`, token);
    for (const table of floor.data.areas.find((a) => a.id === area)?.tables ?? []) await call('DELETE', `/tables/${table.id}`, token);
    await call('DELETE', `/areas/${area}`, token);
  };

  console.log('Creating a table uploads its QR picture');
  const created = await call('POST', `/areas/${area}/tables`, token, { label: 'C1' });
  check(created.status === 201, 'table created', JSON.stringify(created));
  check(created.data.qr?.storage === 'CLOUDINARY' && created.data.qr.imageUrl.startsWith(`https://res.cloudinary.com/${CLOUD}/`), 'the response carries the Cloudinary image address', JSON.stringify(created.data.qr));
  const first = uploads().at(-1);
  check(uploads().length === 1 && first.path === `/v1_1/${CLOUD}/image/upload`, 'exactly one upload to the right account', `${uploads().length} ${first?.path}`);
  check(first.signatureOk, 'the upload is correctly signed');
  check(first.form.public_id.includes(`/qr-${created.data.id}-`), 'stored in the TableSync folder, named after the table', first.form.public_id);
  check(decode(first.form.file) === created.data.qr.url, 'the uploaded picture decodes to the table guest address', `${decode(first.form.file)} vs ${created.data.qr.url}`);

  console.log('The stored picture is reused');
  const again = await call('GET', `/tables/${created.data.id}/qr`, token);
  check(again.data.imageUrl === created.data.qr.imageUrl && uploads().length === 1, 'no second upload');

  console.log('Rotating the code replaces the picture and deletes the old one');
  const rotated = await call('POST', `/tables/${created.data.id}/qr/rotate`, token);
  check(rotated.data.imageUrl !== again.data.imageUrl && uploads().length === 2, 'a new picture is uploaded');
  check(decode(uploads().at(-1).form.file) === rotated.data.url, 'it encodes the new address');
  check(destroys().length === 1 && destroys()[0].form.public_id === first.form.public_id && destroys()[0].signatureOk, 'the old picture is deleted');

  console.log('Removing the table deletes its picture');
  const removed = await call('DELETE', `/tables/${created.data.id}`, token);
  check(removed.status === 200 && destroys().at(-1).form.public_id === uploads().at(-1).form.public_id, 'picture deleted with the table');

  console.log('Dish photos are uploaded, replaced and deleted');
  const dishes = await call('GET', `/restaurants/${restaurant}/dishes`, token);
  const dish = dishes.data.find((d) => d.imagePath === null);
  const picture = `data:image/png;base64,${PNG.sync.write(new PNG({ width: 4, height: 4 })).toString('base64')}`;
  const removePhoto = () => call('DELETE', `/dishes/${dish.id}/photo`, token);
  const removeFloor = cleanUp;
  cleanUp = async () => {
    await removePhoto();
    await removeFloor();
  };
  const withPhoto = await call('PUT', `/dishes/${dish.id}/photo`, token, { image: picture });
  const photo = uploads().at(-1);
  check(withPhoto.status === 200 && withPhoto.data.imagePath?.startsWith(`https://res.cloudinary.com/${CLOUD}/`), 'the dish carries the Cloudinary image address', JSON.stringify(withPhoto).slice(0, 200));
  check(photo.signatureOk && photo.form.public_id.includes('/dish-') && photo.form.file === picture, 'the picture itself is uploaded, signed, under a dish name', photo.form.public_id);
  await call('PUT', `/dishes/${dish.id}/photo`, token, { image: picture });
  check(destroys().at(-1).form.public_id === photo.form.public_id, 'replacing a photo deletes the old one');
  const second = uploads().at(-1);
  const bare = await removePhoto();
  check(bare.status === 200 && bare.data.imagePath === null && destroys().at(-1).form.public_id === second.form.public_id, 'removing a photo deletes it');

  console.log('An upload outage never blocks the floor');
  failing = true;
  const offline = await call('POST', `/areas/${area}/tables`, token, { label: 'C2' });
  check(offline.status === 201 && offline.data.qr.storage === 'DATABASE', 'table is still created, picture kept in the database', JSON.stringify(offline).slice(0, 200));
  check(decode(offline.data.qr.imageUrl) === offline.data.qr.url, 'and it is a working QR code');
  const attempts = uploads().length;
  const whilePaused = await call('GET', `/tables/${offline.data.id}/qr`, token);
  check(uploads().length === attempts && whilePaused.data.storage === 'DATABASE', 'uploads pause after a failure, so viewing the code does not wait for the service');
  failing = false;
  console.log('  ...waiting for the 30 second pause to end');
  await new Promise((r) => setTimeout(r, 31_000));
  const recovered = await call('GET', `/tables/${offline.data.id}/qr`, token);
  check(recovered.data.storage === 'CLOUDINARY', 'uploaded once the service is back', recovered.data.storage);
  check(!apiLog.includes(SECRET), 'the API secret never appears in the logs');
} catch (err) {
  failed++;
  console.error(err, apiLog.slice(-2000));
} finally {
  await cleanUp().catch((err) => console.error('Clean-up failed:', err.message));
  api.kill();
  fake.close();
  rmSync(certDir, { recursive: true, force: true });
}
console.log(`\nResult: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
