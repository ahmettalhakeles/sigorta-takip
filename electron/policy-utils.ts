export const WARNING_DAYS = 7;

export type PolicyPanel = 'all' | 'upcoming' | 'past';
export type PolicySortKey = 'customerName' | 'type' | 'policyNumber' | 'endDate' | 'status';
export type SortDirection = 'asc' | 'desc';

export interface PolicyRecord {
  id: number;
  customerName: string;
  phone: string;
  company: string;
  type: string;
  policyNumber: string;
  startDate: string;
  endDate: string;
  warningDays: number;
  premiumCents: number;
  status: string;
  acknowledgedAt: string | null;
  notificationSentAt: string | null;
}

export function addPolicyYear(dateValue: string): string {
  const [year, month, day] = dateValue.split('-').map(Number);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day) || month < 1 || month > 12 || day < 1 || day > 31) return '';
  const next = new Date(year + 1, month - 1, day);
  if (next.getMonth() !== month - 1) {
    return `${String(year + 1).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(new Date(year + 1, month, 0).getDate()).padStart(2, '0')}`;
  }
  return `${String(next.getFullYear()).padStart(4, '0')}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
}

export function daysUntil(date: string, today: string): number {
  const target = Date.parse(`${date}T00:00:00`);
  const reference = Date.parse(`${today}T00:00:00`);
  return Math.ceil((target - reference) / 86_400_000);
}

export function isUpcomingPolicy(policy: PolicyRecord, today: string): boolean {
  const days = daysUntil(policy.endDate, today);
  return policy.status === 'ACTIVE' && days >= 0 && days <= WARNING_DAYS;
}

export function isPastPolicy(policy: PolicyRecord, today: string): boolean {
  return policy.status === 'ACTIVE' && daysUntil(policy.endDate, today) < 0;
}

export function isPendingPolicy(policy: PolicyRecord, today: string): boolean {
  return isUpcomingPolicy(policy, today) && !policy.acknowledgedAt;
}

export function policyStatusLabel(policy: PolicyRecord, today: string): string {
  if (policy.status === 'CANCELLED') return 'İptal';
  if (policy.status === 'RENEWED') return 'Yenilendi';
  if (policy.acknowledgedAt) return 'İlgileniliyor';
  if (daysUntil(policy.endDate, today) < 0) return 'Süresi geçti';
  return 'Aktif';
}

function normalize(value: string): string {
  return value.toLocaleLowerCase('tr-TR').normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
}

export function policyMatchesQuery(policy: PolicyRecord, query: string, today: string): boolean {
  const normalizedQuery = normalize(query.trim());
  if (!normalizedQuery) return true;
  const searchable = [
    policy.customerName,
    policy.phone,
    policy.company,
    policy.type,
    policy.policyNumber,
    policy.startDate,
    policy.endDate,
    policyStatusLabel(policy, today),
  ].map(normalize).join(' ');
  return searchable.includes(normalizedQuery);
}

export function filterPolicies(policies: PolicyRecord[], panel: PolicyPanel, query: string, today: string): PolicyRecord[] {
  return policies.filter((policy) => {
    const inPanel = panel === 'all' || (panel === 'upcoming' && isUpcomingPolicy(policy, today)) || (panel === 'past' && isPastPolicy(policy, today));
    return inPanel && policyMatchesQuery(policy, query, today);
  });
}

export function sortPolicies(policies: PolicyRecord[], key: PolicySortKey, direction: SortDirection, today: string): PolicyRecord[] {
  const collator = new Intl.Collator('tr-TR', { numeric: true, sensitivity: 'base' });
  const statusRank = (policy: PolicyRecord): number => policy.status === 'ACTIVE' ? 0 : 1;
  const sorted = [...policies].sort((left, right) => {
    let result = 0;
    if (key === 'customerName') result = collator.compare(left.customerName, right.customerName);
    if (key === 'type') result = collator.compare(left.type, right.type);
    if (key === 'policyNumber') result = collator.compare(left.policyNumber, right.policyNumber);
    if (key === 'endDate') result = left.endDate.localeCompare(right.endDate);
    if (key === 'status') result = statusRank(left) - statusRank(right) || collator.compare(policyStatusLabel(left, today), policyStatusLabel(right, today));
    if (result === 0) result = collator.compare(left.customerName, right.customerName);
    return direction === 'asc' ? result : -result;
  });
  return sorted;
}

export function policiesRequiringNotification(policies: PolicyRecord[], today: string): PolicyRecord[] {
  return policies.filter((policy) => isPendingPolicy(policy, today) && !policy.notificationSentAt);
}
