// Tiny JSON path reader for the curl test scripts (no external jq needed).
// Usage: node jq.mjs '<path>' < body.json
//   .user.email   .items[0].id   .items.length   read inside the response envelope's `data`
//   @status  @success  @message  @data           read the envelope itself
import { readFileSync } from 'node:fs';

let path = process.argv[2] ?? '.';
let value;
try {
  value = JSON.parse(readFileSync(0, 'utf8'));
} catch {
  console.log('<not-json>');
  process.exit(0);
}
const isEnvelope = (v) => v && typeof v === 'object' && ['status', 'success', 'message', 'data'].every((k) => k in v);
if (path.startsWith('@')) path = `.${path.slice(1)}`;
else if (isEnvelope(value)) value = value.data;

for (const part of path.replace(/\[(\d+)\]/g, '.$1').split('.').filter(Boolean)) {
  value = value === null || value === undefined ? undefined : value[part];
}
console.log(value === undefined ? '<undefined>' : typeof value === 'object' ? JSON.stringify(value) : String(value));
