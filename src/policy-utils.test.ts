import { describe, expect, it } from 'vitest';
import {
  addPolicyYear,
  filterPolicies,
  isPastPolicy,
  isUpcomingPolicy,
  policiesRequiringNotification,
  sortPolicies,
  type PolicyRecord,
} from '../electron/policy-utils';

const policy = (overrides: Partial<PolicyRecord> = {}): PolicyRecord => ({
  id: 1,
  customerName: 'Zeynep Kaya',
  phone: '05550000000',
  company: 'Anadolu Sigorta',
  type: 'Kasko',
  policyNumber: 'KSK-20',
  startDate: '2025-08-26',
  endDate: '2026-09-02',
  warningDays: 7,
  premiumCents: 100000,
  status: 'ACTIVE',
  acknowledgedAt: null,
  notificationSentAt: null,
  ...overrides,
});

describe('policy rules', () => {
  it('calculates one policy year and clamps leap day to February 28', () => {
    expect(addPolicyYear('2026-08-26')).toBe('2027-08-26');
    expect(addPolicyYear('2028-02-29')).toBe('2029-02-28');
    expect(addPolicyYear('')).toBe('');
  });

  it('uses a fixed seven-day upcoming window', () => {
    expect(isUpcomingPolicy(policy({ endDate: '2026-09-02' }), '2026-08-26')).toBe(true);
    expect(isUpcomingPolicy(policy({ endDate: '2026-09-03' }), '2026-08-26')).toBe(false);
    expect(isUpcomingPolicy(policy({ endDate: '2026-08-26' }), '2026-08-26')).toBe(true);
    expect(isPastPolicy(policy({ endDate: '2026-08-25' }), '2026-08-26')).toBe(true);
  });

  it('filters every panel and searches all policy fields', () => {
    const records = [
      policy(),
      policy({ id: 2, customerName: 'Ahmet Demir', type: 'DASK', endDate: '2026-08-20' }),
      policy({ id: 3, customerName: 'Ayşe Çelik', status: 'CANCELLED', endDate: '2027-01-01' }),
    ];
    expect(filterPolicies(records, 'upcoming', '0555', '2026-08-26')).toHaveLength(1);
    expect(filterPolicies(records, 'past', 'dask', '2026-08-26')).toHaveLength(1);
    expect(filterPolicies(records, 'all', 'iptal', '2026-08-26')).toHaveLength(1);
  });

  it('sorts customer names with Turkish collation and active statuses first', () => {
    const records = [policy({ id: 1, customerName: 'Zeynep' }), policy({ id: 2, customerName: 'Ahmet' }), policy({ id: 3, customerName: 'Ayşe', status: 'CANCELLED' })];
    expect(sortPolicies(records, 'customerName', 'asc', '2026-08-26').map((item) => item.customerName)).toEqual(['Ahmet', 'Ayşe', 'Zeynep']);
    expect(sortPolicies(records, 'status', 'asc', '2026-08-26').map((item) => item.status)).toEqual(['ACTIVE', 'ACTIVE', 'CANCELLED']);
    expect(sortPolicies([policy({ id: 1, type: 'Trafik', customerName: 'Zeynep' }), policy({ id: 2, type: 'DASK', customerName: 'Ahmet' }), policy({ id: 3, type: 'DASK', customerName: 'Ayşe' })], 'type', 'asc', '2026-08-26').map((item) => item.type)).toEqual(['DASK', 'DASK', 'Trafik']);
    expect(sortPolicies([policy({ id: 1, policyNumber: 'KSK-20', endDate: '2026-09-10' }), policy({ id: 2, policyNumber: 'KSK-2', endDate: '2026-09-01' })], 'policyNumber', 'asc', '2026-08-26').map((item) => item.policyNumber)).toEqual(['KSK-2', 'KSK-20']);
    expect(sortPolicies([policy({ id: 1, endDate: '2026-09-10' }), policy({ id: 2, endDate: '2026-09-01' })], 'endDate', 'asc', '2026-08-26').map((item) => item.endDate)).toEqual(['2026-09-01', '2026-09-10']);
  });

  it('returns each due policy only until it has been notified or acknowledged', () => {
    const records = [policy({ id: 1 }), policy({ id: 2, notificationSentAt: '2026-08-26 08:00:00' }), policy({ id: 3, acknowledgedAt: '2026-08-26 08:00:00' })];
    expect(policiesRequiringNotification(records, '2026-08-26').map((item) => item.id)).toEqual([1]);
  });
});
