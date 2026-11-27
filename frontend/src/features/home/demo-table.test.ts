import { describe, expect, it } from 'vitest';
import { demoTablePath, demoTableUrl } from './demo-table';

describe('the demo table address', () => {
  it('is the table entry page of demo table T1', () => {
    expect(demoTablePath()).toBe('/r/demo-cafe/t/DEMO-CLIFTON-T1');
  });

  it('uses whatever address the visitor is on, such as a network address', () => {
    expect(demoTableUrl('http://192.168.1.20')).toBe('http://192.168.1.20/r/demo-cafe/t/DEMO-CLIFTON-T1');
  });

  it('does not double the slash when the address ends with one', () => {
    expect(demoTableUrl('http://localhost:8088/')).toBe('http://localhost:8088/r/demo-cafe/t/DEMO-CLIFTON-T1');
  });
});
