import { describe, expect, it } from 'vitest';
import { daysUntil } from './date-utils';

describe('policy date calculations', () => {
  it('calculates calendar-day difference without time drift', () => {
    expect(daysUntil('2026-09-09', '2026-08-25')).toBe(15);
    expect(daysUntil('2026-08-24', '2026-08-25')).toBe(-1);
  });
});
