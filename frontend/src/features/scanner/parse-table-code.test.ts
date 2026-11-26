import { describe, expect, it } from 'vitest';
import { parseTableCode } from './parse-table-code';

describe('parseTableCode', () => {
  it('turns a table address into an in-app path, whatever host printed it', () => {
    for (const origin of ['http://localhost:3000', 'https://tables.example.com', 'http://192.168.1.20:8089']) {
      expect(parseTableCode(`${origin}/r/demo-cafe/t/DEMO-CLIFTON-T1`)).toBe('/r/demo-cafe/t/DEMO-CLIFTON-T1');
    }
  });

  it('tolerates surrounding space, a trailing slash and query parameters', () => {
    expect(parseTableCode('  https://x.test/r/demo-cafe/t/abcdEFGH_-12/?utm=card ')).toBe('/r/demo-cafe/t/abcdEFGH_-12');
  });

  it.each([
    ['plain text', 'hello'],
    ['another website', 'https://evil.example/login'],
    ['a script address', 'javascript:alert(1)//r/demo-cafe/t/DEMO-CLIFTON-T1'],
    ['a different scheme', 'ftp://x.test/r/demo-cafe/t/DEMO-CLIFTON-T1'],
    ['a token that is too short', 'https://x.test/r/demo-cafe/t/abc'],
    ['an unsafe token', 'https://x.test/r/demo-cafe/t/abc%2F..%2Fadmin'],
    ['a bad restaurant name', 'https://x.test/r/Demo_Cafe/t/DEMO-CLIFTON-T1'],
    ['extra path segments', 'https://x.test/r/demo-cafe/t/DEMO-CLIFTON-T1/pay'],
    ['a path only', '/r/demo-cafe/t/DEMO-CLIFTON-T1'],
    ['nothing', ''],
  ])('rejects %s', (_name, text) => expect(parseTableCode(text)).toBeNull());
});
