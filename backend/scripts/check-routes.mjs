// Static guard for the API's structural rules. Fails (exit 1) when a route breaks one of them, so a new endpoint cannot
// quietly skip authentication, tenant scoping, rate limiting or input validation.
//   node scripts/check-routes.mjs
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('../apps/api/src/modules', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
const controllers = walk(ROOT).filter((f) => f.endsWith('.controller.ts'));

const violations = [];
let routes = 0;

for (const file of controllers) {
  const src = readFileSync(file, 'utf8');
  const classStart = src.search(/export class \w+Controller|\nclass \w+Controller/);
  const classHeader = src.slice(Math.max(0, src.lastIndexOf('@Controller', classStart)), classStart);
  const prefix = (/@Controller\(\s*(?:\{\s*path:\s*)?['"]([^'"]*)['"]/.exec(classHeader) ?? [])[1] ?? '';
  const classDecorators = classHeader;
  const rel = file.slice(ROOT.length + 1);

  const verbs = [...src.matchAll(/@(Get|Post|Put|Patch|Delete)\(([^)]*)\)/g)];
  for (const match of verbs) {
    routes++;
    const start = match.index;
    const sigAt = src.slice(start).search(/\n  (?:async )?\w+\(/);
    const header = src.slice(start, start + sigAt);
    const signature = src.slice(start + sigAt, src.indexOf('{', start + sigAt));
    const path = `${prefix}/${(/['"]([^'"]*)['"]/.exec(match[2]) ?? [])[1] ?? ''}`.replace(/\/+/g, '/');
    const id = `${match[1].toUpperCase()} /${path.replace(/^\//, '')}  (${rel})`;
    const has = (name) => new RegExp(`@${name}\\(`).test(header) || new RegExp(`@${name}\\(`).test(classDecorators);
    const fail = (rule) => violations.push(`${id}\n    ${rule}`);

    const kind = has('Public') ? 'public' : has('Staff') ? 'staff' : has('Guest') ? 'guest' : null;
    if (!kind) fail('declares no @Public, @Staff or @Guest');
    if (!/@Message\(\s*'[^'\n]{3,80}'\s*\)/.test(header)) fail("has no @Message('one line') for the response envelope");
    if (kind === 'staff' && /:[A-Za-z]+/.test(path) && !has('Scoped')) fail('staff route with a URL parameter has no @Scoped tenant check');
    if (kind === 'guest' && has('Scoped')) fail('guest route must not use @Scoped (guests are tied to their own session by token)');
    if (kind === 'public' && !has('RateLimit')) fail('public route has no @RateLimit policy');
    const scoped = /@Scoped\(\s*'[A-Za-z]+',\s*'([A-Za-z]+)'\s*\)/.exec(header);
    if (scoped && !path.includes(`:${scoped[1]}`)) fail(`@Scoped refers to :${scoped[1]} which is not in the route path`);
    if (/@Param\('/.test(signature) || /@Headers\(/.test(signature)) fail("uses @Param('x') or @Headers(): use a validated DTO (whole @Param(), @RequestHeaders())");
    for (const input of signature.matchAll(/@(Body|Query|Param)\(\)\s+\w+:\s*([A-Za-z0-9_]+)/g)) {
      if (!/(Dto|Params)$/.test(input[2])) fail(`@${input[1]}() is typed ${input[2]}, not a createDto class, so it would not be validated`);
    }
  }
}

if (violations.length > 0) {
  console.error(`Route check failed (${violations.length} problem${violations.length === 1 ? '' : 's'} in ${routes} routes):\n`);
  for (const v of violations) console.error(`  - ${v}`);
  process.exit(1);
}
console.log(`Route check passed: ${routes} routes declare auth, scope, rate limits and validated inputs.`);
