import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import * as XLSX from 'xlsx';
import './styles.css';
import {
  addPolicyYear,
  daysUntil,
  filterPolicies,
  isPastPolicy,
  isPendingPolicy,
  isUpcomingPolicy,
  policyStatusLabel,
  sortPolicies,
  WARNING_DAYS,
  type PolicyPanel,
  type PolicyRecord,
  type PolicySortKey,
  type SortDirection,
} from '../electron/policy-utils';

const today = (): string => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

const formatDate = (dateValue: string): string => new Intl.DateTimeFormat('tr-TR').format(new Date(`${dateValue}T00:00:00`));
const panelNames: Record<PolicyPanel, string> = { all: 'Tüm poliçeler', upcoming: 'Yaklaşan poliçeler', past: 'Geçmiş poliçeler' };
const createEmptyForm = (): NewPolicyInput => ({ customerName: '', phone: '', company: '', type: '', policyNumber: '', startDate: today(), premiumCents: 0 });

function App(): React.JSX.Element {
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [activePanel, setActivePanel] = useState<PolicyPanel>('all');
  const [queries, setQueries] = useState<Record<PolicyPanel, string>>({ all: '', upcoming: '', past: '' });
  const [sort, setSort] = useState<{ key: PolicySortKey; direction: SortDirection }>({ key: 'customerName', direction: 'asc' });
  const [showForm, setShowForm] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [form, setForm] = useState<NewPolicyInput>(createEmptyForm());
  const actionsRef = useRef<HTMLDivElement>(null);

  const refresh = async (): Promise<void> => setPolicies(await window.sigortaApi.listPolicies());
  useEffect(() => { void refresh(); }, []);
  useEffect(() => {
    const closeOnOutsideClick = (event: MouseEvent): void => {
      if (actionsRef.current && !actionsRef.current.contains(event.target as Node)) setShowMore(false);
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    return () => document.removeEventListener('mousedown', closeOnOutsideClick);
  }, []);

  const currentToday = today();
  const pending = useMemo(() => policies.filter((policy) => isPendingPolicy(policy, currentToday)), [policies, currentToday]);
  const upcoming = useMemo(() => policies.filter((policy) => isUpcomingPolicy(policy, currentToday)), [policies, currentToday]);
  const expired = useMemo(() => policies.filter((policy) => isPastPolicy(policy, currentToday)), [policies, currentToday]);
  const visiblePolicies = useMemo(() => sortPolicies(filterPolicies(policies, activePanel, queries[activePanel], currentToday), sort.key, sort.direction, currentToday), [policies, activePanel, queries, sort, currentToday]);
  const calculatedEndDate = addPolicyYear(form.startDate);

  const updateSort = (key: PolicySortKey): void => {
    setSort((current) => current.key === key ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' } : { key, direction: 'asc' });
  };
  const submit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!form.customerName || !form.company || !form.type || !form.policyNumber || !form.startDate) return;
    await window.sigortaApi.createPolicy(form);
    setForm(createEmptyForm());
    setShowForm(false);
    await refresh();
  };
  const exportExcel = (): void => {
    const rows = policies.map((policy) => ({ Müşteri: policy.customerName, Telefon: policy.phone, Şirket: policy.company, Tür: policy.type, 'Poliçe No': policy.policyNumber, Başlangıç: policy.startDate, Bitiş: policy.endDate, 'Prim (TL)': policy.premiumCents / 100, Durum: policyStatusLabel(policy, currentToday) }));
    const sheet = XLSX.utils.json_to_sheet(rows);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, 'Poliçeler');
    XLSX.writeFile(book, 'sigorta-policeleri.xlsx');
    setShowMore(false);
  };
  const importExcel = async (event: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    if (!file) return;
    const data = await file.arrayBuffer();
    const workbook = XLSX.read(data, { type: 'array', cellDates: true });
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[workbook.SheetNames[0]]);
    const asText = (value: unknown): string => value instanceof Date ? `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}` : String(value ?? '').trim();
    const imported: ImportedPolicyInput[] = rows.flatMap((row) => {
      const customerName = asText(row['Müşteri'] ?? row['Müşteri Adı']);
      const company = asText(row['Şirket'] ?? row['Sigorta Şirketi']);
      const type = asText(row['Tür'] ?? row['Sigorta Türü']);
      const policyNumber = asText(row['Poliçe No'] ?? row['Poliçe Numarası']);
      const startDate = asText(row['Başlangıç'] ?? row['Başlangıç Tarihi']);
      const endDate = asText(row['Bitiş'] ?? row['Bitiş Tarihi']);
      if (!customerName || !company || !type || !policyNumber || !startDate || !endDate || endDate <= startDate) return [];
      const premium = Number(String(row['Prim (TL)'] ?? row['Prim'] ?? '0').replace(',', '.'));
      return [{ customerName, phone: asText(row['Telefon']), company, type, policyNumber, startDate, endDate, warningDays: WARNING_DAYS, premiumCents: Number.isFinite(premium) ? Math.round(premium * 100) : 0 }];
    });
    const count = await window.sigortaApi.importPolicies(imported);
    window.alert(`${count} poliçe içe aktarıldı.`);
    setShowMore(false);
    await refresh();
    event.target.value = '';
  };
  const renew = async (policy: PolicyRecord): Promise<void> => {
    await window.sigortaApi.renewPolicy(policy.id, { customerName: policy.customerName, phone: policy.phone, company: policy.company, type: policy.type, policyNumber: policy.policyNumber, startDate: policy.endDate, endDate: addPolicyYear(policy.endDate), warningDays: WARNING_DAYS, premiumCents: policy.premiumCents });
    await refresh();
  };

  return <main>
    <header>
      <div><span className="eyebrow">SİGORTA TAKİP</span><h1>Poliçe takibi</h1><p className="muted">Bugünün tarihi: {new Intl.DateTimeFormat('tr-TR', { dateStyle: 'long' }).format(new Date())}</p></div>
      <div className="header-actions">
        <div className="more-actions" ref={actionsRef}>
          <button className="secondary" aria-expanded={showMore} onClick={() => setShowMore((current) => !current)}>Diğer işlemler <span aria-hidden="true">⌄</span></button>
          {showMore && <div className="actions-menu">
            <input id="excel-input" type="file" accept=".xlsx,.csv" hidden onChange={importExcel} />
            <label htmlFor="excel-input" onClick={() => setShowMore(false)}>Excel içe aktar</label>
            <button onClick={exportExcel}>Excel dışa aktar</button>
            <button onClick={async () => { const path = await window.sigortaApi.backupDatabase(); setShowMore(false); if (path) window.alert(`Yedek oluşturuldu: ${path}`); }}>Yedek al</button>
          </div>}
        </div>
        <button className="primary" onClick={() => setShowForm(true)}>+ Yeni poliçe</button>
      </div>
    </header>

    <section className="stats">
      <article><span>Teyit bekleyen</span><strong className="red">{pending.length}</strong></article>
      <article><span>Yaklaşan 7 gün</span><strong>{upcoming.length}</strong></article>
      <article><span>Süresi geçen</span><strong className="dark">{expired.length}</strong></article>
    </section>

    <section className="panel policy-panel">
      <nav className="tabs" aria-label="Poliçe listeleri">
        {(Object.keys(panelNames) as PolicyPanel[]).map((panel) => <button key={panel} className={activePanel === panel ? 'tab active' : 'tab'} onClick={() => setActivePanel(panel)}>{panelNames[panel]} <span>{panel === 'all' ? policies.length : panel === 'upcoming' ? upcoming.length : expired.length}</span></button>)}
      </nav>
      <div className="panel-title"><div><h2>{panelNames[activePanel]}</h2><p className="muted">{activePanel === 'upcoming' ? 'Bitişine 7 gün veya daha az kalan aktif poliçeler.' : activePanel === 'past' ? 'Bitiş tarihi geçmiş aktif poliçeler.' : 'Kayıtlı tüm poliçeler.'}</p></div><span className="pill">{visiblePolicies.length} kayıt</span></div>
      <div className="search-row"><label className="search-label" htmlFor={`${activePanel}-search`}>Poliçe ara</label><input id={`${activePanel}-search`} className="search-input" value={queries[activePanel]} onChange={(event) => setQueries((current) => ({ ...current, [activePanel]: event.target.value }))} placeholder="Müşteri, telefon, şirket, tür, poliçe no, tarih veya durum" /></div>
      <div className="table-wrap"><table><thead><tr><th><button className="sort-button" onClick={() => updateSort('customerName')}>Müşteri {sort.key === 'customerName' && (sort.direction === 'asc' ? '↑' : '↓')}</button></th><th><button className="sort-button" onClick={() => updateSort('type')}>Sigorta {sort.key === 'type' && (sort.direction === 'asc' ? '↑' : '↓')}</button></th><th><button className="sort-button" onClick={() => updateSort('policyNumber')}>Poliçe no {sort.key === 'policyNumber' && (sort.direction === 'asc' ? '↑' : '↓')}</button></th><th><button className="sort-button" onClick={() => updateSort('endDate')}>Bitiş {sort.key === 'endDate' && (sort.direction === 'asc' ? '↑' : '↓')}</button></th><th><button className="sort-button" onClick={() => updateSort('status')}>Durum {sort.key === 'status' && (sort.direction === 'asc' ? '↑' : '↓')}</button></th><th></th></tr></thead><tbody>
        {visiblePolicies.length === 0 ? <tr><td colSpan={6} className="empty">{queries[activePanel] ? 'Aramanızla eşleşen poliçe bulunamadı.' : 'Bu listede henüz poliçe yok.'}</td></tr> : visiblePolicies.map((policy) => {
          const days = daysUntil(policy.endDate, currentToday);
          const alert = isPendingPolicy(policy, currentToday);
          const label = policyStatusLabel(policy, currentToday);
          return <tr key={policy.id}><td><strong>{policy.customerName}</strong><small>{policy.phone || 'Telefon yok'}</small></td><td>{policy.type}<small>{policy.company}</small></td><td>{policy.policyNumber}</td><td><strong>{formatDate(policy.endDate)}</strong><small>{days < 0 ? `${Math.abs(days)} gün geçti` : days === 0 ? 'Bugün bitiyor' : `${days} gün kaldı`}</small></td><td><span className={`status ${alert ? 'warning' : label === 'İlgileniliyor' ? 'following' : label === 'Süresi geçti' ? 'expired' : label === 'İptal' || label === 'Yenilendi' ? 'passive' : 'active'}`}>{alert ? 'Teyit bekliyor' : label}</span></td><td className="row-actions">{alert && <button className="link" onClick={async () => { await window.sigortaApi.markInterested(policy.id); await refresh(); }}>İlgileniyorum</button>}{policy.status === 'ACTIVE' && days >= 0 && <button className="link" onClick={() => renew(policy)}>Yenile</button>}{policy.status === 'ACTIVE' && !alert && days >= 0 && <button className="link danger-link" onClick={async () => { await window.sigortaApi.cancelPolicy(policy.id); await refresh(); }}>İptal</button>}</td></tr>;
        })}</tbody></table></div>
    </section>

    {showForm && <div className="modal-backdrop"><form className="modal" onSubmit={submit}><div className="panel-title"><div><h2>Yeni poliçe</h2><p className="muted">Poliçe süresi otomatik olarak bir yıl kabul edilir.</p></div><button type="button" className="close" onClick={() => setShowForm(false)}>×</button></div><div className="form-grid"><label>Müşteri adı<input value={form.customerName} onChange={(event) => setForm({ ...form, customerName: event.target.value })} required /></label><label>Telefon<input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></label><label>Sigorta şirketi<input value={form.company} onChange={(event) => setForm({ ...form, company: event.target.value })} required /></label><label>Sigorta türü<input value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })} placeholder="Kasko, Trafik..." required /></label><label>Poliçe no<input value={form.policyNumber} onChange={(event) => setForm({ ...form, policyNumber: event.target.value })} required /></label><label>Prim (TL)<input type="number" min="0" step="0.01" value={form.premiumCents / 100} onChange={(event) => setForm({ ...form, premiumCents: Math.round(Number(event.target.value) * 100) })} /></label><label>Başlangıç tarihi<input type="date" value={form.startDate} onChange={(event) => setForm({ ...form, startDate: event.target.value })} required /></label><label>Bitiş tarihi (otomatik)<input type="date" value={calculatedEndDate} readOnly aria-readonly="true" /></label></div><div className="modal-actions"><button type="button" className="secondary" onClick={() => setShowForm(false)}>Vazgeç</button><button className="primary">Kaydet</button></div></form></div>}
  </main>;
}

createRoot(document.getElementById('root')!).render(<App />);
