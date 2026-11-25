import { settleBill } from './settlement';
import { derivePaymentState } from './state';

const dues = [{ guestId: 'a', totalMinor: 1000 }, { guestId: 'b', totalMinor: 500 }];

describe('settleBill', () => {
  it('starts with everything outstanding', () => {
    const s = settleBill(1500, dues, []);
    expect(s.guests.map((g) => g.outstandingMinor)).toEqual([1000, 500]);
    expect(s).toMatchObject({ paidMinor: 0, pendingMinor: 0, outstandingMinor: 1500, paid: false });
  });

  it('counts confirmed and pending payments, ignores failed ones', () => {
    const s = settleBill(1500, dues, [
      { guestId: 'a', amountMinor: 400, state: 'CONFIRMED' },
      { guestId: 'a', amountMinor: 300, state: 'PENDING' },
      { guestId: 'a', amountMinor: 999, state: 'FAILED' },
    ]);
    expect(s.guests[0]).toEqual({ guestId: 'a', dueMinor: 1000, paidMinor: 400, pendingMinor: 300, outstandingMinor: 300 });
    expect(s).toMatchObject({ paidMinor: 400, pendingMinor: 300, outstandingMinor: 800, paid: false });
  });

  it('is paid only when confirmed payments cover the total', () => {
    expect(settleBill(1500, dues, [{ guestId: 'a', amountMinor: 1500, state: 'PENDING' }]).paid).toBe(false);
    expect(settleBill(1500, dues, [{ guestId: 'a', amountMinor: 1000, state: 'CONFIRMED' }, { guestId: 'b', amountMinor: 500, state: 'CONFIRMED' }]).paid).toBe(true);
  });

  it('never reports a negative outstanding amount', () => {
    expect(settleBill(100, [{ guestId: 'a', totalMinor: 100 }], [{ guestId: 'a', amountMinor: 150, state: 'CONFIRMED' }]).guests[0]?.outstandingMinor).toBe(0);
  });
});

describe('derivePaymentState', () => {
  it('derives from timestamps', () => {
    const t = new Date();
    expect(derivePaymentState({ confirmedAt: null, failedAt: null })).toBe('PENDING');
    expect(derivePaymentState({ confirmedAt: t, failedAt: null })).toBe('CONFIRMED');
    expect(derivePaymentState({ confirmedAt: null, failedAt: t })).toBe('FAILED');
  });
});
