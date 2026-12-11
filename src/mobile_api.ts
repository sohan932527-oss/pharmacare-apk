import { Capacitor } from '@capacitor/core';
import { Device } from '@capacitor/device';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { Camera } from '@capacitor/camera';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import { b64ToUtf8, hmacSha256Base64, sha256Hex, utf8ToB64 } from './crypto_utils';
import { idbGet, idbSet, prefGet, prefSet } from './idb_store';

declare global {
  interface Window {
    api: Record<string, (...args: any[]) => any>;
    BD_MEDICINES?: Array<{
      name: string;
      brand?: string;
      generic?: string;
      buyPrice?: number;
      sellPrice?: number;
      pcsPerBox?: number;
    }>;
    IS_MOBILE_APK?: boolean;
    IS_WEB_REMOTE?: boolean;
    __PC_NATIVE__?: {
      isNative: boolean;
      ensureCameraPermission: () => Promise<boolean>;
    };
  }
}

const KEYGEN_SECRET = 'SOHAN-IT::PHARMACARE-PRO::2026::KEY-SIGN';

const DB_COLLECTIONS = [
  'medicines', 'sales', 'customers', 'suppliers', 'purchases', 'purchaseOrders',
  'expenses', 'incomes', 'dueHistory', 'supplierPayments',
  'salesReturns', 'purchaseReturns', 'transfers', 'ownerLedger', 'prescriptions',
  'employees', 'salaryRecords', 'activityLogs',
] as const;

const ALL_PERMS = [
  'dashboard', 'profit_view', 'cash_view', 'sales', 'sr', 'purchase', 'po', 'pr',
  'receipt', 'payment', 'stock', 'barcode_scan', 'prescription', 'employees',
  'clients', 'suppliers', 'rep_sales', 'rep_purchase', 'reports', 'cl', 'sl',
  'el', 'al', 'pl', 'dc', 'user_manage', 'userwork', 'remote_access',
  'shop_settings', 'backup', 'voucher_lock', 'print_share',
];

const DEFAULT_SALESMAN_PERMS = [
  'dashboard', 'sales', 'sr', 'purchase', 'po', 'pr', 'receipt',
  'stock', 'prescription', 'employees', 'clients', 'suppliers',
  'rep_sales', 'rep_purchase', 'reports', 'cl', 'sl', 'el',
];

const LICENSE_IPC_FEATURE_MAP: Record<string, string> = {
  'save-sale': 'sales',
  'del-sale': 'sales',
  'save-purchase': 'purchase',
  'del-purchase': 'purchase',
  'save-po': 'po',
  'set-po-status': 'po',
  'del-po': 'po',
  'save-sup-pay': 'payment',
  'del-sup-pay': 'payment',
  'save-receipt': 'receipt',
  'del-receipt': 'receipt',
  'save-owner-tx': 'pl',
  'del-owner-tx': 'pl',
  'save-prescription': 'prescription',
  'del-prescription': 'prescription',
  'save-employee': 'employees',
  'del-employee': 'employees',
  'save-salary': 'employees',
  'del-salary': 'employees',
  'save-med': 'stock',
  'save-opening-stock': 'stock',
  'del-med': 'stock',
  'import-bd-medicines': 'stock',
  'save-cust': 'clients',
  'del-cust': 'clients',
  'save-sup': 'suppliers',
  'del-sup': 'suppliers',
  'save-shop-info': 'shop_settings',
  'backup-db': 'backup',
  'restore-db': 'backup',
  'reset-db': 'backup',
  'get-users': 'user_manage',
  'add-user': 'user_manage',
  'update-user-perms': 'user_manage',
  'delete-user': 'user_manage',
  'toggle-lock': 'voucher_lock',
  'get-remote-info': 'remote_access',
  'toggle-remote-server': 'remote_access',
  'set-remote-auto': 'remote_access',
  'toggle-mobile-tunnel': 'remote_access',
  'set-mobile-auto': 'remote_access',
  'print-preview': 'print_share',
  'native-print': 'print_share',
  'preview-save-pdf': 'print_share',
  'export-pdf': 'print_share',
};

const SHOP_BACKUP_KEYS = [
  'sales', 'purchases', 'medicines', 'customers', 'suppliers',
  'dueHistory', 'supplierPayments', 'expenses', 'incomes',
  'employees', 'salaryRecords', 'prescriptions', 'purchaseOrders',
  'salesReturns', 'purchaseReturns', 'transfers', 'ownerLedger',
];

const _PC_TRACKED_CHANNELS = new Set([
  'save-sale', 'del-sale', 'save-purchase', 'del-purchase', 'save-po', 'set-po-status', 'del-po',
  'save-receipt', 'del-receipt', 'save-sup-pay', 'del-sup-pay', 'save-return', 'del-return',
  'save-tx', 'del-tx', 'save-owner-tx', 'del-owner-tx', 'save-prescription', 'del-prescription',
  'save-employee', 'del-employee', 'save-salary', 'del-salary',
  'save-med', 'save-opening-stock', 'del-med', 'save-cust', 'del-cust', 'save-sup', 'del-sup',
]);

let _lastId = Date.now();
const nextId = () => (_lastId = Math.max(Date.now(), _lastId + 1));

const hashPass = (p: string | number) => sha256Hex('pharmacare:' + String(p));
const combineDate = (d?: string) =>
  !d ? new Date().toISOString() : d.includes('T') ? d : `${d}T${new Date().toISOString().split('T')[1]}`;

let _MACHINE_ID = '';
let _LICENSE_KEY = '';
let _MEM_DB: any = null;
let _CURRENT_ACTOR: any = { id: 1, name: 'Owner', username: 'admin', role: 'Admin', via: 'Mobile' };
let _READY_PROMISE: Promise<void> | null = null;
let _WRITE_QUEUE: Promise<void> = Promise.resolve();
let _LAST_BAK_AT = 0;
let _PC_DEFER_FLUSH = false;
let _PC_FLUSH_PENDING = false;
let _PC_SUPPRESS_AUTO_BACKUP = false;
let _AUTO_BACKUP_CFG: any = {
  enabled: false,
  folderPath: 'Documents/PharmaCare_Backups',
  intervalMin: 0,
  lastBackupAt: '',
  lastFilePath: '',
  lastError: '',
};

function getBdMedicinesList() {
  return Array.isArray(window.BD_MEDICINES) ? window.BD_MEDICINES : [];
}

function queuePersist(fn: () => Promise<void>): Promise<void> {
  _WRITE_QUEUE = _WRITE_QUEUE.then(fn).catch((err) => {
    console.error('Offline storage persist error:', err);
  });
  return _WRITE_QUEUE;
}

function nextCode(prefix: string, list: any[], field = 'code', start = 1001) {
  let max = start - 1;
  (list || []).forEach((x) => {
    const v = String(x[field] || '');
    if (v.startsWith(prefix + '-')) {
      const n = parseInt(v.slice(prefix.length + 1), 10);
      if (!isNaN(n) && n > max) max = n;
    }
  });
  return `${prefix}-${max + 1}`;
}

function resolveRequiredFeature(ch: string, arg: any): string | null {
  if (ch === 'save-return' || ch === 'del-return') {
    return arg && arg.type === 'sales' ? 'sr' : 'pr';
  }
  if (ch === 'save-tx' || ch === 'del-tx') {
    return arg && arg.col === 'transfers' ? 'al' : 'payment';
  }
  return LICENSE_IPC_FEATURE_MAP[ch] || null;
}

function hasLicenseFeature(lic: any, key: string) {
  if (!lic || !lic.valid) return false;
  if (!Array.isArray(lic.features)) return true;
  return lic.features.includes(key);
}

function capPermsByLicense(perms: any[], lic: any) {
  const list = Array.isArray(perms) ? perms : [];
  if (!lic || !Array.isArray(lic.features)) return list;
  const allowed = new Set(lic.features);
  return list.filter((p) => allowed.has(p));
}

function resolvePerms(u: any, licOverride?: any) {
  if (!u) return [];
  const lic = licOverride || getLicenseState();
  const base =
    u.id === 1
      ? [...ALL_PERMS]
      : Array.isArray(u.permissions)
        ? u.permissions
        : u.role === 'Admin'
          ? [...ALL_PERMS]
          : [...DEFAULT_SALESMAN_PERMS];
  return capPermsByLicense(base, lic);
}

function readLicensedShopName(): string {
  try {
    if (!_LICENSE_KEY) return '';
    const parts = _LICENSE_KEY.trim().split('.');
    if (!parts[0]) return '';
    const data = JSON.parse(b64ToUtf8(parts[0]));
    return String(data?.shop || data?.shopName || data?.pharmacyName || data?.name || '').trim();
  } catch {
    return '';
  }
}

function verifyLicenseKey(key: string) {
  try {
    const parts = String(key || '').trim().split('.');
    if (parts.length !== 2) return { valid: false, msg: 'ভুল লাইসেন্স ফরম্যাট!' };
    const payload = b64ToUtf8(parts[0]);
    const sig = parts[1];
    if (sig.startsWith('SK2-')) {
      const expected = 'SK2-' + hmacSha256Base64(KEYGEN_SECRET, payload);
      if (sig !== expected) return { valid: false, msg: 'অবৈধ লাইসেন্স Key!' };
    } else {
      return { valid: false, msg: 'মোবাইল অফলাইন সংস্করণের জন্য Keygen থেকে নতুন (SK2) License Key তৈরি করুন!' };
    }
    const data = JSON.parse(payload);
    if (String(data.mid || '').trim().toUpperCase() !== _MACHINE_ID) {
      return { valid: false, info: data, msg: 'এই ডিভাইসের জন্য নয়!' };
    }
    if (data.exp !== 'LIFETIME' && new Date().toISOString().split('T')[0] > data.exp) {
      return {
        valid: false,
        expired: true,
        info: data,
        msg: `মেয়াদ শেষ হয়েছে (${data.exp})! রিনিউ করতে নতুন Key দিন।`,
      };
    }
    const rawMax = data.maxUsers;
    const isUnlimited = String(rawMax || '').toUpperCase() === 'UNLIMITED';
    const parsedMax = parseInt(String(rawMax || ''), 10);
    if (!isUnlimited && (!Number.isFinite(parsedMax) || parsedMax < 1)) {
      return {
        valid: false,
        info: data,
        msg: 'এই License Key-তে User Access Permission (কতজন ইউজার চলবে) দেওয়া নেই! অনুমোদিত User Limit সহ Key দিন।',
      };
    }
    const maxUsers: 'UNLIMITED' | number = isUnlimited ? 'UNLIMITED' : parsedMax;
    const features: string[] = Array.isArray(data.features)
      ? Array.from(new Set<string>(data.features.map(String).filter((k: string) => ALL_PERMS.includes(k))))
      : [...ALL_PERMS];
    const featVer = Number(data.featVer) || 0;
    if (Array.isArray(data.features) && featVer < 3) {
      if (
        featVer < 2 &&
        !features.includes('reports') &&
        features.some((k) => ['sales', 'purchase', 'cl', 'sl', 'el', 'al', 'pl', 'dc'].includes(k))
      ) {
        features.push('reports');
      }
      if (!features.includes('rep_sales') && (features.includes('reports') || features.includes('sales'))) {
        features.push('rep_sales');
      }
      if (!features.includes('rep_purchase') && (features.includes('reports') || features.includes('purchase'))) {
        features.push('rep_purchase');
      }
    }
    return {
      valid: true,
      revoked: false,
      msg: '',
      info: { ...data, maxUsers, features, featVer },
      maxUsers,
      features,
      featVer,
    };
  } catch {
    return { valid: false, msg: 'লাইসেন্স ত্রুটি!' };
  }
}

function getLicenseState() {
  if (!_LICENSE_KEY) {
    return {
      valid: false,
      expired: false,
      maxUsers: 0,
      msg: 'সফটওয়্যার অ্যাক্টিভ করতে User Access Permission সহ License Key দিন।',
      info: null,
      features: [] as string[],
      featVer: 0,
    };
  }
  return verifyLicenseKey(_LICENSE_KEY);
}

function checkLicenseAccess(ch: string, arg: any) {
  const lic = getLicenseState();
  if (!lic.valid) {
    return { allowed: false, msg: lic.msg || 'License inactive!' };
  }
  const reqFeat = resolveRequiredFeature(ch, arg);
  if (reqFeat && !hasLicenseFeature(lic, reqFeat)) {
    return { allowed: false, msg: `আপনার License Key-তে এই ফাংশনটি (${reqFeat}) চালু নেই!` };
  }
  return { allowed: true };
}

function seedCatalog(db: any) {
  const catalog = getBdMedicinesList();
  if (!catalog.length) return { added: 0 };
  if (!Array.isArray(db.medicines)) db.medicines = [];

  const existingKeys = new Set(
    db.medicines.map(
      (m: any) => `${String(m.name || '').trim().toLowerCase()}||${String(m.brand || '').trim().toLowerCase()}`,
    ),
  );

  let maxMedNum = 1000;
  let maxId = Date.now();
  db.medicines.forEach((m: any) => {
    const code = String(m.code || '');
    if (code.startsWith('MED-')) {
      const n = parseInt(code.slice(4), 10);
      if (!isNaN(n) && n > maxMedNum) maxMedNum = n;
    }
    if (typeof m.id === 'number' && m.id >= maxId) maxId = m.id + 1;
  });

  let added = 0;
  for (const item of catalog) {
    const k = `${String(item.name || '').trim().toLowerCase()}||${String(item.brand || '').trim().toLowerCase()}`;
    if (existingKeys.has(k)) continue;
    existingKeys.add(k);
    maxMedNum += 1;
    maxId += 1;
    const code = `MED-${maxMedNum}`;
    db.medicines.push({
      id: maxId,
      code,
      barcode: '890' + maxMedNum,
      name: item.name,
      brand: item.brand || '',
      generic: item.generic || '',
      batch: `BAT-${maxMedNum}`,
      expiry: '2028-12-31',
      buyPrice: Number(item.buyPrice) || 0,
      sellPrice: Number(item.sellPrice) || 0,
      pcsPerBox: Number(item.pcsPerBox) || 10,
      stockPcs: 0,
      isCatalog: true,
    });
    added += 1;
  }
  return { added };
}

function recalc(db: any) {
  let maxCodeNum = 1000;
  let maxBatchNum = 1000;
  for (const m of db.medicines) {
    const c = String(m.code || '');
    if (c.startsWith('MED-')) {
      const n = parseInt(c.slice(4), 10);
      if (!isNaN(n) && n > maxCodeNum) maxCodeNum = n;
    }
    const b = String(m.batch || '');
    if (b.startsWith('BAT-')) {
      const n = parseInt(b.slice(4), 10);
      if (!isNaN(n) && n > maxBatchNum) maxBatchNum = n;
    }
  }
  for (const m of db.medicines) {
    if (!m.code) {
      maxCodeNum += 1;
      m.code = `MED-${maxCodeNum}`;
    }
    if (!m.batch) {
      maxBatchNum += 1;
      m.batch = `BAT-${maxBatchNum}`;
    }
    if (!m.barcode) m.barcode = '890' + m.code.replace('MED-', '');
    if (typeof m.brand !== 'string') m.brand = '';
    if (typeof m.generic !== 'string') m.generic = '';
  }
  for (const p of db.purchases) {
    if (!Array.isArray(p.items) && p.medId) {
      p.items = [{ id: p.medId, name: p.medName || 'Item', qty: p.qty || 1, price: (p.totalCost || 0) / (p.qty || 1) }];
      p.total = p.totalCost ?? p.total ?? 0;
      p.discount = p.discount || 0;
    }
  }

  const sDueById = new Map<any, number>();
  const sDueByName = new Map<string, number>();
  for (const s of db.sales) {
    const d = Number(s.due) || 0;
    if (!d) continue;
    if (s.customerId) sDueById.set(s.customerId, (sDueById.get(s.customerId) || 0) + d);
    else if (s.customerName) sDueByName.set(s.customerName, (sDueByName.get(s.customerName) || 0) + d);
  }
  const cPaidById = new Map<any, number>();
  for (const h of db.dueHistory) {
    if (h.customerId) cPaidById.set(h.customerId, (cPaidById.get(h.customerId) || 0) + (Number(h.amount) || 0));
  }
  const cRetById = new Map<any, number>();
  for (const r of db.salesReturns) {
    if (r.customerId && r.refundMode === 'AdjustDue') {
      cRetById.set(r.customerId, (cRetById.get(r.customerId) || 0) + (Number(r.amount) || 0));
    }
  }
  let maxCustNum = 1000;
  for (const c of db.customers) {
    const code = String(c.code || '');
    if (code.startsWith('C-')) {
      const n = parseInt(code.slice(2), 10);
      if (!isNaN(n) && n > maxCustNum) maxCustNum = n;
    }
  }
  for (const c of db.customers) {
    if (!c.code) {
      maxCustNum += 1;
      c.code = `C-${maxCustNum}`;
    }
    const sDue = (sDueById.get(c.id) || 0) + (sDueByName.get(c.name) || 0);
    const paid = cPaidById.get(c.id) || 0;
    const ret = cRetById.get(c.id) || 0;
    if (typeof c.openingDue !== 'number') c.openingDue = Math.max(0, (c.due || 0) - sDue + paid + ret);
    c.due = Math.max(0, c.openingDue + sDue - paid - ret);
  }

  const pDueById = new Map<any, number>();
  for (const p of db.purchases) {
    if (p.supplierId) pDueById.set(p.supplierId, (pDueById.get(p.supplierId) || 0) + (Number(p.due) || 0));
  }
  const sPaidById = new Map<any, number>();
  for (const p of db.supplierPayments) {
    if (p.supplierId) sPaidById.set(p.supplierId, (sPaidById.get(p.supplierId) || 0) + (Number(p.amount) || 0));
  }
  const sRetById = new Map<any, number>();
  for (const r of db.purchaseReturns) {
    if (r.supplierId && r.refundMode === 'AdjustDue') {
      sRetById.set(r.supplierId, (sRetById.get(r.supplierId) || 0) + (Number(r.amount) || 0));
    }
  }
  let maxSupNum = 1000;
  for (const s of db.suppliers) {
    const code = String(s.code || '');
    if (code.startsWith('S-')) {
      const n = parseInt(code.slice(2), 10);
      if (!isNaN(n) && n > maxSupNum) maxSupNum = n;
    }
  }
  for (const s of db.suppliers) {
    if (!s.code) {
      maxSupNum += 1;
      s.code = `S-${maxSupNum}`;
    }
    const pDue = pDueById.get(s.id) || 0;
    const paid = sPaidById.get(s.id) || 0;
    const ret = sRetById.get(s.id) || 0;
    if (typeof s.openingDue !== 'number') s.openingDue = Math.max(0, (s.due || 0) - pDue + paid + ret);
    s.due = Math.max(0, s.openingDue + pDue - paid - ret);
  }
}

function normalizeDB(raw: any) {
  const db = raw && typeof raw === 'object' ? raw : {};
  DB_COLLECTIONS.forEach((k) => {
    if (!Array.isArray(db[k])) db[k] = [];
  });
  if (!Array.isArray(db.users) || !db.users.length) {
    db.users = [
      { id: 1, username: 'admin', name: 'Owner', role: 'Admin', passHash: hashPass('1234'), permissions: [...ALL_PERMS] },
    ];
  }
  if (!db.shopInfo || typeof db.shopInfo !== 'object') {
    db.shopInfo = {
      name: '', address: '', phone: '', logo: '', banner: '',
      loginLogo: '', loginBanner: '', loginTagline: '',
      sidebarColor: '#0f172a', printFormat: 'A4',
    };
  } else {
    db.shopInfo = {
      name: String(db.shopInfo.name || ''),
      address: String(db.shopInfo.address || ''),
      phone: String(db.shopInfo.phone || ''),
      logo: String(db.shopInfo.logo || ''),
      banner: String(db.shopInfo.banner || ''),
      loginLogo: String(db.shopInfo.loginLogo || ''),
      loginBanner: String(db.shopInfo.loginBanner || ''),
      loginTagline: String(db.shopInfo.loginTagline || ''),
      sidebarColor: String(db.shopInfo.sidebarColor || '#0f172a'),
      printFormat: String(db.shopInfo.printFormat || 'A4'),
    };
  }
  if (!db.doctorInfo || typeof db.doctorInfo !== 'object') {
    db.doctorInfo = { name: 'Dr. S. Rahman', degree: 'MBBS, BCS (Health)' };
  } else {
    db.doctorInfo = {
      name: String(db.doctorInfo.name || 'Dr. S. Rahman'),
      degree: String(db.doctorInfo.degree || 'MBBS, BCS (Health)'),
    };
  }
  return db;
}

function applyLicensedName(db: any) {
  const licensedShop = readLicensedShopName();
  if (licensedShop && (!db.shopInfo.name || /^pharmacare\s*pro/i.test(db.shopInfo.name))) {
    db.shopInfo.name = licensedShop;
  }
  return db;
}

function loadDB() {
  if (_MEM_DB) return _MEM_DB;
  const fresh = normalizeDB({
    medicines: [],
    users: [{ id: 1, username: 'admin', name: 'Owner', role: 'Admin', passHash: hashPass('1234'), permissions: [...ALL_PERMS] }],
  });
  applyLicensedName(fresh);
  seedCatalog(fresh);
  recalc(fresh);
  _MEM_DB = fresh;
  return fresh;
}

function buildCompactBackupData(srcDb: any) {
  const db = srcDb && typeof srcDb === 'object' ? { ...srcDb } : {};
  const usedMedIds = new Set<number>();
  const collectItems = (arr: any[]) =>
    (Array.isArray(arr) ? arr : []).forEach((doc) => {
      (Array.isArray(doc?.items) ? doc.items : []).forEach((it: any) => {
        if (it && it.id != null) usedMedIds.add(Number(it.id));
      });
    });
  collectItems(db.sales);
  collectItems(db.purchases);
  collectItems(db.purchaseOrders);
  collectItems(db.prescriptions);
  (Array.isArray(db.salesReturns) ? db.salesReturns : []).forEach((r: any) => {
    if (r?.medId != null) usedMedIds.add(Number(r.medId));
  });
  (Array.isArray(db.purchaseReturns) ? db.purchaseReturns : []).forEach((r: any) => {
    if (r?.medId != null) usedMedIds.add(Number(r.medId));
  });
  if (Array.isArray(db.medicines)) {
    db.medicines = db.medicines.filter(
      (m: any) =>
        !m.isCatalog ||
        (Number(m.stockPcs) || 0) > 0 ||
        (Number(m.openingStock) || 0) > 0 ||
        usedMedIds.has(Number(m.id)),
    );
  }
  if (Array.isArray(db.activityLogs) && db.activityLogs.length > 200) {
    db.activityLogs = db.activityLogs.slice(0, 200);
  }
  return db;
}

function extractValidShopBackup(rawInput: any) {
  let raw = rawInput;
  if (typeof raw === 'string') {
    const cleanText = raw.replace(/^\uFEFF/, '').trim();
    if (!cleanText) return { ok: false, msg: 'ফাইলটি সম্পূর্ণ খালি!' };
    raw = JSON.parse(cleanText);
  }
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    if (raw.db && typeof raw.db === 'object' && !Array.isArray(raw.db)) {
      raw = raw.db;
    } else if (
      raw.data &&
      typeof raw.data === 'object' &&
      !Array.isArray(raw.data) &&
      SHOP_BACKUP_KEYS.some((k) => Array.isArray(raw.data[k]))
    ) {
      raw = raw.data;
    }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, msg: 'সঠিক Save File (.json) নয়!' };
  }
  if (Array.isArray(raw.keys) && !SHOP_BACKUP_KEYS.some((k) => Array.isArray(raw[k]))) {
    return {
      ok: false,
      msg: 'এটি License Key Registry ব্যাকআপ ফাইল! দয়া করে দোকানের Save File (.json) সিলেক্ট করুন।',
    };
  }
  const hasShopArrays = SHOP_BACKUP_KEYS.some((k) => Array.isArray(raw[k]));
  if (!hasShopArrays) {
    return { ok: false, msg: 'সঠিক PharmaCare Save File (.json) নয়! এই ফাইলে দোকানের কোনো ডাটা পাওয়া যায়নি।' };
  }
  return { ok: true, raw };
}

function getBackupStats(db: any) {
  const meds = Array.isArray(db?.medicines) ? db.medicines : [];
  return {
    sales: Array.isArray(db?.sales) ? db.sales.length : 0,
    purchases: Array.isArray(db?.purchases) ? db.purchases.length : 0,
    customers: Array.isArray(db?.customers) ? db.customers.length : 0,
    suppliers: Array.isArray(db?.suppliers) ? db.suppliers.length : 0,
    medicines: meds.length,
    stockMeds: meds.filter((m: any) => !m.isCatalog || (Number(m.stockPcs) || 0) > 0).length,
    expenses: Array.isArray(db?.expenses) ? db.expenses.length : 0,
    employees: Array.isArray(db?.employees) ? db.employees.length : 0,
    prescriptions: Array.isArray(db?.prescriptions) ? db.prescriptions.length : 0,
  };
}

function saveDB(db: any, opts: { skipNormalize?: boolean; skipRecalc?: boolean; forceFlush?: boolean; forceBak?: boolean } = {}) {
  if (!opts.skipNormalize) normalizeDB(db);
  if (!opts.skipRecalc) recalc(db);
  _MEM_DB = db;
  if (_PC_DEFER_FLUSH && !opts.forceFlush) {
    _PC_FLUSH_PENDING = true;
    return;
  }
  _PC_FLUSH_PENDING = false;
  const doBak = opts.forceBak || Date.now() - _LAST_BAK_AT > 30000;
  const snapshot = db;
  queuePersist(async () => {
    await idbSet('main_db', snapshot);
    if (doBak) {
      await idbSet('main_db_bak', snapshot);
      _LAST_BAK_AT = Date.now();
    }
    if (!_PC_SUPPRESS_AUTO_BACKUP && _AUTO_BACKUP_CFG.enabled) {
      await idbSet('auto_latest_backup', buildCompactBackupData(snapshot));
      _AUTO_BACKUP_CFG.lastBackupAt = new Date().toISOString();
      _AUTO_BACKUP_CFG.lastError = '';
      await idbSet('auto_backup_cfg', _AUTO_BACKUP_CFG);
    }
  });
}

function _pcStampActor(it: any, actor: any, nowIso: string) {
  if (!it || typeof it !== 'object') return;
  if (!it.createdByName) {
    it.createdById = actor.id;
    it.createdByName = actor.name;
    it.createdByUsername = actor.username;
    it.createdByRole = actor.role;
    it.createdVia = actor.via;
  }
  it.updatedById = actor.id;
  it.updatedByName = actor.name;
  it.updatedVia = actor.via;
  it.updatedAt = nowIso;
}

function _pcFindTargetRecord(db: any, ch: string, arg: any, res: any) {
  if (!db || (res && res.ok === false)) return null;
  const pick = (col: string, pred?: (x: any) => boolean) => {
    const arr = Array.isArray(db[col]) ? db[col] : [];
    const it = pred ? arr.find(pred) : arr[0];
    return it ? { col, it } : null;
  };
  switch (ch) {
    case 'save-sale':
      return pick('sales', (x) => x.id === (res?.invId || arg?.id)) || pick('sales');
    case 'save-purchase':
      return pick('purchases', (x) => x.voucherNo === res?.voucherNo || x.id === arg?.id) || pick('purchases');
    case 'save-po':
    case 'set-po-status':
      return pick('purchaseOrders', (x) => x.id === (res?.po?.id || arg?.id)) || pick('purchaseOrders');
    case 'save-receipt':
      return pick('dueHistory', (x) => x.id === (res?.receipt?.id || arg?.id)) || pick('dueHistory');
    case 'save-sup-pay':
      return pick('supplierPayments', (x) => x.id === arg?.id) || pick('supplierPayments');
    case 'save-return':
      return arg?.type === 'sales'
        ? pick('salesReturns', (x) => x.id === arg?.id) || pick('salesReturns')
        : pick('purchaseReturns', (x) => x.id === arg?.id) || pick('purchaseReturns');
    case 'save-tx':
      return ['expenses', 'incomes', 'transfers'].includes(arg?.col)
        ? pick(arg.col, (x) => x.id === arg?.id) || pick(arg.col)
        : null;
    case 'save-owner-tx':
      return pick('ownerLedger', (x) => x.id === arg?.id) || pick('ownerLedger');
    case 'save-prescription':
      return pick('prescriptions', (x) => x.id === (res?.rx?.id || arg?.id)) || pick('prescriptions');
    case 'save-employee':
      return pick('employees', (x) => x.id === (res?.employee?.id || arg?.id)) || pick('employees');
    case 'save-salary':
      return pick('salaryRecords', (x) => x.id === (res?.salary?.id || arg?.id)) || pick('salaryRecords');
    case 'save-med':
      return pick('medicines', (x) => x.id === arg?.id) || pick('medicines');
    case 'save-cust':
      return (
        pick('customers', (x) => x.id === arg?.id) ||
        (db.customers?.length ? { col: 'customers', it: db.customers[db.customers.length - 1] } : null)
      );
    case 'save-sup':
      return (
        pick('suppliers', (x) => x.id === arg?.id) ||
        (db.suppliers?.length ? { col: 'suppliers', it: db.suppliers[db.suppliers.length - 1] } : null)
      );
    default:
      return null;
  }
}

function _pcDescribeWork(ch: string, arg: any, res: any, recInfo: any) {
  const it = recInfo ? recInfo.it : null;
  const map: Record<string, () => any> = {
    'save-sale': () => ({
      module: 'Sale',
      voucherNo: it?.id || res?.invId || '-',
      amount: Number(it?.total ?? arg?.total ?? 0),
      summary: `${it?.customerName || arg?.customerName || 'Walk-in Client'} (${(it?.items || arg?.items || []).length} items)`,
    }),
    'del-sale': () => ({ module: 'Sale (Deleted)', voucherNo: String(arg || '-'), amount: 0, summary: 'Deleted Invoice ' + String(arg || '') }),
    'save-purchase': () => ({
      module: 'Purchase',
      voucherNo: it?.voucherNo || res?.voucherNo || '-',
      amount: Number(it?.total ?? it?.totalCost ?? arg?.total ?? 0),
      summary: `${it?.supplierName || 'Supplier'}${arg?.poNo || it?.poNo ? ' [PO: ' + (arg?.poNo || it?.poNo) + ']' : ''} (${(it?.items || arg?.items || []).length} items)`,
    }),
    'del-purchase': () => ({ module: 'Purchase (Deleted)', voucherNo: String(arg || '-'), amount: 0, summary: 'Deleted Purchase #' + String(arg || '') }),
    'save-po': () => ({
      module: 'Purchase Order',
      voucherNo: it?.poNo || res?.po?.poNo || '-',
      amount: Number(it?.total ?? arg?.total ?? 0),
      summary: `${it?.supplierName || 'Supplier'} [${it?.status || 'Pending'}]`,
    }),
    'set-po-status': () => ({
      module: 'Purchase Order',
      voucherNo: it?.poNo || res?.po?.poNo || '-',
      amount: Number(it?.total || 0),
      summary: 'Order status -> ' + String(arg?.status || ''),
    }),
    'del-po': () => ({ module: 'PO (Deleted)', voucherNo: String(arg || '-'), amount: 0, summary: 'Deleted PO #' + String(arg || '') }),
    'save-receipt': () => ({
      module: 'Receipt',
      voucherNo: it?.receiptNo || res?.receipt?.receiptNo || '-',
      amount: Number(it?.amount ?? arg?.amount ?? 0),
      summary: `${it?.customerName || 'Client'} (${it?.method || arg?.method || 'Cash'})`,
    }),
    'del-receipt': () => ({ module: 'Receipt (Deleted)', voucherNo: String(arg || '-'), amount: 0, summary: 'Deleted Receipt #' + String(arg || '') }),
    'save-sup-pay': () => ({
      module: 'Supplier Pay',
      voucherNo: it?.voucherNo || '-',
      amount: Number(it?.amount ?? arg?.amount ?? 0),
      summary: `${it?.supplierName || 'Supplier'} (${it?.account || arg?.account || 'Cash'})`,
    }),
    'del-sup-pay': () => ({ module: 'Supplier Pay (Deleted)', voucherNo: String(arg || '-'), amount: 0, summary: 'Deleted Supplier Payment #' + String(arg || '') }),
    'save-return': () => ({
      module: arg?.type === 'sales' ? 'Sales Return' : 'Purchase Return',
      voucherNo: it?.voucherNo || '-',
      amount: Number(it?.amount ?? arg?.amount ?? 0),
      summary: `${it?.medName || 'Medicine'} x${it?.qty ?? arg?.qty ?? 0}`,
    }),
    'del-return': () => ({ module: 'Return (Deleted)', voucherNo: String(arg?.id || '-'), amount: 0, summary: 'Deleted ' + String(arg?.type || '') + ' return' }),
    'save-tx': () => ({
      module: arg?.col === 'incomes' ? 'Extra Income' : arg?.col === 'transfers' ? 'Transfer' : 'Expense',
      voucherNo: it?.voucherNo || '-',
      amount: Number(it?.amount ?? arg?.amount ?? 0),
      summary: it?.title || arg?.title || `${it?.fromAccount || ''} -> ${it?.toAccount || ''}`,
    }),
    'del-tx': () => ({ module: 'Account Tx (Deleted)', voucherNo: String(arg?.id || '-'), amount: 0, summary: 'Deleted ' + String(arg?.col || '') + ' entry' }),
    'save-owner-tx': () => ({
      module: 'Personal Account',
      voucherNo: it?.voucherNo || '-',
      amount: Number(it?.amount ?? arg?.amount ?? 0),
      summary: (it?.type === 'out' ? 'Withdraw: ' : 'Cash In: ') + (it?.title || arg?.title || ''),
    }),
    'del-owner-tx': () => ({ module: 'Personal (Deleted)', voucherNo: String(arg || '-'), amount: 0, summary: 'Deleted Personal entry' }),
    'save-prescription': () => ({
      module: 'Prescription',
      voucherNo: it?.id || res?.rx?.id || '-',
      amount: 0,
      summary: `${it?.patientName || arg?.patientName || 'Patient'} (${(it?.items || arg?.items || []).length} meds)`,
    }),
    'del-prescription': () => ({ module: 'Prescription (Deleted)', voucherNo: String(arg || '-'), amount: 0, summary: 'Deleted Rx ' + String(arg || '') }),
    'save-employee': () => ({
      module: 'Employee',
      voucherNo: it?.code || '-',
      amount: Number(it?.monthlySalary ?? arg?.monthlySalary ?? 0),
      summary: it?.name || arg?.name || 'Employee',
    }),
    'del-employee': () => ({ module: 'Employee (Deleted)', voucherNo: String(arg || '-'), amount: 0, summary: 'Deleted Employee #' + String(arg || '') }),
    'save-salary': () => ({
      module: 'Salary',
      voucherNo: it?.voucherNo || res?.salary?.voucherNo || '-',
      amount: Number(arg?.payAmount ?? it?.paidAmount ?? 0),
      summary: `${it?.employeeName || 'Staff'} (${it?.month || arg?.month || ''})`,
    }),
    'del-salary': () => ({ module: 'Salary (Deleted)', voucherNo: String(arg || '-'), amount: 0, summary: 'Deleted Salary #' + String(arg || '') }),
    'save-med': () => ({
      module: 'Stock / Medicine',
      voucherNo: it?.code || '-',
      amount: 0,
      summary: `${it?.name || arg?.name || 'Medicine'} (Stk: ${it?.stockPcs ?? arg?.stockPcs ?? 0})`,
    }),
    'save-opening-stock': () => {
      const cnt = Array.isArray(arg) ? arg.length : 1;
      return { module: 'Opening Stock', voucherNo: 'OPEN-' + cnt, amount: 0, summary: `Updated opening stock (${cnt} item${cnt > 1 ? 's' : ''})` };
    },
    'del-med': () => ({ module: 'Medicine (Deleted)', voucherNo: String(arg || '-'), amount: 0, summary: 'Deleted Medicine #' + String(arg || '') }),
    'save-cust': () => ({ module: 'Client', voucherNo: it?.code || '-', amount: Number(it?.due ?? arg?.due ?? 0), summary: it?.name || arg?.name || 'Client' }),
    'del-cust': () => ({ module: 'Client (Deleted)', voucherNo: String(arg || '-'), amount: 0, summary: 'Deleted Client #' + String(arg || '') }),
    'save-sup': () => ({ module: 'Supplier', voucherNo: it?.code || '-', amount: Number(it?.due ?? arg?.due ?? 0), summary: it?.name || arg?.name || 'Supplier' }),
    'del-sup': () => ({ module: 'Supplier (Deleted)', voucherNo: String(arg || '-'), amount: 0, summary: 'Deleted Supplier #' + String(arg || '') }),
  };
  return map[ch] ? map[ch]() : null;
}

async function ensureReady(): Promise<void> {
  if (_READY_PROMISE) return _READY_PROMISE;
  _READY_PROMISE = (async () => {
    // 1. Resolve persistent Device Machine ID (16 uppercase hex chars)
    let storedMid = await prefGet('pc_machine_id');
    if (Capacitor.isNativePlatform()) {
      try {
        const dev = await Device.getId();
        if (dev && dev.identifier) {
          storedMid = sha256Hex('pharmacare:' + dev.identifier).slice(0, 16).toUpperCase();
          await prefSet('pc_machine_id', storedMid);
        }
      } catch {}
    }
    if (!storedMid) {
      try {
        const dev = await Device.getId();
        if (dev && dev.identifier) {
          storedMid = sha256Hex('pharmacare:' + dev.identifier).slice(0, 16).toUpperCase();
        }
      } catch {}
    }
    if (!storedMid) {
      const rand = `${Date.now()}-${Math.random().toString(36)}-${navigator.userAgent}`;
      storedMid = sha256Hex(rand).slice(0, 16).toUpperCase();
    }
    _MACHINE_ID = storedMid;
    await prefSet('pc_machine_id', _MACHINE_ID);

    // 2. Load saved license key
    _LICENSE_KEY = (await prefGet('pc_license_key')).trim();

    // 3. Load auto backup config
    const savedCfg = await idbGet<any>('auto_backup_cfg');
    if (savedCfg && typeof savedCfg === 'object') {
      _AUTO_BACKUP_CFG = { ..._AUTO_BACKUP_CFG, ...savedCfg };
    }

    // 4. Load main DB from IndexedDB (fallback to backup, then fresh + catalog)
    let raw = await idbGet<any>('main_db');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      raw = await idbGet<any>('main_db_bak');
    }
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      const db = normalizeDB(raw);
      applyLicensedName(db);
      recalc(db);
      _MEM_DB = db;
    } else {
      const fresh = normalizeDB({
        medicines: [],
        users: [{ id: 1, username: 'admin', name: 'Owner', role: 'Admin', passHash: hashPass('1234'), permissions: [...ALL_PERMS] }],
      });
      applyLicensedName(fresh);
      seedCatalog(fresh);
      recalc(fresh);
      _MEM_DB = fresh;
      await idbSet('main_db', fresh);
    }
  })();
  return _READY_PROMISE;
}

function wrapHandler(ch: string, fn: (arg?: any) => Promise<any> | any) {
  return async (arg?: any) => {
    await ensureReady();
    const actor = _CURRENT_ACTOR || { id: 0, name: 'Mobile User', username: 'mobile', role: 'Admin', via: 'Mobile' };
    const exemptLicChannels = new Set([
      'get-license-status', 'activate-license', 'set-window-mode', 'copy-text',
      'login-user', 'logout-user', 'change-password', 'get-db', 'open-external',
    ]);
    if (!exemptLicChannels.has(ch)) {
      const reqFeat = resolveRequiredFeature(ch, arg);
      if (reqFeat) {
        const chk = checkLicenseAccess(ch, arg);
        if (!chk.allowed) return { ok: false, msg: chk.msg };
      }
    }

    const isTracked = _PC_TRACKED_CHANNELS.has(ch);
    const prevDefer = _PC_DEFER_FLUSH;
    if (isTracked) {
      _PC_DEFER_FLUSH = true;
      _PC_FLUSH_PENDING = false;
    }

    let out: any;
    try {
      out = await fn(arg);
    } finally {
      if (isTracked) _PC_DEFER_FLUSH = prevDefer;
    }

    if (ch === 'login-user' && out && out.ok && out.user) {
      _CURRENT_ACTOR = { ...out.user, via: 'Mobile' };
      return out;
    }

    if (ch === 'get-db' && out && typeof out === 'object') {
      out.userSummaries = (out.users || []).map((u: any) => ({ id: u.id, name: u.name, username: u.username, role: u.role }));
      out.lastSyncedAt = new Date().toISOString();
      return out;
    }

    if (isTracked && (!out || out.ok !== false)) {
      const db = loadDB();
      const nowIso = new Date().toISOString();
      const recInfo = _pcFindTargetRecord(db, ch, arg, out);
      if (recInfo && recInfo.it) _pcStampActor(recInfo.it, actor, nowIso);
      if (ch === 'save-purchase' && (arg?.poId || arg?.poNo)) {
        const poTarget = (db.purchaseOrders || []).find(
          (x: any) =>
            (arg.poId && Number(x.id) === Number(arg.poId)) ||
            (arg.poNo && String(x.poNo || '').toUpperCase() === String(arg.poNo).toUpperCase()),
        );
        if (poTarget) {
          poTarget.status = 'Received';
          _pcStampActor(poTarget, actor, nowIso);
          if (recInfo && recInfo.it) {
            recInfo.it.poId = poTarget.id;
            recInfo.it.poNo = poTarget.poNo;
          }
        }
      }
      if (ch === 'save-opening-stock') {
        const arr = Array.isArray(arg) ? arg : arg ? [arg] : [];
        const ids = new Set(arr.map((u: any) => Number(u.id)));
        (db.medicines || []).forEach((m: any) => {
          if (ids.has(Number(m.id))) _pcStampActor(m, actor, nowIso);
        });
      }
      if (ch === 'save-salary' && recInfo && recInfo.it && Array.isArray(db.expenses)) {
        const autoExp = db.expenses[0];
        if (autoExp && Number(autoExp.salaryId) === Number(recInfo.it.id) && !autoExp.createdByName) {
          _pcStampActor(autoExp, actor, nowIso);
        }
      }
      if (ch === 'save-sale' && Array.isArray(db.customers) && db.customers.length) {
        const lastC = db.customers[db.customers.length - 1];
        if (lastC && !lastC.createdByName && recInfo?.it?.customerId === lastC.id) {
          _pcStampActor(lastC, actor, nowIso);
        }
      }
      const desc = _pcDescribeWork(ch, arg, out, recInfo);
      if (desc) {
        if (!Array.isArray(db.activityLogs)) db.activityLogs = [];
        db.activityLogs.unshift({
          id: nextId(),
          at: nowIso,
          date: nowIso.split('T')[0],
          userId: actor.id,
          userName: actor.name,
          username: actor.username,
          role: actor.role,
          via: actor.via,
          action: ch.startsWith('del-') ? 'Delete' : arg && arg.id && ch !== 'set-po-status' ? 'Update' : 'Create',
          module: desc.module,
          voucherNo: String(desc.voucherNo || '-'),
          summary: String(desc.summary || ''),
          amount: Number(desc.amount || 0),
        });
        if (db.activityLogs.length > 500) db.activityLogs = db.activityLogs.slice(0, 500);
      }
      saveDB(db, { skipRecalc: true, skipNormalize: true });
      db.userSummaries = (db.users || []).map((u: any) => ({ id: u.id, name: u.name, username: u.username, role: u.role }));
      if (out && typeof out === 'object' && 'db' in out) {
        out.db = db;
      } else if (out && typeof out === 'object' && Array.isArray(out.medicines)) {
        return db;
      }
    } else if (_PC_FLUSH_PENDING) {
      _PC_FLUSH_PENDING = false;
      saveDB(loadDB(), { skipRecalc: true, skipNormalize: true });
    }
    return out;
  };
}

async function generatePdfFromHtml(title: string, html: string, format: string): Promise<{ base64: string; filename: string }> {
  const safeTitle = String(title || 'PharmaCare_Document').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const fmt = format || 'A4';
  const widthPx = fmt === 'A5' ? 559 : fmt === 'POS80' ? 302 : fmt === 'POS58' ? 219 : 794;

  const host = document.createElement('div');
  host.style.cssText = `position:fixed;left:-99999px;top:0;width:${widthPx}px;background:#fff;color:#0f172a;padding:14px;font-family:'Segoe UI',sans-serif;z-index:-1`;
  host.innerHTML =
    `<style>*{box-sizing:border-box}table{width:100%;border-collapse:collapse;margin-top:8px}th,td{border:1px solid #cbd5e1;padding:5px;text-align:left;font-size:${fmt === 'POS58' ? '9.5px' : fmt === 'POS80' ? '10.5px' : '12px'}}th{background:#f1f5f9}.r{text-align:right}.c{text-align:center}${fmt === 'POS80' || fmt === 'POS58' ? '.pos-hide{display:none!important}.pos-only-sub{display:inline!important}' : '.pos-only-sub{display:none}'}</style>` +
    (html || '');
  document.body.appendChild(host);

  try {
    const canvas = await html2canvas(host, {
      scale: 2,
      backgroundColor: '#ffffff',
      useCORS: true,
      logging: false,
    });
    const imgData = canvas.toDataURL('image/jpeg', 0.92);
    const isPos = fmt === 'POS80' || fmt === 'POS58';
    const pageW = fmt === 'A5' ? 148 : fmt === 'POS80' ? 80 : fmt === 'POS58' ? 58 : 210;
    const pageH = fmt === 'A5' ? 210 : isPos ? Math.max(100, (canvas.height * pageW) / canvas.width + 10) : 297;
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: isPos ? [pageW, pageH] : fmt === 'A5' ? 'a5' : 'a4',
    });

    const margin = isPos ? 2 : 8;
    const printW = pageW - margin * 2;
    const imgH = (canvas.height * printW) / canvas.width;

    if (isPos) {
      doc.addImage(imgData, 'JPEG', margin, margin, printW, imgH);
    } else {
      const printableH = pageH - margin * 2;
      let heightLeft = imgH;
      let position = margin;
      doc.addImage(imgData, 'JPEG', margin, position, printW, imgH);
      heightLeft -= printableH;
      while (heightLeft > 1) {
        position = margin - (imgH - heightLeft);
        doc.addPage();
        doc.addImage(imgData, 'JPEG', margin, position, printW, imgH);
        heightLeft -= printableH;
      }
    }

    const dataUri = doc.output('datauristring');
    const base64 = dataUri.split(',')[1] || '';
    return { base64, filename: `${safeTitle}.pdf` };
  } finally {
    host.remove();
  }
}

async function deliverPdfFile(base64: string, filename: string, title: string, shareText?: string, phone?: string, openWhatsApp?: boolean) {
  if (Capacitor.isNativePlatform()) {
    const writeRes = await Filesystem.writeFile({
      path: filename,
      data: base64,
      directory: Directory.Cache,
    });
    try {
      await Share.share({
        title: title || filename,
        text: shareText || title || '',
        url: writeRes.uri,
        dialogTitle: 'Share or Save PDF',
      });
    } catch {
      if (openWhatsApp) {
        const waUrl = 'https://wa.me/' + (phone || '') + '?text=' + encodeURIComponent(shareText || title || '');
        window.open(waUrl, '_blank');
      }
    }
    return { ok: true, filePath: writeRes.uri };
  }

  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  if (openWhatsApp) {
    const waUrl = 'https://wa.me/' + (phone || '') + '?text=' + encodeURIComponent(shareText || title || '');
    window.open(waUrl, '_blank');
  }
  return { ok: true, filePath: 'Downloads/' + filename };
}

export function initMobileApi() {
  window.IS_MOBILE_APK = true;
  window.IS_WEB_REMOTE = false;

  window.__PC_NATIVE__ = {
    isNative: Capacitor.isNativePlatform(),
    ensureCameraPermission: async () => {
      if (!Capacitor.isNativePlatform()) return true;
      try {
        const st = await Camera.checkPermissions();
        if (st.camera === 'granted') return true;
        const req = await Camera.requestPermissions({ permissions: ['camera'] });
        return req.camera === 'granted';
      } catch {
        return true;
      }
    },
  };

  let lastPreviewPayload: { title?: string; html?: string; format?: string } = {};

  window.api = {
    printPreview: wrapHandler('print-preview', (d: any) => {
      const db = loadDB();
      const old = document.getElementById('wp-overlay');
      if (old) old.remove();
      const fmt = d?.format || (d?.narrow ? 'POS80' : db.shopInfo?.printFormat || 'A4');
      lastPreviewPayload = { title: d?.title || 'Print', html: d?.html || '', format: fmt };

      const wrap = document.createElement('div');
      wrap.id = 'wp-overlay';
      wrap.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#e2e8f0;overflow:auto;padding:10px';
      wrap.innerHTML =
        '<style id="wp-css"></style>' +
        '<style>@media print{body>*:not(#wp-overlay){display:none!important}#wp-overlay{position:static!important;background:#fff!important;padding:0!important}.wp-bar{display:none!important}.wp-sheet{box-shadow:none!important;padding:0!important;margin:0!important}}.wp-sheet table{width:100%;border-collapse:collapse;margin-top:6px}.wp-sheet th,.wp-sheet td{border:1px solid #cbd5e1;padding:5px;text-align:left}.wp-sheet .r{text-align:right}.wp-sheet .c{text-align:center}</style>' +
        '<div class="wp-bar" style="background:#0f172a;color:#fff;padding:10px;border-radius:8px;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">' +
        '<b>' + String(d?.title || 'Print').replace(/</g, '&lt;') + '</b>' +
        '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">' +
        '<select id="wp-fmt" style="width:auto;margin:0;padding:5px"><option value="A4">A4</option><option value="A5">A5</option><option value="POS80">POS 80mm</option><option value="POS58">POS 58mm</option></select>' +
        '<button type="button" id="wp-pdf" style="background:#0284c7">📄 PDF / Share</button>' +
        '<button type="button" id="wp-go">🖨️ Print</button>' +
        '<button type="button" id="wp-wa" style="background:#16a34a">💬 WA</button>' +
        '<button type="button" id="wp-em" style="background:#2563eb">✉️ Email</button>' +
        '<button type="button" id="wp-cp" style="background:#334155">📋 Copy</button>' +
        '<button type="button" class="btn-d" id="wp-x">✕</button>' +
        '</div>' +
        '</div>' +
        '<div class="wp-sheet" style="background:#fff;padding:12px;border-radius:8px;margin:0 auto;box-shadow:0 4px 12px rgba(0,0,0,.1)">' + (d?.html || '') + '</div>';
      document.body.appendChild(wrap);

      function applyFmt(f: string) {
        let c = '';
        if (f === 'A4') c = '@page{size:A4;margin:10mm}.wp-sheet{max-width:210mm;font-size:13px}.pos-hide{display:table-cell}.pos-only-sub{display:none}';
        else if (f === 'A5') c = '@page{size:A5;margin:7mm}.wp-sheet{max-width:148mm;font-size:11.5px}.pos-hide{display:table-cell}.pos-only-sub{display:none}';
        else if (f === 'POS80') c = '@page{size:80mm auto;margin:2mm}.wp-sheet{width:76mm;max-width:76mm;font-size:11px;padding:8px}.pos-hide{display:none!important}.pos-only-sub{display:inline!important}';
        else c = '@page{size:58mm auto;margin:1.5mm}.wp-sheet{width:54mm;max-width:54mm;font-size:9.5px;padding:5px}.pos-hide{display:none!important}.pos-only-sub{display:inline!important}';
        const cssEl = document.getElementById('wp-css');
        if (cssEl) cssEl.textContent = c;
      }

      const sel = document.getElementById('wp-fmt') as HTMLSelectElement;
      sel.value = fmt;
      applyFmt(sel.value);
      sel.onchange = () => {
        applyFmt(sel.value);
        lastPreviewPayload.format = sel.value;
      };

      function getWpText() {
        const s = wrap.querySelector('.wp-sheet');
        if (!s) return d?.title || 'Report';
        const out: string[] = [];
        s.querySelectorAll('h2,h3,p,div,tr').forEach((el) => {
          if (el.tagName === 'TR') {
            const cells = Array.from(el.children).map((c) => ((c as HTMLElement).innerText || '').replace(/\s+/g, ' ').trim()).filter(Boolean);
            if (cells.length) out.push(cells.join(' | '));
          } else if (!el.querySelector('table,tr,p,div')) {
            const t = ((el as HTMLElement).innerText || '').replace(/\s+/g, ' ').trim();
            if (t) out.push(t);
          }
        });
        return (out.length ? out.join('\n') : ((s as HTMLElement).innerText || '')).trim();
      }

      document.getElementById('wp-pdf')!.onclick = async () => {
        const btn = document.getElementById('wp-pdf') as HTMLButtonElement;
        btn.disabled = true;
        btn.innerText = '⏳ Creating PDF...';
        try {
          await window.api.exportPdf({ title: d?.title, html: d?.html, format: sel.value });
        } finally {
          btn.disabled = false;
          btn.innerText = '📄 PDF / Share';
        }
      };
      document.getElementById('wp-go')!.onclick = () => {
        try {
          window.print();
        } catch {
          document.getElementById('wp-pdf')!.click();
        }
      };
      document.getElementById('wp-wa')!.onclick = () => {
        window.open('https://wa.me/?text=' + encodeURIComponent(getWpText()), '_blank');
      };
      document.getElementById('wp-em')!.onclick = () => {
        location.href = 'mailto:?subject=' + encodeURIComponent(d?.title || 'PharmaCare Report') + '&body=' + encodeURIComponent(getWpText());
      };
      document.getElementById('wp-cp')!.onclick = async () => {
        await window.api.copyText(getWpText());
        window.alert('রিপোর্ট টেক্সট কপি হয়েছে!');
      };
      document.getElementById('wp-x')!.onclick = () => wrap.remove();
      return true;
    }),

    nativePrint: wrapHandler('native-print', () => {
      try {
        window.print();
        return { ok: true };
      } catch (e: any) {
        return { ok: false, msg: e?.message || 'Print unavailable' };
      }
    }),

    previewSavePdf: wrapHandler('preview-save-pdf', async (opts: any = {}) => {
      const db = loadDB();
      const fmt = opts?.format || lastPreviewPayload.format || db.shopInfo?.printFormat || 'A4';
      const title = opts?.title || lastPreviewPayload.title || 'PharmaCare_Document';
      const html = lastPreviewPayload.html || '';
      const { base64, filename } = await generatePdfFromHtml(title, html, fmt);
      return deliverPdfFile(base64, filename, title);
    }),

    exportPdf: wrapHandler('export-pdf', async (d: any = {}) => {
      const db = loadDB();
      const fmt = d?.format || db.shopInfo?.printFormat || 'A4';
      const title = d?.title || 'PharmaCare_Document';
      const { base64, filename } = await generatePdfFromHtml(title, d?.html || '', fmt);
      return deliverPdfFile(base64, filename, title, d?.shareText, d?.phone, d?.openWhatsApp);
    }),

    setWindowMode: () => Promise.resolve({ ok: true }),

    copyText: async (text: string) => {
      const val = String(text || '');
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(val);
          return { ok: true };
        }
      } catch {}
      try {
        const ta = document.createElement('textarea');
        ta.value = val;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return { ok };
      } catch (err: any) {
        return { ok: false, msg: err?.message || 'Copy failed' };
      }
    },

    getLicenseStatus: wrapHandler('get-license-status', () => {
      const db = loadDB();
      const lic = getLicenseState();
      const licensedShop = String(lic.info?.shop || readLicensedShopName() || '').trim();
      const hasDefaultAdmin = db.users.some((u: any) => u.username === 'admin' && u.passHash === hashPass('1234'));
      const resolvedShop =
        db.shopInfo?.name && !/^pharmacare\s*pro/i.test(db.shopInfo.name)
          ? db.shopInfo.name
          : licensedShop || db.shopInfo?.name || 'My Pharmacy';
      return {
        valid: !!lic.valid,
        expired: !!lic.expired,
        msg: lic.msg || '',
        isRemote: false,
        isMobileApk: true,
        machineId: _MACHINE_ID,
        hasDefaultAdmin,
        licensedShop,
        maxUsers: lic.valid ? lic.maxUsers : 0,
        features: lic.valid ? lic.features || ALL_PERMS : [],
        revoked: false,
        monitorStatus: 'offline',
        userCount: db.users.length,
        shopInfo: { ...db.shopInfo, name: resolvedShop },
        info: lic.info
          ? { ...lic.info, shop: resolvedShop, features: lic.features || ALL_PERMS }
          : { shop: resolvedShop, exp: 'UNLICENSED', maxUsers: 0, features: [] },
      };
    }),

    activateLicense: wrapHandler('activate-license', async (k: string) => {
      const r = verifyLicenseKey(k);
      if (!r.valid) return { ok: false, valid: false, msg: r.msg || 'অবৈধ লাইসেন্স Key!' };
      const prevLicensedShop = readLicensedShopName();
      _LICENSE_KEY = String(k || '').trim();
      await prefSet('pc_license_key', _LICENSE_KEY);

      const db = loadDB();
      const licensedShop = String(r.info?.shop || '').trim();
      const curName = String(db.shopInfo?.name || '').trim();
      const nextLoginLogo = String(r.info?.loginLogo || '');
      const nextLoginBanner = String(r.info?.loginBanner || '');
      const shouldUpdateName =
        licensedShop &&
        (!curName ||
          /^pharmacare\s*pro/i.test(curName) ||
          curName === 'My Pharmacy' ||
          (prevLicensedShop && curName === prevLicensedShop));
      const brandChanged = db.shopInfo.loginLogo !== nextLoginLogo || db.shopInfo.loginBanner !== nextLoginBanner;
      if (shouldUpdateName) db.shopInfo.name = licensedShop;
      db.shopInfo.loginLogo = nextLoginLogo;
      db.shopInfo.loginBanner = nextLoginBanner;
      if (shouldUpdateName || brandChanged) {
        saveDB(db, { forceFlush: true });
      }
      return {
        ok: true,
        valid: true,
        info: { ...r.info, shop: licensedShop || db.shopInfo?.name || 'My Pharmacy' },
        maxUsers: r.maxUsers,
        features: r.features || ALL_PERMS,
        shopInfo: db.shopInfo,
      };
    }),

    loginUser: wrapHandler('login-user', ({ username, password }: any) => {
      const lic = getLicenseState();
      if (!lic.valid) {
        return { ok: false, msg: lic.msg || 'লাইসেন্স অ্যাক্টিভ করা নেই! আগে License Key দিন।' };
      }
      const db = loadDB();
      const idx = db.users.findIndex(
        (x: any) =>
          x.username.toLowerCase() === String(username || '').trim().toLowerCase() &&
          x.passHash === hashPass(password),
      );
      if (idx === -1) return { ok: false, msg: 'ভুল ইউজারনেম বা পাসওয়ার্ড!' };
      const u = db.users[idx];
      if (u.id !== 1 && lic.maxUsers !== 'UNLIMITED' && idx >= Number(lic.maxUsers)) {
        return {
          ok: false,
          msg: `লাইসেন্স সীমা (${lic.maxUsers} জন User) অতিক্রম হয়েছে! Admin-এর সাথে যোগাযোগ করুন।`,
        };
      }
      return {
        ok: true,
        maxUsers: lic.maxUsers,
        features: lic.features || ALL_PERMS,
        featVer: lic.featVer ?? lic.info?.featVer ?? 0,
        user: {
          id: u.id,
          username: u.username,
          name: u.name,
          role: u.role,
          employeeId: u.employeeId || null,
          employeeCode: u.employeeCode || '',
          permissions: resolvePerms(u, lic),
        },
      };
    }),

    logoutUser: wrapHandler('logout-user', () => {
      _CURRENT_ACTOR = { id: 0, name: 'Guest', username: 'guest', role: 'Salesman', via: 'Mobile' };
      return { ok: true };
    }),

    changePassword: wrapHandler('change-password', ({ userId, oldPass, newPass }: any) => {
      const db = loadDB();
      const u = db.users.find((x: any) => x.id === userId);
      if (!u || u.passHash !== hashPass(oldPass)) return { ok: false, msg: 'পুরোনো পাসওয়ার্ড ভুল!' };
      u.passHash = hashPass(newPass);
      saveDB(db);
      return { ok: true };
    }),

    getUsers: wrapHandler('get-users', () =>
      loadDB().users.map((u: any) => ({
        id: u.id,
        username: u.username,
        name: u.name,
        role: u.role,
        employeeId: u.employeeId || null,
        employeeCode: u.employeeCode || '',
        permissions: resolvePerms(u),
      })),
    ),

    addUser: wrapHandler('add-user', ({ employeeId, username, name, role, password, permissions }: any) => {
      const lic = getLicenseState();
      if (!lic.valid) return { ok: false, msg: 'আগে বৈধ License Key দিয়ে সফটওয়্যার অ্যাক্টিভ করুন!' };
      const db = loadDB();
      if (lic.maxUsers !== 'UNLIMITED' && db.users.length >= Number(lic.maxUsers)) {
        return { ok: false, msg: `লাইসেন্স লিমিট শেষ! এই লাইসেন্সে সর্বোচ্চ ${lic.maxUsers} জন User অনুমোদিত।` };
      }
      const empIdNum = Number(employeeId);
      const emp = (db.employees || []).find((x: any) => Number(x.id) === empIdNum);
      if (!emp) {
        return { ok: false, msg: 'Employee ছাড়া কাউকে User বানানো যাবে না! আগে Employees & Salary থেকে কর্মচারী যোগ করুন।' };
      }
      if (emp.status === 'Inactive') return { ok: false, msg: 'Inactive Employee-কে User বানানো যাবে না!' };
      if (db.users.some((u: any) => Number(u.employeeId) === empIdNum)) {
        return { ok: false, msg: 'এই Employee-র নামে আগেই একটি User তৈরি করা আছে!' };
      }
      const un = String(username || '').trim().toLowerCase();
      if (!un || !password) return { ok: false, msg: 'Username ও Password দিন!' };
      if (db.users.some((u: any) => u.username === un)) return { ok: false, msg: 'এই ইউজারনেম আছে!' };
      const rawPerms = Array.isArray(permissions)
        ? permissions
        : role === 'Admin'
          ? [...ALL_PERMS]
          : [...DEFAULT_SALESMAN_PERMS];
      const perms = capPermsByLicense(rawPerms, lic);
      db.users.push({
        id: nextId(),
        employeeId: emp.id,
        employeeCode: emp.code || '',
        username: un,
        name: String(emp.name || name || '').trim(),
        role,
        passHash: hashPass(password),
        permissions: perms,
      });
      saveDB(db);
      return {
        ok: true,
        maxUsers: lic.maxUsers,
        users: db.users.map((u: any) => ({
          id: u.id, username: u.username, name: u.name, role: u.role,
          employeeId: u.employeeId || null, employeeCode: u.employeeCode || '',
          permissions: resolvePerms(u),
        })),
      };
    }),

    updateUserPerms: wrapHandler('update-user-perms', ({ id, role, permissions }: any) => {
      if (id === 1) return { ok: false, msg: 'Main Admin-এর অ্যাক্সেস পরিবর্তন করা যাবে না!' };
      const db = loadDB();
      const u = db.users.find((x: any) => x.id === id);
      if (!u) return { ok: false, msg: 'ইউজার পাওয়া যায়নি!' };
      if (role) u.role = role;
      if (Array.isArray(permissions)) u.permissions = capPermsByLicense(permissions, getLicenseState());
      saveDB(db);
      return {
        ok: true,
        users: db.users.map((x: any) => ({
          id: x.id, username: x.username, name: x.name, role: x.role,
          employeeId: x.employeeId || null, employeeCode: x.employeeCode || '',
          permissions: resolvePerms(x),
        })),
      };
    }),

    deleteUser: wrapHandler('delete-user', (id: any) => {
      if (id === 1) return { ok: false, msg: 'Main Admin ডিলিট হবে না!' };
      const db = loadDB();
      db.users = db.users.filter((u: any) => u.id !== id);
      saveDB(db);
      return {
        ok: true,
        users: db.users.map((u: any) => ({
          id: u.id, username: u.username, name: u.name, role: u.role,
          employeeId: u.employeeId || null, employeeCode: u.employeeCode || '',
          permissions: resolvePerms(u),
        })),
      };
    }),

    getDB: wrapHandler('get-db', () => loadDB()),

    saveShopInfo: wrapHandler('save-shop-info', (info: any) => {
      const db = loadDB();
      const prev = db.shopInfo || {};
      db.shopInfo = {
        name: info?.name !== undefined ? String(info.name || '').trim() : String(prev.name || ''),
        address: info?.address !== undefined ? String(info.address || '').trim() : String(prev.address || ''),
        phone: info?.phone !== undefined ? String(info.phone || '').trim() : String(prev.phone || ''),
        logo: info?.logo !== undefined ? String(info.logo || '') : String(prev.logo || ''),
        banner: String(prev.banner || ''),
        loginLogo: String(prev.loginLogo || ''),
        loginBanner: String(prev.loginBanner || ''),
        loginTagline: info?.loginTagline !== undefined ? String(info.loginTagline || '').trim() : String(prev.loginTagline || ''),
        sidebarColor: info?.sidebarColor !== undefined ? String(info.sidebarColor || '#0f172a') : String(prev.sidebarColor || '#0f172a'),
        printFormat: info?.printFormat !== undefined ? String(info.printFormat || 'A4') : String(prev.printFormat || 'A4'),
      };
      saveDB(db);
      return { ok: true, db };
    }),

    toggleLock: wrapHandler('toggle-lock', ({ col, id }: any) => {
      const db = loadDB();
      const it = db[col]?.find((x: any) => x.id === id);
      if (!it) return { ok: false };
      it.locked = !it.locked;
      saveDB(db);
      return { ok: true, db };
    }),

    saveMed: wrapHandler('save-med', (med: any) => {
      const db = loadDB();
      const isCatalog = med.isCatalog === true && (Number(med.stockPcs) || 0) <= 0;
      if (med.id) {
        const i = db.medicines.findIndex((m: any) => m.id === med.id);
        if (i > -1) db.medicines[i] = { ...db.medicines[i], ...med, isCatalog: (Number(med.stockPcs) || 0) > 0 ? false : isCatalog };
      } else {
        const code = med.code || nextCode('MED', db.medicines);
        const batch = med.batch || nextCode('BAT', db.medicines, 'batch');
        const barcode = med.barcode || '890' + code.replace('MED-', '');
        const stk = Number(med.stockPcs) || 0;
        db.medicines.unshift({
          ...med,
          id: nextId(),
          code,
          batch,
          barcode,
          brand: med.brand || '',
          generic: med.generic || '',
          openingStock: med.openingStock !== undefined ? Number(med.openingStock) : stk,
          openingDate: med.openingDate || new Date().toISOString().split('T')[0],
          isCatalog: false,
        });
      }
      saveDB(db);
      return db;
    }),

    saveOpeningStock: wrapHandler('save-opening-stock', (updates: any) => {
      const db = loadDB();
      const arr = Array.isArray(updates) ? updates : updates ? [updates] : [];
      const map = new Map<number, any>(arr.map((u: any) => [Number(u.id), u]));
      db.medicines = db.medicines.map((m: any) => {
        const u = map.get(Number(m.id));
        if (!u) return m;
        const nextStk = Math.max(0, Number(u.stockPcs) || 0);
        return {
          ...m,
          openingStock: Math.max(0, Number(u.openingStock) || 0),
          openingDate: u.openingDate || m.openingDate || new Date().toISOString().split('T')[0],
          stockPcs: nextStk,
          buyPrice: u.buyPrice !== undefined ? Math.max(0, Number(u.buyPrice) || 0) : m.buyPrice,
          sellPrice: u.sellPrice !== undefined ? Math.max(0, Number(u.sellPrice) || 0) : m.sellPrice,
          expiry: u.expiry || m.expiry,
          batch: u.batch || m.batch,
          isCatalog: nextStk > 0 ? false : m.isCatalog,
        };
      });
      saveDB(db);
      return { ok: true, db };
    }),

    delMed: wrapHandler('del-med', (id: any) => {
      const db = loadDB();
      db.medicines = db.medicines.filter((m: any) => m.id !== id);
      saveDB(db);
      return db;
    }),

    importBdMedicines: wrapHandler('import-bd-medicines', () => {
      const db = loadDB();
      const { added } = seedCatalog(db);
      if (added > 0) saveDB(db);
      return { ok: true, added, total: db.medicines.length, db };
    }),

    saveSale: wrapHandler('save-sale', (sale: any) => {
      const db = loadDB();
      const medMap = new Map<any, any>(db.medicines.map((x: any) => [x.id, x]));
      const visit = Math.max(0, Number(sale.visit) || 0);
      if (sale.id) {
        const idx = db.sales.findIndex((x: any) => x.id === sale.id);
        if (idx === -1) return { ok: false, msg: 'ইনভয়েস পাওয়া যায়নি!' };
        if (db.sales[idx].locked) return { ok: false, msg: 'ভাউচার লক করা আছে! আগে Unlock করুন।' };
        db.sales[idx].items.forEach((i: any) => {
          const m = medMap.get(i.id);
          if (m) m.stockPcs += i.qty;
        });
        let cost = 0;
        sale.items.forEach((i: any) => {
          const m = medMap.get(i.id);
          if (m) {
            m.stockPcs = Math.max(0, m.stockPcs - i.qty);
            cost += (m.buyPrice || 0) * i.qty;
          }
        });
        db.sales[idx] = { ...db.sales[idx], ...sale, visit, date: combineDate(sale.date), totalCost: cost, profit: sale.total - cost };
        saveDB(db);
        return { ok: true, db, invId: sale.id };
      }
      let cost = 0;
      sale.items.forEach((i: any) => {
        const m = medMap.get(i.id);
        if (m) {
          m.stockPcs = Math.max(0, m.stockPcs - i.qty);
          cost += (m.buyPrice || 0) * i.qty;
        }
      });
      let custId = sale.customerId || null;
      let custCode = sale.customerCode || '';
      let prevDue = Number(sale.prevDue);
      if (isNaN(prevDue)) {
        const existingCust = custId ? db.customers.find((c: any) => c.id === custId) : null;
        prevDue = existingCust ? Number(existingCust.due) || 0 : 0;
      }
      if (!custId && sale.due > 0 && sale.customerName && sale.customerName !== 'Walk-in Client') {
        const c = {
          id: nextId(),
          code: nextCode('C', db.customers),
          name: sale.customerName,
          phone: sale.customerPhone || '',
          address: '',
          joinedDate: new Date().toISOString().split('T')[0],
          openingDue: 0,
          due: 0,
        };
        db.customers.push(c);
        custId = c.id;
        custCode = c.code;
      }
      const invId = nextCode('INV', db.sales, 'id');
      db.sales.unshift({
        ...sale,
        visit,
        prevDue,
        id: invId,
        date: combineDate(sale.date),
        profit: sale.total - cost,
        totalCost: cost,
        customerId: custId,
        customerCode: custCode,
        locked: false,
      });
      saveDB(db);
      return { ok: true, db, invId };
    }),

    delSale: wrapHandler('del-sale', (id: any) => {
      const db = loadDB();
      const s = db.sales.find((x: any) => x.id === id);
      if (!s || s.locked) return { ok: false, msg: 'ভাউচার লক করা!' };
      const medMap = new Map<any, any>(db.medicines.map((x: any) => [x.id, x]));
      s.items.forEach((i: any) => {
        const m = medMap.get(i.id);
        if (m) m.stockPcs += i.qty;
      });
      db.sales = db.sales.filter((x: any) => x.id !== id);
      saveDB(db);
      return { ok: true, db };
    }),

    saveCust: wrapHandler('save-cust', (c: any) => {
      const db = loadDB();
      if (c.id) {
        const idx = db.customers.findIndex((x: any) => x.id === c.id);
        if (idx > -1) {
          const old = db.customers[idx];
          const sDue = db.sales.filter((s: any) => s.customerId === old.id).reduce((a: number, s: any) => a + (s.due || 0), 0);
          const paid = db.dueHistory.filter((h: any) => h.customerId === old.id).reduce((a: number, h: any) => a + (h.amount || 0), 0);
          const ret = db.salesReturns
            .filter((r: any) => r.customerId === old.id && r.refundMode === 'AdjustDue')
            .reduce((a: number, r: any) => a + (r.amount || 0), 0);
          const jd = String(c.joinedDate || '').trim() || old.joinedDate || new Date().toISOString().split('T')[0];
          db.customers[idx] = { ...old, name: c.name, phone: c.phone, address: c.address, joinedDate: jd, openingDue: Math.max(0, c.due - sDue + paid + ret) };
        }
      } else {
        db.customers.push({
          id: nextId(),
          code: nextCode('C', db.customers),
          name: c.name,
          phone: c.phone,
          address: c.address,
          joinedDate: String(c.joinedDate || '').trim() || new Date().toISOString().split('T')[0],
          openingDue: c.due,
          due: c.due,
        });
      }
      saveDB(db);
      return db;
    }),

    delCust: wrapHandler('del-cust', (id: any) => {
      const db = loadDB();
      db.customers = db.customers.filter((c: any) => c.id !== id);
      saveDB(db);
      return db;
    }),

    saveReceipt: wrapHandler('save-receipt', (d: any) => {
      const db = loadDB();
      const c = db.customers.find((x: any) => x.id === d.customerId);
      if (!c) return { ok: false, msg: 'কাস্টমার সিলেক্ট করুন!' };
      if (d.id) {
        const r = db.dueHistory.find((x: any) => x.id === d.id);
        if (!r || r.locked) return { ok: false, msg: 'ভাউচার লক করা!' };
        Object.assign(r, { customerId: c.id, customerCode: c.code, customerName: c.name, phone: c.phone || '', amount: d.amount, method: d.method, note: d.note, date: combineDate(d.date) });
        saveDB(db);
        return { ok: true, db, receipt: r };
      }
      const receipt = {
        id: nextId(),
        receiptNo: nextCode('MR', db.dueHistory, 'receiptNo'),
        date: combineDate(d.date),
        customerId: c.id,
        customerCode: c.code,
        customerName: c.name,
        phone: c.phone || '',
        prevDue: c.due,
        amount: d.amount,
        remainingDue: Math.max(0, c.due - d.amount),
        method: d.method || 'Cash',
        note: d.note || '',
        locked: false,
      };
      db.dueHistory.unshift(receipt);
      saveDB(db);
      return { ok: true, db, receipt };
    }),

    delReceipt: wrapHandler('del-receipt', (id: any) => {
      const db = loadDB();
      const r = db.dueHistory.find((x: any) => x.id === id);
      if (!r || r.locked) return { ok: false, msg: 'ভাউচার লক করা!' };
      db.dueHistory = db.dueHistory.filter((x: any) => x.id !== id);
      saveDB(db);
      return { ok: true, db };
    }),

    saveSup: wrapHandler('save-sup', (s: any) => {
      const db = loadDB();
      if (s.id) {
        const idx = db.suppliers.findIndex((x: any) => x.id === s.id);
        if (idx > -1) {
          const old = db.suppliers[idx];
          const pDue = db.purchases.filter((p: any) => p.supplierId === old.id).reduce((a: number, p: any) => a + (p.due || 0), 0);
          const paid = db.supplierPayments.filter((p: any) => p.supplierId === old.id).reduce((a: number, p: any) => a + (p.amount || 0), 0);
          const ret = db.purchaseReturns
            .filter((r: any) => r.supplierId === old.id && r.refundMode === 'AdjustDue')
            .reduce((a: number, r: any) => a + (r.amount || 0), 0);
          const jd = String(s.joinedDate || '').trim() || old.joinedDate || new Date().toISOString().split('T')[0];
          db.suppliers[idx] = {
            ...old,
            name: s.name,
            company: s.company,
            phone: s.phone,
            address: String(s.address || '').trim(),
            joinedDate: jd,
            openingDue: Math.max(0, (s.due || 0) - pDue + paid + ret),
          };
        }
      } else {
        db.suppliers.push({
          id: nextId(),
          code: nextCode('S', db.suppliers),
          openingDue: s.due || 0,
          due: s.due || 0,
          name: s.name,
          company: s.company,
          phone: s.phone,
          address: String(s.address || '').trim(),
          joinedDate: String(s.joinedDate || '').trim() || new Date().toISOString().split('T')[0],
        });
      }
      saveDB(db);
      return db;
    }),

    delSup: wrapHandler('del-sup', (id: any) => {
      const db = loadDB();
      db.suppliers = db.suppliers.filter((s: any) => s.id !== id);
      saveDB(db);
      return db;
    }),

    savePurchase: wrapHandler('save-purchase', (pur: any) => {
      const db = loadDB();
      const sup = db.suppliers.find((x: any) => x.id === pur.supplierId);
      if (!sup) return { ok: false, msg: 'সাপ্লায়ার সিলেক্ট করুন!' };
      const medMap = new Map<any, any>(db.medicines.map((x: any) => [x.id, x]));
      if (pur.id) {
        const idx = db.purchases.findIndex((x: any) => x.id === pur.id);
        if (idx === -1) return { ok: false, msg: 'পাওয়া যায়নি!' };
        if (db.purchases[idx].locked) return { ok: false, msg: 'ভাউচার লক করা!' };
        db.purchases[idx].items.forEach((i: any) => {
          const m = medMap.get(i.id);
          if (m) m.stockPcs = Math.max(0, m.stockPcs - i.qty);
        });
        pur.items.forEach((i: any) => {
          const m = medMap.get(i.id);
          if (m) {
            m.stockPcs += i.qty;
            m.isCatalog = false;
            const effBuy = Number(((Number(i.price) || 0) * (1 - Math.min(100, Math.max(0, Number(i.discPct) || 0)) / 100)).toFixed(2));
            if (effBuy > 0) m.buyPrice = effBuy;
            if (i.expiry) m.expiry = i.expiry;
            if (i.batch) m.batch = i.batch;
            if (i.barcode) m.barcode = i.barcode;
          }
        });
        db.purchases[idx] = { ...db.purchases[idx], ...pur, supplierName: sup.name, supplierCode: sup.code, date: combineDate(pur.date) };
        saveDB(db);
        return { ok: true, db, voucherNo: db.purchases[idx].voucherNo };
      }
      const prevDue = pur.prevDue !== undefined ? Number(pur.prevDue) || 0 : Number(sup.due) || 0;
      pur.items.forEach((i: any) => {
        const m = medMap.get(i.id);
        if (m) {
          m.stockPcs += i.qty;
          m.isCatalog = false;
          const effBuy = Number(((Number(i.price) || 0) * (1 - Math.min(100, Math.max(0, Number(i.discPct) || 0)) / 100)).toFixed(2));
          if (effBuy > 0) m.buyPrice = effBuy;
          if (i.expiry) m.expiry = i.expiry;
          if (i.batch) m.batch = i.batch;
          if (i.barcode) m.barcode = i.barcode;
        }
      });
      const voucherNo = nextCode('PUR', db.purchases, 'voucherNo');
      db.purchases.unshift({ ...pur, prevDue, id: nextId(), voucherNo, supplierName: sup.name, supplierCode: sup.code, date: combineDate(pur.date), locked: false });
      if (pur.poId) {
        const po = (db.purchaseOrders || []).find((x: any) => x.id === Number(pur.poId));
        if (po) po.status = 'Received';
      }
      saveDB(db);
      return { ok: true, db, voucherNo };
    }),

    delPurchase: wrapHandler('del-purchase', (id: any) => {
      const db = loadDB();
      const p = db.purchases.find((x: any) => x.id === id);
      if (!p || p.locked) return { ok: false, msg: 'ভাউচার লক করা!' };
      const medMap = new Map<any, any>(db.medicines.map((x: any) => [x.id, x]));
      p.items.forEach((i: any) => {
        const m = medMap.get(i.id);
        if (m) m.stockPcs = Math.max(0, m.stockPcs - i.qty);
      });
      db.purchases = db.purchases.filter((x: any) => x.id !== id);
      saveDB(db);
      return { ok: true, db };
    }),

    savePo: wrapHandler('save-po', (po: any) => {
      const db = loadDB();
      const sup = db.suppliers.find((x: any) => x.id === Number(po?.supplierId));
      if (!sup) return { ok: false, msg: 'সাপ্লায়ার সিলেক্ট করুন!' };
      const items = Array.isArray(po?.items) ? po.items : [];
      if (!items.length) return { ok: false, msg: 'অর্ডারে অন্তত একটি ওষুধ যোগ করুন!' };
      const validStatuses = ['Pending', 'Sent', 'Received', 'Cancelled'];
      const status = validStatuses.includes(po?.status) ? po.status : 'Pending';
      if (po?.id) {
        const idx = (db.purchaseOrders || []).findIndex((x: any) => x.id === Number(po.id));
        if (idx === -1) return { ok: false, msg: 'Purchase Order পাওয়া যায়নি!' };
        if (db.purchaseOrders[idx].locked) return { ok: false, msg: 'ভাউচার লক করা!' };
        db.purchaseOrders[idx] = {
          ...db.purchaseOrders[idx],
          supplierId: sup.id,
          supplierCode: sup.code,
          supplierName: sup.name,
          supplierPhone: sup.phone || '',
          items,
          discount: Number(po.discount) || 0,
          total: Number(po.total) || 0,
          expectedDate: String(po.expectedDate || '').trim(),
          note: String(po.note || '').trim(),
          status,
          date: combineDate(po.date),
        };
        saveDB(db);
        return { ok: true, db, po: db.purchaseOrders[idx] };
      }
      const poNo = nextCode('PO', db.purchaseOrders, 'poNo');
      const created = {
        id: nextId(),
        poNo,
        date: combineDate(po?.date),
        expectedDate: String(po?.expectedDate || '').trim(),
        supplierId: sup.id,
        supplierCode: sup.code,
        supplierName: sup.name,
        supplierPhone: sup.phone || '',
        items,
        discount: Number(po?.discount) || 0,
        total: Number(po?.total) || 0,
        note: String(po?.note || '').trim(),
        status,
        locked: false,
      };
      db.purchaseOrders.unshift(created);
      saveDB(db);
      return { ok: true, db, po: created };
    }),

    setPoStatus: wrapHandler('set-po-status', ({ id, status }: any) => {
      const db = loadDB();
      const po = (db.purchaseOrders || []).find((x: any) => x.id === Number(id));
      if (!po) return { ok: false, msg: 'Purchase Order পাওয়া যায়নি!' };
      if (po.locked) return { ok: false, msg: 'ভাউচার লক করা!' };
      const validStatuses = ['Pending', 'Sent', 'Received', 'Cancelled'];
      if (!validStatuses.includes(status)) return { ok: false, msg: 'ভুল স্ট্যাটাস!' };
      po.status = status;
      saveDB(db);
      return { ok: true, db, po };
    }),

    delPo: wrapHandler('del-po', (id: any) => {
      const db = loadDB();
      const po = (db.purchaseOrders || []).find((x: any) => x.id === Number(id));
      if (!po || po.locked) return { ok: false, msg: 'ভাউচার লক করা!' };
      db.purchaseOrders = db.purchaseOrders.filter((x: any) => x.id !== Number(id));
      saveDB(db);
      return { ok: true, db };
    }),

    saveSupPay: wrapHandler('save-sup-pay', (d: any) => {
      const db = loadDB();
      const s = db.suppliers.find((x: any) => x.id === d.supplierId);
      if (!s) return { ok: false, msg: 'সাপ্লায়ার সিলেক্ট করুন!' };
      if (d.id) {
        const p = db.supplierPayments.find((x: any) => x.id === d.id);
        if (!p || p.locked) return { ok: false, msg: 'ভাউচার লক করা!' };
        Object.assign(p, { supplierId: s.id, supplierCode: s.code, supplierName: s.name, amount: d.amount, account: d.account || 'Cash', note: d.note || '', date: combineDate(d.date) });
        saveDB(db);
        return { ok: true, db };
      }
      const voucherNo = nextCode('SP', db.supplierPayments, 'voucherNo');
      db.supplierPayments.unshift({ id: nextId(), voucherNo, supplierId: s.id, supplierCode: s.code, supplierName: s.name, amount: d.amount, account: d.account || 'Cash', note: d.note || '', date: combineDate(d.date), locked: false });
      saveDB(db);
      return { ok: true, db };
    }),

    delSupPay: wrapHandler('del-sup-pay', (id: any) => {
      const db = loadDB();
      const p = db.supplierPayments.find((x: any) => x.id === id);
      if (!p || p.locked) return { ok: false, msg: 'ভাউচার লক করা!' };
      db.supplierPayments = db.supplierPayments.filter((x: any) => x.id !== id);
      saveDB(db);
      return { ok: true, db };
    }),

    saveReturn: wrapHandler('save-return', (d: any) => {
      const db = loadDB();
      const m = db.medicines.find((x: any) => x.id === d.medId);
      if (!m) return { ok: false, msg: 'ওষুধ সিলেক্ট করুন!' };
      if (d.type === 'sales') {
        if (d.id) {
          const r = db.salesReturns.find((x: any) => x.id === d.id);
          if (!r || r.locked) return { ok: false, msg: 'ভাউচার লক করা!' };
          const oldM = db.medicines.find((x: any) => x.id === r.medId);
          if (oldM) oldM.stockPcs = Math.max(0, oldM.stockPcs - r.qty);
          m.stockPcs += d.qty;
          m.isCatalog = false;
          Object.assign(r, { invoiceId: d.invoiceId || '', customerId: d.customerId || null, medId: m.id, medName: m.name, brand: m.brand || '', generic: m.generic || '', qty: d.qty, amount: d.amount, refundMode: d.refundMode, account: d.account || 'Cash', date: combineDate(d.date) });
          saveDB(db);
          return { ok: true, db };
        }
        m.stockPcs += d.qty;
        m.isCatalog = false;
        db.salesReturns.unshift({ id: nextId(), voucherNo: nextCode('SR', db.salesReturns, 'voucherNo'), date: combineDate(d.date), invoiceId: d.invoiceId || '', customerId: d.customerId || null, medId: m.id, medName: m.name, brand: m.brand || '', generic: m.generic || '', qty: d.qty, amount: d.amount, refundMode: d.refundMode, account: d.account || 'Cash', locked: false });
        saveDB(db);
        return { ok: true, db };
      } else {
        const s = db.suppliers.find((x: any) => x.id === d.supplierId);
        if (!s) return { ok: false, msg: 'সাপ্লায়ার সিলেক্ট করুন!' };
        if (d.id) {
          const r = db.purchaseReturns.find((x: any) => x.id === d.id);
          if (!r || r.locked) return { ok: false, msg: 'ভাউচার লক করা!' };
          const oldM = db.medicines.find((x: any) => x.id === r.medId);
          if (oldM) oldM.stockPcs += r.qty;
          m.stockPcs = Math.max(0, m.stockPcs - d.qty);
          Object.assign(r, { supplierId: s.id, supplierName: s.name, medId: m.id, medName: m.name, brand: m.brand || '', generic: m.generic || '', qty: d.qty, amount: d.amount, refundMode: d.refundMode, account: d.account || 'Cash', date: combineDate(d.date) });
          saveDB(db);
          return { ok: true, db };
        }
        m.stockPcs = Math.max(0, m.stockPcs - d.qty);
        db.purchaseReturns.unshift({ id: nextId(), voucherNo: nextCode('PR', db.purchaseReturns, 'voucherNo'), date: combineDate(d.date), supplierId: s.id, supplierName: s.name, medId: m.id, medName: m.name, brand: m.brand || '', generic: m.generic || '', qty: d.qty, amount: d.amount, refundMode: d.refundMode, account: d.account || 'Cash', locked: false });
        saveDB(db);
        return { ok: true, db };
      }
    }),

    delReturn: wrapHandler('del-return', ({ type, id }: any) => {
      const db = loadDB();
      if (type === 'sales') {
        const r = db.salesReturns.find((x: any) => x.id === id);
        if (!r || r.locked) return { ok: false, msg: 'ভাউচার লক করা!' };
        const m = db.medicines.find((x: any) => x.id === r.medId);
        if (m) m.stockPcs = Math.max(0, m.stockPcs - r.qty);
        db.salesReturns = db.salesReturns.filter((x: any) => x.id !== id);
      } else {
        const r = db.purchaseReturns.find((x: any) => x.id === id);
        if (!r || r.locked) return { ok: false, msg: 'ভাউচার লক করা!' };
        const m = db.medicines.find((x: any) => x.id === r.medId);
        if (m) m.stockPcs += r.qty;
        db.purchaseReturns = db.purchaseReturns.filter((x: any) => x.id !== id);
      }
      saveDB(db);
      return { ok: true, db };
    }),

    saveTx: wrapHandler('save-tx', (d: any) => {
      const db = loadDB();
      const col = d.col;
      if (!['expenses', 'incomes', 'transfers'].includes(col)) return { ok: false, msg: 'ভুল ক্যাটাগরি!' };
      const pre = col === 'expenses' ? 'EXP' : col === 'incomes' ? 'INC' : 'TR';
      if (d.id) {
        const it = db[col].find((x: any) => x.id === d.id);
        if (!it || it.locked) return { ok: false, msg: 'ভাউচার লক করা!' };
        Object.assign(it, { ...d, date: combineDate(d.date) });
        delete it.col;
        saveDB(db);
        return { ok: true, db };
      }
      const entry = { ...d, id: nextId(), voucherNo: nextCode(pre, db[col], 'voucherNo'), date: combineDate(d.date), locked: false };
      delete entry.col;
      db[col].unshift(entry);
      saveDB(db);
      return { ok: true, db };
    }),

    delTx: wrapHandler('del-tx', ({ col, id }: any) => {
      const db = loadDB();
      const it = db[col]?.find((x: any) => x.id === id);
      if (!it || it.locked) return { ok: false, msg: 'ভাউচার লক করা!' };
      db[col] = db[col].filter((x: any) => x.id !== id);
      saveDB(db);
      return { ok: true, db };
    }),

    saveOwnerTx: wrapHandler('save-owner-tx', (d: any) => {
      const db = loadDB();
      if (d.id) {
        const it = db.ownerLedger.find((x: any) => x.id === d.id);
        if (!it || it.locked) return { ok: false, msg: 'ভাউচার লক করা!' };
        Object.assign(it, {
          type: d.type === 'out' ? 'out' : 'in',
          title: String(d.title || '').trim(),
          amount: Number(d.amount) || 0,
          account: d.account || 'Cash',
          note: String(d.note || '').trim(),
          date: combineDate(d.date),
        });
        saveDB(db);
        return { ok: true, db };
      }
      db.ownerLedger.unshift({
        id: nextId(),
        voucherNo: nextCode('OWN', db.ownerLedger, 'voucherNo'),
        type: d.type === 'out' ? 'out' : 'in',
        title: String(d.title || '').trim(),
        amount: Number(d.amount) || 0,
        account: d.account || 'Cash',
        note: String(d.note || '').trim(),
        date: combineDate(d.date),
        locked: false,
      });
      saveDB(db);
      return { ok: true, db };
    }),

    delOwnerTx: wrapHandler('del-owner-tx', (id: any) => {
      const db = loadDB();
      const it = db.ownerLedger.find((x: any) => x.id === id);
      if (!it || it.locked) return { ok: false, msg: 'ভাউচার লক করা!' };
      db.ownerLedger = db.ownerLedger.filter((x: any) => x.id !== id);
      saveDB(db);
      return { ok: true, db };
    }),

    savePrescription: wrapHandler('save-prescription', (rx: any) => {
      const db = loadDB();
      const docName = String(rx?.doctorName || '').trim() || 'Dr. S. Rahman';
      const docDeg = String(rx?.doctorDegree || '').trim();
      db.doctorInfo = { name: docName, degree: docDeg };
      if (rx?.id) {
        const idx = db.prescriptions.findIndex((x: any) => x.id === rx.id);
        if (idx > -1) {
          db.prescriptions[idx] = { ...db.prescriptions[idx], ...rx, doctorName: docName, doctorDegree: docDeg, date: combineDate(rx.date) };
          saveDB(db);
          return { ok: true, db, rx: db.prescriptions[idx] };
        }
      }
      const rxId = nextCode('RX', db.prescriptions, 'id');
      const entry = {
        ...rx,
        id: rxId,
        doctorName: docName,
        doctorDegree: docDeg,
        date: combineDate(rx?.date),
        items: Array.isArray(rx?.items) ? rx.items : [],
        locked: false,
      };
      db.prescriptions.unshift(entry);
      saveDB(db);
      return { ok: true, db, rx: entry };
    }),

    delPrescription: wrapHandler('del-prescription', (id: any) => {
      const db = loadDB();
      db.prescriptions = db.prescriptions.filter((x: any) => x.id !== id);
      saveDB(db);
      return { ok: true, db };
    }),

    saveEmployee: wrapHandler('save-employee', (emp: any) => {
      const db = loadDB();
      const name = String(emp?.name || '').trim();
      if (!name) return { ok: false, msg: 'কর্মচারীর নাম দিন!' };
      const docs = Array.isArray(emp?.documents) ? emp.documents : [];
      if (emp?.id) {
        const idx = db.employees.findIndex((x: any) => x.id === emp.id);
        if (idx > -1) {
          db.employees[idx] = {
            ...db.employees[idx],
            name,
            designation: String(emp.designation || 'Staff').trim(),
            phone: String(emp.phone || '').trim(),
            address: String(emp.address || '').trim(),
            joiningDate: String(emp.joiningDate || db.employees[idx].joiningDate || new Date().toISOString().split('T')[0]),
            monthlySalary: Math.max(0, Number(emp.monthlySalary) || 0),
            workingDays: Math.max(1, Number(emp.workingDays) || 30),
            photo: String(emp.photo || ''),
            documents: docs,
            status: emp.status === 'Inactive' ? 'Inactive' : 'Active',
            note: String(emp.note || '').trim(),
          };
          saveDB(db);
          return { ok: true, db, employee: db.employees[idx] };
        }
      }
      const created = {
        id: nextId(),
        code: emp?.code || nextCode('EMP', db.employees),
        name,
        designation: String(emp?.designation || 'Staff').trim(),
        phone: String(emp?.phone || '').trim(),
        address: String(emp?.address || '').trim(),
        joiningDate: String(emp?.joiningDate || new Date().toISOString().split('T')[0]),
        monthlySalary: Math.max(0, Number(emp?.monthlySalary) || 0),
        workingDays: Math.max(1, Number(emp?.workingDays) || 30),
        photo: String(emp?.photo || ''),
        documents: docs,
        status: emp?.status === 'Inactive' ? 'Inactive' : 'Active',
        note: String(emp?.note || '').trim(),
      };
      db.employees.unshift(created);
      saveDB(db);
      return { ok: true, db, employee: created };
    }),

    delEmployee: wrapHandler('del-employee', (id: any) => {
      const db = loadDB();
      db.employees = db.employees.filter((x: any) => x.id !== id);
      saveDB(db);
      return { ok: true, db };
    }),

    saveSalary: wrapHandler('save-salary', (d: any) => {
      const db = loadDB();
      const emp = db.employees.find((x: any) => x.id === Number(d?.employeeId));
      if (!emp) return { ok: false, msg: 'কর্মচারী সিলেক্ট করুন!' };
      const month = String(d?.month || new Date().toISOString().slice(0, 7));
      const method = String(d?.method || 'Cash');
      const isoDate = combineDate(d?.date);
      const note = String(d?.note || '').trim();
      const addPay = Math.max(0, Number(d?.payAmount) || 0);

      if (d?.id) {
        const rec = db.salaryRecords.find((x: any) => x.id === Number(d.id));
        if (!rec) return { ok: false, msg: 'স্যালারি রেকর্ড পাওয়া যায়নি!' };
        if (rec.locked) return { ok: false, msg: 'স্যালারি ভাউচার লক করা আছে!' };
        const nextPaid = Number(((Number(rec.paidAmount) || 0) + addPay).toFixed(2));
        const nextDue = Math.max(0, Number(((Number(rec.netSalary) || 0) - nextPaid).toFixed(2)));
        rec.paidAmount = nextPaid;
        rec.dueAmount = nextDue;
        rec.method = method;
        if (note) rec.note = note;

        if (addPay > 0) {
          db.expenses.unshift({
            id: nextId(),
            voucherNo: nextCode('EXP', db.expenses, 'voucherNo'),
            date: isoDate,
            title: `Staff Salary: ${emp.name} (${rec.month})`,
            category: 'Staff Salary',
            amount: addPay,
            account: method,
            note: `Auto Expense (${rec.voucherNo})${note ? ' - ' + note : ''}`,
            salaryId: rec.id,
            locked: false,
          });
        }
        saveDB(db);
        return { ok: true, db, salary: rec };
      }

      const base = Number(emp.monthlySalary) || 0;
      const wd = Math.max(1, Number(d?.workingDays) || Number(emp.workingDays) || 30);
      const att = Math.max(0, Number(d?.attendanceDays) || 0);
      const bonus = Math.max(0, Number(d?.bonus) || 0);
      const deduction = Math.max(0, Number(d?.deduction) || 0);
      const earnedSalary = Math.round((base / wd) * att);
      const netSalary = Math.max(0, earnedSalary + bonus - deduction);
      const paidAmount = Math.min(netSalary, addPay);
      const dueAmount = Math.max(0, Number((netSalary - paidAmount).toFixed(2)));
      const salId = nextId();
      const voucherNo = nextCode('SAL', db.salaryRecords, 'voucherNo');

      const rec = {
        id: salId,
        voucherNo,
        date: isoDate,
        month,
        employeeId: emp.id,
        employeeCode: emp.code,
        employeeName: emp.name,
        designation: emp.designation || 'Staff',
        monthlySalary: base,
        workingDays: wd,
        attendanceDays: att,
        earnedSalary,
        bonus,
        deduction,
        netSalary,
        paidAmount,
        dueAmount,
        method,
        note,
        locked: false,
      };
      db.salaryRecords.unshift(rec);

      if (paidAmount > 0) {
        db.expenses.unshift({
          id: nextId(),
          voucherNo: nextCode('EXP', db.expenses, 'voucherNo'),
          date: isoDate,
          title: `Staff Salary: ${emp.name} (${month})`,
          category: 'Staff Salary',
          amount: paidAmount,
          account: method,
          note: `Auto Expense from Hazira ${att}/${wd}d (${voucherNo})${note ? ' - ' + note : ''}`,
          salaryId: salId,
          locked: false,
        });
      }

      saveDB(db);
      return { ok: true, db, salary: rec };
    }),

    delSalary: wrapHandler('del-salary', (id: any) => {
      const db = loadDB();
      const rec = db.salaryRecords.find((x: any) => x.id === Number(id));
      if (!rec) return { ok: false, msg: 'পাওয়া যায়নি!' };
      if (rec.locked) return { ok: false, msg: 'ভাউচার লক করা আছে!' };
      db.salaryRecords = db.salaryRecords.filter((x: any) => x.id !== Number(id));
      db.expenses = db.expenses.filter((ex: any) => ex.salaryId !== Number(id) || ex.locked);
      saveDB(db);
      return { ok: true, db };
    }),

    backupDB: wrapHandler('backup-db', async () => {
      const outDb = buildCompactBackupData(loadDB());
      const jsonText = JSON.stringify(outDb, null, 2);
      const filename = `pharmacare-backup-${new Date().toISOString().split('T')[0]}.json`;

      if (Capacitor.isNativePlatform()) {
        let savedPath = '';
        try {
          const docRes = await Filesystem.writeFile({
            path: `PharmaCare_Backups/${filename}`,
            data: jsonText,
            directory: Directory.Documents,
            encoding: Encoding.UTF8,
            recursive: true,
          });
          savedPath = docRes.uri;
        } catch {}

        try {
          const cacheRes = await Filesystem.writeFile({
            path: filename,
            data: jsonText,
            directory: Directory.Cache,
            encoding: Encoding.UTF8,
          });
          await Share.share({
            title: 'PharmaCare Pro Backup',
            text: `PharmaCare Offline Backup (${filename})`,
            url: cacheRes.uri,
            dialogTitle: 'Save or Share Backup (.json)',
          });
          if (!savedPath) savedPath = cacheRes.uri;
        } catch {}

        return { ok: true, filePath: savedPath || `Documents/PharmaCare_Backups/${filename}` };
      }

      const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      return { ok: true, filePath: `Downloads/${filename}` };
    }),

    restoreDB: wrapHandler('restore-db', async () => {
      return new Promise((resolve) => {
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = '.json,application/json';
        inp.onchange = () => {
          const f = inp.files && inp.files[0];
          if (!f) return resolve({ ok: false });
          const rd = new FileReader();
          rd.onload = async (ev) => {
            try {
              const parsedCheck = extractValidShopBackup(String(ev.target?.result || ''));
              if (!parsedCheck.ok) return resolve({ ok: false, msg: parsedCheck.msg });
              const raw = parsedCheck.raw;
              const current = loadDB();
              if (!Array.isArray(raw.users) || !raw.users.length) raw.users = current.users;
              if (!raw.shopInfo || typeof raw.shopInfo !== 'object') raw.shopInfo = current.shopInfo;
              const db = normalizeDB(raw);
              applyLicensedName(db);
              seedCatalog(db);
              saveDB(db, { forceBak: true, forceFlush: true });
              await _WRITE_QUEUE;
              db.userSummaries = (db.users || []).map((u: any) => ({ id: u.id, name: u.name, username: u.username, role: u.role }));
              resolve({ ok: true, db, stats: getBackupStats(db), filePath: f.name });
            } catch (err: any) {
              resolve({ ok: false, msg: 'ফাইলটি পড়া যাচ্ছে না! (' + (err?.message || err) + ')' });
            }
          };
          rd.readAsText(f);
        };
        inp.addEventListener('cancel', () => resolve({ ok: false }));
        inp.click();
      });
    }),

    resetDB: wrapHandler('reset-db', async () => {
      const cur = loadDB();
      try {
        await idbSet('pre_reset_backup', buildCompactBackupData(cur));
      } catch {}
      const fresh = normalizeDB({ users: cur.users, shopInfo: cur.shopInfo, doctorInfo: cur.doctorInfo });
      seedCatalog(fresh);
      _PC_SUPPRESS_AUTO_BACKUP = true;
      try {
        saveDB(fresh, { forceBak: true, forceFlush: true });
        await _WRITE_QUEUE;
      } finally {
        _PC_SUPPRESS_AUTO_BACKUP = false;
      }
      fresh.userSummaries = (fresh.users || []).map((u: any) => ({ id: u.id, name: u.name, username: u.username, role: u.role }));
      return { ok: true, db: fresh, preResetBackupPath: 'Local Device Safety Snapshot' };
    }),

    openExternal: wrapHandler('open-external', async (payload: any) => {
      if (payload && typeof payload === 'object' && payload.action) {
        if (payload.action === 'get-auto-backup-config') {
          return { ok: true, config: _AUTO_BACKUP_CFG };
        }
        if (payload.action === 'save-auto-backup-config') {
          _AUTO_BACKUP_CFG = {
            ..._AUTO_BACKUP_CFG,
            enabled: payload.enabled !== undefined ? !!payload.enabled : _AUTO_BACKUP_CFG.enabled,
            intervalMin: payload.intervalMin !== undefined ? Number(payload.intervalMin) : _AUTO_BACKUP_CFG.intervalMin,
          };
          await idbSet('auto_backup_cfg', _AUTO_BACKUP_CFG);
          return { ok: true, config: _AUTO_BACKUP_CFG };
        }
        if (payload.action === 'create-auto-backup-folder' || payload.action === 'pick-auto-backup-folder') {
          _AUTO_BACKUP_CFG.enabled = true;
          _AUTO_BACKUP_CFG.lastBackupAt = new Date().toISOString();
          await idbSet('auto_latest_backup', buildCompactBackupData(loadDB()));
          await idbSet('auto_backup_cfg', _AUTO_BACKUP_CFG);
          return { ok: true, config: _AUTO_BACKUP_CFG, folderPath: _AUTO_BACKUP_CFG.folderPath };
        }
        if (payload.action === 'run-auto-backup-now') {
          return window.api.backupDB();
        }
        if (payload.action === 'open-auto-backup-folder') {
          return { ok: true, folderPath: _AUTO_BACKUP_CFG.folderPath };
        }
      }

      const rawUrl = typeof payload === 'string' ? payload : String(payload?.url || '');
      if (!rawUrl.trim()) return false;
      if (/^mailto:/i.test(rawUrl.trim())) {
        location.href = rawUrl.trim();
        return true;
      }
      if (/^https?:\/\//i.test(rawUrl.trim())) {
        window.open(rawUrl.trim(), '_blank');
        return { ok: true, launched: 'default' };
      }
      return false;
    }),

    getRemoteInfo: () =>
      Promise.resolve({
        port: 4545,
        running: false,
        autoStart: false,
        lanUrls: [],
        tailscaleUrls: [],
        mobileUrl: '',
        mobileRunning: false,
        mobileErr: '',
        mobileAutoStart: false,
        primaryShareUrl: '',
        hasDefaultAdmin: false,
      }),
    toggleRemoteServer: () => window.api.getRemoteInfo(),
    setRemoteAuto: () => window.api.getRemoteInfo(),
    toggleMobileTunnel: () => window.api.getRemoteInfo(),
    setMobileAuto: () => window.api.getRemoteInfo(),
  };
}
