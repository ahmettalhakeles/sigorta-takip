import { app, BrowserWindow, dialog, ipcMain, Notification } from 'electron';
import path from 'node:path';
import Database from 'better-sqlite3';
import type BetterSqlite3 from 'better-sqlite3';
import { addPolicyYear, policiesRequiringNotification, WARNING_DAYS, type PolicyRecord } from './policy-utils.js';

type Policy = PolicyRecord;
type NewPolicyInput = Pick<Policy, 'customerName' | 'phone' | 'company' | 'type' | 'policyNumber' | 'startDate' | 'premiumCents'>;
type ImportedPolicyInput = Omit<Policy, 'id' | 'status' | 'acknowledgedAt' | 'notificationSentAt'>;

let db: BetterSqlite3.Database;
function initDatabase(): void {
  db = new Database(path.join(app.getPath('userData'), 'sigorta.db'));
  db.pragma('journal_mode = WAL');
  db.exec(`CREATE TABLE IF NOT EXISTS policies (id INTEGER PRIMARY KEY AUTOINCREMENT, customerName TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', company TEXT NOT NULL, type TEXT NOT NULL, policyNumber TEXT NOT NULL, startDate TEXT NOT NULL, endDate TEXT NOT NULL, warningDays INTEGER NOT NULL DEFAULT 7, premiumCents INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'ACTIVE', acknowledgedAt TEXT, notificationSentAt TEXT, createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
  const columns = db.prepare('PRAGMA table_info(policies)').all() as Array<{ name: string }>;
  if (!columns.some((column) => column.name === 'notificationSentAt')) db.exec('ALTER TABLE policies ADD COLUMN notificationSentAt TEXT');
  db.prepare('UPDATE policies SET warningDays=? WHERE warningDays<>?').run(WARNING_DAYS, WARNING_DAYS);
}
function listPolicies(): Policy[] { return db.prepare('SELECT * FROM policies ORDER BY endDate ASC').all() as Policy[]; }
function createPolicy(input: NewPolicyInput): Policy { const row: ImportedPolicyInput = { ...input, endDate: addPolicyYear(input.startDate), warningDays: WARNING_DAYS, }; const result = db.prepare('INSERT INTO policies (customerName,phone,company,type,policyNumber,startDate,endDate,warningDays,premiumCents) VALUES (@customerName,@phone,@company,@type,@policyNumber,@startDate,@endDate,@warningDays,@premiumCents)').run(row); return db.prepare('SELECT * FROM policies WHERE id=?').get(result.lastInsertRowid) as Policy; }
function markInterested(id: number): void { db.prepare("UPDATE policies SET acknowledgedAt=datetime('now') WHERE id=?").run(id); }
function cancelPolicy(id: number): void { db.prepare("UPDATE policies SET status='CANCELLED' WHERE id=?").run(id); }
function renewPolicy(id: number, input: ImportedPolicyInput): Policy {
  const transaction = db.transaction(() => {
    db.prepare("UPDATE policies SET status='RENEWED' WHERE id=?").run(id);
    const result = db.prepare('INSERT INTO policies (customerName,phone,company,type,policyNumber,startDate,endDate,warningDays,premiumCents) VALUES (@customerName,@phone,@company,@type,@policyNumber,@startDate,@endDate,@warningDays,@premiumCents)').run({ ...input, warningDays: WARNING_DAYS });
    return db.prepare('SELECT * FROM policies WHERE id=?').get(result.lastInsertRowid) as Policy;
  });
  return transaction();
}
function importPolicies(inputs: ImportedPolicyInput[]): number {
  const insert = db.prepare('INSERT INTO policies (customerName,phone,company,type,policyNumber,startDate,endDate,warningDays,premiumCents) VALUES (@customerName,@phone,@company,@type,@policyNumber,@startDate,@endDate,@warningDays,@premiumCents)');
  const transaction = db.transaction((rows: ImportedPolicyInput[]) => { let count = 0; for (const row of rows) { const duplicate = db.prepare('SELECT 1 FROM policies WHERE customerName=? AND company=? AND policyNumber=? AND startDate=?').get(row.customerName, row.company, row.policyNumber, row.startDate); if (!duplicate) { insert.run({ ...row, warningDays: WARNING_DAYS }); count += 1; } } return count; });
  return transaction(inputs);
}
function notifyDuePolicies(): void {
  if (!Notification.isSupported()) return;
  const policies = listPolicies();
  const today = new Date();
  const todayValue = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const due = policiesRequiringNotification(policies, todayValue);
  if (!due.length) return;
  const names = due.slice(0, 3).map((policy) => policy.customerName).join(', ');
  const suffix = due.length > 3 ? ` ve ${due.length - 3} kişi daha` : '';
  new Notification({ title: 'Poliçe yenileme uyarısı', body: `${names}${suffix} adlı müşterilerin poliçeleri 7 gün içinde bitiyor.` }).show();
  const markSent = db.prepare("UPDATE policies SET notificationSentAt=datetime('now') WHERE id=?");
  const transaction = db.transaction((rows: Policy[]) => { rows.forEach((policy) => markSent.run(policy.id)); });
  transaction(due);
}
async function backupDatabase(): Promise<string | null> { const result = await dialog.showSaveDialog({ title: 'Veritabanını yedekle', defaultPath: `sigorta-${new Date().toISOString().slice(0, 10)}.db`, filters: [{ name: 'SQLite veritabanı', extensions: ['db'] }] }); if (result.canceled || !result.filePath) return null; await db.backup(result.filePath); return result.filePath; }

function createWindow(): void {
  const win = new BrowserWindow({ width: 1280, height: 820, minWidth: 980, minHeight: 640, webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) win.loadURL(devUrl); else win.loadFile(path.join(__dirname, '../renderer/main_window/index.html'));
}
app.whenReady().then(() => { initDatabase(); ipcMain.handle('policies:list', () => listPolicies()); ipcMain.handle('policies:create', (_event, input: NewPolicyInput) => createPolicy(input)); ipcMain.handle('policies:interested', (_event, id: number) => markInterested(id)); ipcMain.handle('policies:cancel', (_event, id: number) => cancelPolicy(id)); ipcMain.handle('policies:renew', (_event, id: number, input: ImportedPolicyInput) => renewPolicy(id, input)); ipcMain.handle('policies:import', (_event, inputs: ImportedPolicyInput[]) => importPolicies(inputs)); ipcMain.handle('database:backup', () => backupDatabase()); createWindow(); notifyDuePolicies(); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
