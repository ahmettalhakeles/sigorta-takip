import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import path from 'node:path';
import { createRequire } from 'node:module';
import type BetterSqlite3 from 'better-sqlite3';

const Database = (app.isPackaged
  ? createRequire(path.join(process.resourcesPath, 'better-sqlite3/package.json'))('better-sqlite3')
  : require('better-sqlite3')) as typeof BetterSqlite3;

type Policy = { id: number; customerName: string; phone: string; company: string; type: string; policyNumber: string; startDate: string; endDate: string; warningDays: number; premiumCents: number; status: string; acknowledgedAt: string | null };

let db: BetterSqlite3.Database;
function initDatabase(): void {
  db = new Database(path.join(app.getPath('userData'), 'sigorta.db'));
  db.pragma('journal_mode = WAL');
  db.exec(`CREATE TABLE IF NOT EXISTS policies (id INTEGER PRIMARY KEY AUTOINCREMENT, customerName TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', company TEXT NOT NULL, type TEXT NOT NULL, policyNumber TEXT NOT NULL, startDate TEXT NOT NULL, endDate TEXT NOT NULL, warningDays INTEGER NOT NULL DEFAULT 15, premiumCents INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'ACTIVE', acknowledgedAt TEXT, createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
}
function listPolicies(): Policy[] { return db.prepare('SELECT * FROM policies ORDER BY endDate ASC').all() as Policy[]; }
function createPolicy(input: Omit<Policy, 'id'|'status'|'acknowledgedAt'>): Policy { const result = db.prepare('INSERT INTO policies (customerName,phone,company,type,policyNumber,startDate,endDate,warningDays,premiumCents) VALUES (@customerName,@phone,@company,@type,@policyNumber,@startDate,@endDate,@warningDays,@premiumCents)').run(input); return db.prepare('SELECT * FROM policies WHERE id=?').get(result.lastInsertRowid) as Policy; }
function markInterested(id: number): void { db.prepare("UPDATE policies SET acknowledgedAt=datetime('now') WHERE id=?").run(id); }
function cancelPolicy(id: number): void { db.prepare("UPDATE policies SET status='CANCELLED' WHERE id=?").run(id); }
function renewPolicy(id: number, input: Omit<Policy, 'id'|'status'|'acknowledgedAt'>): Policy {
  const transaction = db.transaction(() => {
    db.prepare("UPDATE policies SET status='RENEWED' WHERE id=?").run(id);
    const result = db.prepare('INSERT INTO policies (customerName,phone,company,type,policyNumber,startDate,endDate,warningDays,premiumCents) VALUES (@customerName,@phone,@company,@type,@policyNumber,@startDate,@endDate,@warningDays,@premiumCents)').run(input);
    return db.prepare('SELECT * FROM policies WHERE id=?').get(result.lastInsertRowid) as Policy;
  });
  return transaction();
}
function importPolicies(inputs: Array<Omit<Policy, 'id'|'status'|'acknowledgedAt'>>): number {
  const insert = db.prepare('INSERT INTO policies (customerName,phone,company,type,policyNumber,startDate,endDate,warningDays,premiumCents) VALUES (@customerName,@phone,@company,@type,@policyNumber,@startDate,@endDate,@warningDays,@premiumCents)');
  const transaction = db.transaction((rows: Array<Omit<Policy, 'id'|'status'|'acknowledgedAt'>>) => { let count = 0; for (const row of rows) { const duplicate = db.prepare('SELECT 1 FROM policies WHERE customerName=? AND company=? AND policyNumber=? AND startDate=?').get(row.customerName, row.company, row.policyNumber, row.startDate); if (!duplicate) { insert.run(row); count += 1; } } return count; });
  return transaction(inputs);
}
async function backupDatabase(): Promise<string | null> { const result = await dialog.showSaveDialog({ title: 'Veritabanını yedekle', defaultPath: `sigorta-${new Date().toISOString().slice(0, 10)}.db`, filters: [{ name: 'SQLite veritabanı', extensions: ['db'] }] }); if (result.canceled || !result.filePath) return null; await db.backup(result.filePath); return result.filePath; }

function createWindow(): void {
  const win = new BrowserWindow({ width: 1280, height: 820, minWidth: 980, minHeight: 640, webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) win.loadURL(devUrl); else win.loadFile(path.join(__dirname, '../renderer/main_window/index.html'));
}
app.whenReady().then(() => { initDatabase(); ipcMain.handle('policies:list', () => listPolicies()); ipcMain.handle('policies:create', (_event, input: Omit<Policy, 'id'|'status'|'acknowledgedAt'>) => createPolicy(input)); ipcMain.handle('policies:interested', (_event, id: number) => markInterested(id)); ipcMain.handle('policies:cancel', (_event, id: number) => cancelPolicy(id)); ipcMain.handle('policies:renew', (_event, id: number, input: Omit<Policy, 'id'|'status'|'acknowledgedAt'>) => renewPolicy(id, input)); ipcMain.handle('policies:import', (_event, inputs: Array<Omit<Policy, 'id'|'status'|'acknowledgedAt'>>) => importPolicies(inputs)); ipcMain.handle('database:backup', () => backupDatabase()); createWindow(); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
