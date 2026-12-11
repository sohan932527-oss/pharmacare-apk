let DB = {}, USERS = [], USER = null, POS_MODE = 'sale', CART = [], SEL_MED = null, SR_CUST_ID = null;
let SHOP = { shop: '', exp: '' }, MACHINE_ID = '', SHOP_LOGO_DRAFT = '';
let IS_REMOTE = false, MAX_USERS = 0, LICENSE_INFO = {}, LICENSE_FEATURES = null;

const SIDEBAR_THEME_PRESETS = [
  { id: 'slate', label: 'Midnight Slate', bg: '#0f172a', accent: '#2dd4bf' },
  { id: 'teal', label: 'Deep Teal', bg: '#134e4a', accent: '#5eead4' },
  { id: 'navy', label: 'Ocean Navy', bg: '#172554', accent: '#93c5fd' },
  { id: 'forest', label: 'Forest Pine', bg: '#14532d', accent: '#86efac' },
  { id: 'indigo', label: 'Royal Indigo', bg: '#1e1b4b', accent: '#a5b4fc' },
  { id: 'plum', label: 'Plum Dusk', bg: '#3b0764', accent: '#d8b4fe' },
  { id: 'espresso', label: 'Warm Espresso', bg: '#292524', accent: '#fdba74' },
  { id: 'mist', label: 'Soft Light Mist', bg: '#f8fafc', accent: '#0f766e' }
];

function hexToRgbTuple(hex) {
  const clean = String(hex || '').replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return [15, 23, 42];
  return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
}

function mixHexColor(hex, targetRgb, weight) {
  const [r, g, b] = hexToRgbTuple(hex);
  const mr = Math.round(r * (1 - weight) + targetRgb[0] * weight);
  const mg = Math.round(g * (1 - weight) + targetRgb[1] * weight);
  const mb = Math.round(b * (1 - weight) + targetRgb[2] * weight);
  return '#' + [mr, mg, mb].map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('');
}

function getSidebarThemeTokens(hexColor) {
  const bg = /^#[0-9a-fA-F]{3,6}$/.test(String(hexColor || '').trim()) ? String(hexColor).trim() : '#0f172a';
  const preset = SIDEBAR_THEME_PRESETS.find(p => p.bg.toLowerCase() === bg.toLowerCase());
  const [r, g, b] = hexToRgbTuple(bg);
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const isLight = luminance > 0.62;
  const accent = preset ? preset.accent : (isLight ? '#0f766e' : '#2dd4bf');
  return {
    bg,
    isLight,
    accent,
    text: isLight ? '#1e293b' : '#e2e8f0',
    muted: isLight ? '#64748b' : '#94a3b8',
    surface: isLight ? mixHexColor(bg, [15, 23, 42], 0.06) : mixHexColor(bg, [255, 255, 255], 0.08),
    activeBg: isLight ? mixHexColor(bg, [15, 118, 110], 0.12) : mixHexColor(bg, [255, 255, 255], 0.14),
    activeText: isLight ? '#0f766e' : '#ffffff',
    border: isLight ? '#cbd5e1' : mixHexColor(bg, [255, 255, 255], 0.15)
  };
}

function applySidebarTheme(hexColor) {
  const tk = getSidebarThemeTokens(hexColor);
  const sb = document.querySelector('.sidebar');
  if (sb) {
    sb.style.setProperty('--sb-bg', tk.bg);
    sb.style.setProperty('--sb-surface', tk.surface);
    sb.style.setProperty('--sb-border', tk.border);
    sb.style.setProperty('--sb-text', tk.text);
    sb.style.setProperty('--sb-muted', tk.muted);
    sb.style.setProperty('--sb-accent', tk.accent);
    sb.style.setProperty('--sb-active-bg', tk.activeBg);
    sb.style.setProperty('--sb-active-text', tk.activeText);
    sb.classList.toggle('sidebar-light', tk.isLight);
  }
  const mob = $('mob-topbar');
  if (mob) {
    mob.style.background = tk.bg;
    mob.style.color = tk.text;
    mob.style.border = '1px solid ' + tk.border;
  }
  if ($('sb-custom-color') && /^#[0-9a-fA-F]{6}$/.test(tk.bg)) $('sb-custom-color').value = tk.bg;
  if ($('sp-sb-custom-color') && /^#[0-9a-fA-F]{6}$/.test(tk.bg)) $('sp-sb-custom-color').value = tk.bg;
  document.querySelectorAll('.sb-swatch').forEach(el => {
    el.classList.toggle('active', (el.getAttribute('data-sb-color') || '').toLowerCase() === tk.bg.toLowerCase());
  });
}

function renderSidebarColorControls() {
  const targets = ['sb-color-swatches', 'sp-sb-color-swatches'];
  const current = (DB && DB.shopInfo && DB.shopInfo.sidebarColor) || localStorage.getItem('pc_sidebar_color') || '#0f172a';
  targets.forEach(tid => {
    const wrap = $(tid);
    if (!wrap) return;
    wrap.innerHTML = SIDEBAR_THEME_PRESETS.map(p =>
      '<button type="button" class="sb-swatch" data-sb-color="' + p.bg + '" title="' + p.label + '" onclick="setSidebarColor(\'' + p.bg + '\')" style="background:' + p.bg + '"><span style="background:' + p.accent + '"></span></button>'
    ).join('');
  });
  applySidebarTheme(current);
}

async function setSidebarColor(hexColor, persistToDb = true) {
  const clean = /^#[0-9a-fA-F]{3,6}$/.test(String(hexColor || '').trim()) ? String(hexColor).trim() : '#0f172a';
  try { localStorage.setItem('pc_sidebar_color', clean); } catch {}
  applySidebarTheme(clean);
  if (DB && DB.shopInfo) DB.shopInfo.sidebarColor = clean;
  if (persistToDb && USER && hasPerm('shop_settings') && window.api && typeof window.api.saveShopInfo === 'function') {
    try {
      const r = await window.api.saveShopInfo({ sidebarColor: clean });
      if (r && r.ok && r.db) DB = r.db;
    } catch {}
  }
}
let MINIMIZED_MODALS = new Set(), TOP_MODAL_Z = 120;

const $ = id => document.getElementById(id);

let _appDlgResolve = null, _appDlgLastFocus = null;
function _closeAppDialog(res) {
  const modal = $("app-dialog-modal");
  if (modal) modal.style.display = "none";
  const fn = _appDlgResolve;
  _appDlgResolve = null;
  const last = _appDlgLastFocus;
  _appDlgLastFocus = null;
  try { window.focus(); } catch {}
  requestAnimationFrame(() => {
    try {
      if (last && last.isConnected && last.offsetParent !== null && typeof last.focus === "function") {
        last.focus();
      } else if ($("pos-modal") && $("pos-modal").style.display === "flex" && $("pm-q")) {
        $("pm-q").focus();
      }
    } catch {}
  });
  if (fn) fn(res);
}
function showAppAlert(msg, title = "Notice") {
  const modal = $("app-dialog-modal");
  if (!modal) return Promise.resolve();
  _appDlgLastFocus = document.activeElement;
  if ($("app-dlg-title")) $("app-dlg-title").innerText = title || "Notice";
  if ($("app-dlg-msg")) $("app-dlg-msg").innerText = String(msg ?? "");
  if ($("app-dlg-cancel")) $("app-dlg-cancel").style.display = "none";
  if ($("app-dlg-ok")) {
    $("app-dlg-ok").innerText = "OK";
    $("app-dlg-ok").onclick = () => _closeAppDialog(true);
  }
  modal.style.zIndex = 9999;
  modal.style.display = "flex";
  return new Promise(resolve => {
    _appDlgResolve = resolve;
    requestAnimationFrame(() => { try { window.focus(); $("app-dlg-ok")?.focus(); } catch {} });
  });
}
function appConfirm(msg, title = "Confirm") {
  const modal = $("app-dialog-modal");
  if (!modal) return Promise.resolve(true);
  _appDlgLastFocus = document.activeElement;
  if ($("app-dlg-title")) $("app-dlg-title").innerText = title || "Confirm";
  if ($("app-dlg-msg")) $("app-dlg-msg").innerText = String(msg ?? "");
  if ($("app-dlg-cancel")) {
    $("app-dlg-cancel").style.display = "inline-block";
    $("app-dlg-cancel").onclick = () => _closeAppDialog(false);
  }
  if ($("app-dlg-ok")) {
    $("app-dlg-ok").innerText = "Yes / Confirm";
    $("app-dlg-ok").onclick = () => _closeAppDialog(true);
  }
  modal.style.zIndex = 9999;
  modal.style.display = "flex";
  return new Promise(resolve => {
    _appDlgResolve = resolve;
    requestAnimationFrame(() => { try { window.focus(); $("app-dlg-ok")?.focus(); } catch {} });
  });
}
window.alert = msg => { showAppAlert(msg); };
document.addEventListener("keydown", e => {
  const dlg = $("app-dialog-modal");
  if (!dlg || dlg.style.display !== "flex") return;
  if (e.key === "Escape") { e.preventDefault(); _closeAppDialog(false); }
  else if (e.key === "Enter") { e.preventDefault(); _closeAppDialog(true); }
}, true);
const esc = s => String(s || '').replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const today = () => new Date().toISOString().split('T')[0];
const _EXP_MS_CACHE = new Map();
let _NOW_CACHE_MS = 0, _NOW_CACHE_AT = 0;
function dUntil(d) {
  if (!d) return 99999;
  const nowReal = Date.now();
  if (nowReal - _NOW_CACHE_AT > 60000) { _NOW_CACHE_MS = nowReal; _NOW_CACHE_AT = nowReal; }
  let ms = _EXP_MS_CACHE.get(d);
  if (ms === undefined) {
    ms = Date.parse(d);
    if (isNaN(ms)) ms = NaN;
    if (_EXP_MS_CACHE.size > 25000) _EXP_MS_CACHE.clear();
    _EXP_MS_CACHE.set(d, ms);
  }
  return isNaN(ms) ? 99999 : Math.ceil((ms - _NOW_CACHE_MS) / 86400000);
}
const isoMs = d => { const t = Date.parse(d); return isNaN(t) ? 0 : t; };
let _uiDebounceTimers = {};
function debouncedUi(key, fn, ms = 120) {
  clearTimeout(_uiDebounceTimers[key]);
  _uiDebounceTimers[key] = setTimeout(() => { try { fn(); } catch (e) { console.error(e); } }, ms);
}
const inRng = (iso, f, t) => { const d = (iso || '').split('T')[0]; return (!f || d >= f) && (!t || d <= t); };
const isAdm = () => USER && USER.role === 'Admin';
let MED_BY_ID = new Map();
function rebuildMedIndex() {
  MED_BY_ID = new Map();
  (DB.medicines || []).forEach(m => MED_BY_ID.set(m.id, m));
}
const medOf = id => MED_BY_ID.get(id) || {};
const isActiveMed = m => !m.isCatalog || (m.stockPcs || 0) > 0;

// USER OPTION PERMISSIONS
const PERM_DEFS = [
  { key: 'dashboard', label: '📊 Dashboard' },
  { key: 'profit_view', label: '💰 View Profit' },
  { key: 'cash_view', label: '💵 Cash in Hand' },
  { key: 'sales', label: '🛒 Sales' },
  { key: 'sr', label: '↩️ Sales Return' },
  { key: 'purchase', label: '🚚 Purchase' },
  { key: 'po', label: '📋 Purchase Order' },
  { key: 'pr', label: '↪️ Purchase Return' },
  { key: 'receipt', label: '🧾 Receipt (Client)' },
  { key: 'payment', label: '💸 Payment & Expense' },
  { key: 'stock', label: '📦 Stock & Medicines' },
  { key: 'prescription', label: '🩺 Prescription (Rx)' },
  { key: 'employees', label: '👥 Employees & Salary' },
  { key: 'clients', label: '👥 Clients & Due' },
  { key: 'suppliers', label: '🏭 Suppliers & Due' },
  { key: 'rep_sales', label: '🛒 Sales Report' },
  { key: 'rep_purchase', label: '🚚 Purchase Report' },
  { key: 'reports', label: '📊 Combined S&P Reports' },
  { key: 'cl', label: '📒 Client Ledger' },
  { key: 'sl', label: '📙 Supplier Ledger' },
  { key: 'el', label: '👷 Employee Ledger' },
  { key: 'al', label: '🏦 Account Ledgers' },
  { key: 'pl', label: '👤 Personal Ledger' },
  { key: 'dc', label: '📅 Day Cash Statement' },
  { key: 'shop_settings', label: '🏪 Shop Info & Logo' },
  { key: 'backup', label: '💾 Backup & Reset' },
  { key: 'barcode_scan', label: '📷 Barcode & Camera Scan' },
  { key: 'user_manage', label: '👥 User Access Control' },
  { key: 'userwork', label: '📊 User Work Monitor' },
  { key: 'remote_access', label: '🌐 Remote Web & Mobile' },
  { key: 'voucher_lock', label: '🔒 Voucher Lock/Unlock' },
  { key: 'print_share', label: '🖨️ Print, PDF & Share' }
];
const DEFAULT_SALESMAN_PERMS = ['dashboard','prescription','sales','sr','purchase','po','pr','receipt','stock','employees','clients','suppliers','rep_sales','rep_purchase','reports','cl','sl','el'];

const hasLicenseFeature = key => {
  if (LICENSE_FEATURES === null) return true;
  return LICENSE_FEATURES.has(key);
};

const hasPerm = key => {
  if (!USER) return false;
  if (!hasLicenseFeature(key)) return false;
  if (USER.id === 1) return true;
  if (Array.isArray(USER.permissions)) return USER.permissions.includes(key);
  return isAdm();
};

function renderPermCheckboxes(containerId, selectedList) {
  const box = $(containerId);
  if (!box) return;
  const set = new Set(selectedList || []);
  box.innerHTML = PERM_DEFS.map(p => {
    const licensed = hasLicenseFeature(p.key);
    return `
    <label class="perm-item" style="${licensed ? '' : 'opacity:.48;cursor:not-allowed'}">
      <input type="checkbox" value="${p.key}" ${licensed && set.has(p.key) ? 'checked' : ''} ${licensed ? '' : 'disabled'}>
      <span>${p.label}${licensed ? '' : ' <small style="color:#dc2626">(Not in License)</small>'}</span>
    </label>`;
  }).join('');
}

function getPermCheckboxes(containerId) {
  const box = $(containerId);
  if (!box) return [];
  return Array.from(box.querySelectorAll('input[type="checkbox"]:checked')).map(i => i.value);
}

function setPermCheckboxes(containerId, mode) {
  const list = mode === 'all' ? PERM_DEFS.map(p => p.key) : mode === 'salesman' ? DEFAULT_SALESMAN_PERMS : [];
  renderPermCheckboxes(containerId, list);
}

function presetAddUserPerms() {
  const role = $('u-role') ? $('u-role').value : 'Salesman';
  setPermCheckboxes('u-perm-grid', role === 'Admin' ? 'all' : 'salesman');
}

// DRAGGABLE & MINIMIZABLE POPUP ENGINE
function renderMinDock() {
  const dock = $('minimized-dock');
  if (!dock) return;
  dock.innerHTML = Array.from(MINIMIZED_MODALS).map(id => {
    const title = $(id)?.querySelector('.mhdr h3')?.innerText || id;
    return `<div class="min-chip" onclick="restoreM('${id}')"><span>🗖 ${esc(title)}</span><button type="button" class="min-x" onclick="event.stopPropagation();closeM('${id}')">✕</button></div>`;
  }).join('');
}

function openM(id) {
  const bg = $(id);
  if (!bg) return;
  MINIMIZED_MODALS.delete(id);
  renderMinDock();
  const box = bg.querySelector('.modal-box');
  if (box) {
    box.classList.remove('is-dragged');
    box.style.left = '';
    box.style.top = '';
    box.style.width = '';
  }
  bg.style.zIndex = ++TOP_MODAL_Z;
  bg.style.display = 'flex';
}

function closeM(id) {
  MINIMIZED_MODALS.delete(id);
  renderMinDock();
  if ($(id)) $(id).style.display = 'none';
}

function minimizeM(id) {
  if (!$(id)) return;
  MINIMIZED_MODALS.add(id);
  $(id).style.display = 'none';
  renderMinDock();
}

function restoreM(id) {
  const bg = $(id);
  if (!bg) return;
  MINIMIZED_MODALS.delete(id);
  renderMinDock();
  bg.style.zIndex = ++TOP_MODAL_Z;
  bg.style.display = 'flex';
}

let _activeModalDrag = null;
function initPopups() {
  if (!window._pcPopupDragDelegated) {
    window._pcPopupDragDelegated = true;
    document.addEventListener('mousemove', e => {
      if (!_activeModalDrag) return;
      const d = _activeModalDrag;
      const nl = Math.min(window.innerWidth - 100, Math.max(-d.boxW + 100, d.origLeft + (e.clientX - d.startX)));
      const nt = Math.min(window.innerHeight - 45, Math.max(0, d.origTop + (e.clientY - d.startY)));
      d.box.style.left = nl + 'px';
      d.box.style.top = nt + 'px';
    });
    document.addEventListener('mouseup', () => { _activeModalDrag = null; });
  }

  document.querySelectorAll('.modal-bg').forEach(bg => {
    const hdr = bg.querySelector('.mhdr');
    const box = bg.querySelector('.modal-box');
    if (!hdr || !box) return;

    const closeBtn = hdr.querySelector('button[onclick*="closeM"]');
    if (closeBtn && !hdr.querySelector('.btn-min-modal')) {
      const minBtn = document.createElement('button');
      minBtn.type = 'button';
      minBtn.className = 'btn-w btn-sm btn-min-modal';
      minBtn.title = 'Minimize';
      minBtn.innerText = '—';
      minBtn.onclick = () => minimizeM(bg.id);
      if (closeBtn.parentElement === hdr) {
        const wrap = document.createElement('div');
        wrap.className = 'mhdr-actions';
        hdr.replaceChild(wrap, closeBtn);
        wrap.appendChild(minBtn);
        wrap.appendChild(closeBtn);
      } else {
        minBtn.style.marginRight = '6px';
        closeBtn.parentElement.insertBefore(minBtn, closeBtn);
      }
    }

    hdr.addEventListener('mousedown', e => {
      if (e.button !== 0 || e.target.closest('button, input, select, textarea, a')) return;
      e.preventDefault();
      bg.style.zIndex = ++TOP_MODAL_Z;
      const rect = box.getBoundingClientRect();
      const boxW = rect.width;
      box.style.width = boxW + 'px';
      box.classList.add('is-dragged');
      box.style.left = rect.left + 'px';
      box.style.top = rect.top + 'px';
      _activeModalDrag = { box, boxW, startX: e.clientX, startY: e.clientY, origLeft: rect.left, origTop: rect.top };
    });

    box.addEventListener('mousedown', e => {
      const inp = e.target && e.target.closest ? e.target.closest('input, textarea, select') : null;
      if (inp && !inp.readOnly && !inp.disabled) {
        if (!document.hasFocus()) { try { window.focus(); } catch {} }
        requestAnimationFrame(() => {
          if (document.activeElement !== inp) {
            try { inp.focus(); } catch {}
          }
        });
      }
    });
  });
}

function nextC(pre, list, f = 'code') {
  let m = 1000;
  (list || []).forEach(x => {
    const v = String(x[f] || '');
    if (v.startsWith(pre + '-')) {
      const n = parseInt(v.slice(pre.length + 1), 10);
      if (!isNaN(n) && n > m) m = n;
    }
  });
  return `${pre}-${m + 1}`;
}

async function copyText(text, okMsg = 'কপি হয়েছে!', targetElId = null) {
  const clean = String(text || '');
  let copied = false;
  try {
    if (window.api && typeof window.api.copyText === 'function') {
      const r = await window.api.copyText(clean);
      if (r && r.ok) copied = true;
    }
  } catch {}
  if (!copied) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(clean);
        copied = true;
      }
    } catch {}
  }
  if (!copied) {
    const ta = document.createElement('textarea');
    ta.value = clean;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, clean.length);
    try { copied = document.execCommand('copy'); } catch {}
    ta.remove();
  }
  if (targetElId && $(targetElId)) {
    $(targetElId).style.color = copied ? 'var(--ok)' : 'var(--d)';
    $(targetElId).innerText = copied ? okMsg : '⚠️ কপি করা যায়নি!';
  } else if ($('auth-msg') && $('activation-screen') && $('activation-screen').style.display !== 'none') {
    $('auth-msg').style.color = copied ? 'var(--ok)' : 'var(--d)';
    $('auth-msg').innerText = copied ? okMsg : '⚠️ কপি করা যায়নি!';
  }
  return copied;
}

let _copyToastTimer = null;
function showCopyToast(msg) {
  const el = $('copy-toast');
  if (!el) return;
  el.innerText = msg;
  el.style.display = 'block';
  clearTimeout(_copyToastTimer);
  _copyToastTimer = setTimeout(() => { el.style.display = 'none'; }, 1800);
}

async function copyVoucher(text) {
  const v = String(text || '').trim();
  if (!v || v === '-') return;
  const ok = await copyText(v, '');
  if (ok) showCopyToast(`✅ কপি হয়েছে: ${v}`);
}

function vNoHtml(val) {
  const s = String(val || '-');
  if (!s || s === '-') return '-';
  const safe = esc(s);
  return `<b class="vno-txt" title="Drag বা Right-Click করে কপি করুন">${safe}</b><button type="button" class="vcopy-btn" onclick="copyVoucher(this.previousElementSibling.innerText)" title="Copy ${safe}">📋</button>`;
}

function initCopySupport() {
  document.addEventListener('mousedown', e => {
    if (e.button !== 2) return;
    const sel = window.getSelection();
    if (sel && sel.toString().trim()) return;
    const target = e.target && e.target.nodeType === 3 ? e.target.parentElement : e.target;
    if (!target || target.closest('input, textarea, select, button')) return;
    const vEl = target.closest('.vno-txt, #pm-no, #po-m-no') || target.closest('td')?.querySelector('.vno-txt, b');
    if (!vEl || !vEl.textContent || !vEl.textContent.trim()) return;
    if (!target.closest('.vno-txt, #pm-no, #po-m-no') && !/^(INV|PUR|PO|RC|SP|SR|PR|EXP|INC|TR|OWN|SAL|RX|MED|CUS|SUP|EMP|OPEN)-/i.test(vEl.textContent.trim())) return;
    try {
      const range = document.createRange();
      range.selectNodeContents(vEl);
      sel.removeAllRanges();
      sel.addRange(range);
    } catch {}
  }, true);
}

// SHOP PROFILE, LOGO & PRINT FORMAT (LOGIN BRANDING COMES EXCLUSIVELY FROM KEYGEN LICENSE)
function renderLoginBranding(disp) {
  const logoSrc = (disp && disp.loginLogo) || '';
  const bannerSrc = (disp && disp.loginBanner) || '';
  const taglineTxt = (disp && disp.loginTagline) || [disp?.address, disp?.phone ? '📞 ' + disp.phone : ''].filter(Boolean).join(' · ');

  if ($('login-shop-banner')) {
    if (bannerSrc) {
      $('login-shop-banner').src = bannerSrc;
      if ($('login-banner-wrap')) $('login-banner-wrap').style.display = 'block';
    } else {
      $('login-shop-banner').src = '';
      if ($('login-banner-wrap')) $('login-banner-wrap').style.display = 'none';
    }
  }
  if ($('login-shop-logo')) {
    if (logoSrc) {
      $('login-shop-logo').src = logoSrc;
      $('login-shop-logo').style.display = 'block';
    } else {
      $('login-shop-logo').src = '';
      $('login-shop-logo').style.display = 'none';
    }
  }
  if ($('login-shop-meta')) {
    $('login-shop-meta').innerText = taglineTxt || '';
    $('login-shop-meta').style.display = taglineTxt ? 'block' : 'none';
  }
}

function getShopDisplay() {
  const si = DB.shopInfo || {};
  const lic = (SHOP.shop && !/^pharmacare\s*pro$/i.test(SHOP.shop)) ? SHOP.shop : '';
  const siName = (si.name && !/^pharmacare\s*pro$/i.test(si.name)) ? si.name : '';
  return {
    name: siName || lic || si.name || SHOP.shop || 'My Pharmacy',
    address: si.address || '',
    phone: si.phone || '',
    logo: si.logo || '',
    loginLogo: si.loginLogo || '',
    loginBanner: si.loginBanner || '',
    loginTagline: si.loginTagline || '',
    sidebarColor: si.sidebarColor || localStorage.getItem('pc_sidebar_color') || '#0f172a',
    printFormat: si.printFormat || 'A4'
  };
}

function rShopInfo() {
  const si = DB.shopInfo || {};
  const disp = getShopDisplay();
  if ($('shop-title')) $('shop-title').innerText = disp.name;
  if ($('sidebar-brand-name')) $('sidebar-brand-name').innerText = '💊 ' + disp.name;
  if ($('mob-brand-name')) $('mob-brand-name').innerText = '💊 ' + disp.name;
  if ($('login-shop-name')) $('login-shop-name').innerText = '💊 ' + disp.name;
  if ($('rx-shop-name-display')) $('rx-shop-name-display').innerText = disp.name;
  if ($('rx-shop-name')) $('rx-shop-name').value = disp.name;
  if ($('rx-shop-meta')) $('rx-shop-meta').innerText = [disp.address, disp.phone ? 'Phone: ' + disp.phone : ''].filter(Boolean).join(' · ');
  if ($('sp-shop-name')) $('sp-shop-name').value = disp.name;
  if ($('sp-shop-addr')) $('sp-shop-addr').value = si.address || '';
  if ($('sp-shop-phone')) $('sp-shop-phone').value = si.phone || '';
  if ($('sp-print-fmt')) $('sp-print-fmt').value = si.printFormat || 'A4';
  if ($('sp-login-tagline')) $('sp-login-tagline').value = si.loginTagline || '';
  SHOP_LOGO_DRAFT = si.logo || '';
  updLogoPreview();
  renderSidebarColorControls();
  applySidebarTheme(si.sidebarColor || localStorage.getItem('pc_sidebar_color') || '#0f172a');
}

async function syncRxShopName() {
  const name = ($('rx-shop-name')?.value || '').trim();
  if (!name) return alert('Pharmacy Name লিখুন!');
  const si = DB.shopInfo || {};
  const r = await window.api.saveShopInfo({
    name,
    address: si.address || '',
    phone: si.phone || '',
    logo: si.logo || SHOP_LOGO_DRAFT || '',
    loginTagline: si.loginTagline || '',
    sidebarColor: si.sidebarColor || localStorage.getItem('pc_sidebar_color') || '#0f172a',
    printFormat: si.printFormat || 'A4'
  });
  if (r && r.ok) {
    DB = r.db;
    SHOP.shop = name;
    rShopInfo();
    alert('✅ Pharmacy Name আপডেট হয়েছে ও সব প্রিন্ট প্রিভিউতে দেখাবে!');
  }
}

function updLogoPreview() {
  const img = $('sp-shop-logo-prev'), clr = $('sp-shop-logo-clear');
  if (!img) return;
  if (SHOP_LOGO_DRAFT) {
    img.src = SHOP_LOGO_DRAFT;
    img.style.display = 'block';
    if (clr) clr.style.display = 'inline-block';
  } else {
    img.src = '';
    img.style.display = 'none';
    if (clr) clr.style.display = 'none';
  }
}

function onLogoPick(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    const im = new Image();
    im.onload = () => {
      const maxW = 320, maxH = 160;
      const ratio = Math.min(1, maxW / im.width, maxH / im.height);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(im.width * ratio));
      canvas.height = Math.max(1, Math.round(im.height * ratio));
      canvas.getContext('2d').drawImage(im, 0, 0, canvas.width, canvas.height);
      SHOP_LOGO_DRAFT = canvas.toDataURL('image/png');
      updLogoPreview();
    };
    im.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

async function clearShopLogo() {
  SHOP_LOGO_DRAFT = '';
  if ($('sp-shop-logo-file')) $('sp-shop-logo-file').value = '';
  if (DB && DB.shopInfo) DB.shopInfo.logo = '';
  updLogoPreview();
  if (USER && hasPerm('shop_settings') && window.api && typeof window.api.saveShopInfo === 'function') {
    try {
      const r = await window.api.saveShopInfo({ logo: '' });
      if (r && r.ok && r.db) DB = r.db;
    } catch {}
  }
  if ($('sp-shop-msg')) {
    $('sp-shop-msg').innerText = '🗑️ Print Logo রিমুভ হয়েছে!';
    setTimeout(() => { if ($('sp-shop-msg')) $('sp-shop-msg').innerText = ''; }, 3000);
  }
}

async function saveShopProfile() {
  const name = $('sp-shop-name').value.trim();
  const address = $('sp-shop-addr').value.trim();
  const phone = $('sp-shop-phone').value.trim();
  const printFormat = $('sp-print-fmt') ? $('sp-print-fmt').value : 'A4';
  const loginTagline = $('sp-login-tagline') ? $('sp-login-tagline').value.trim() : '';
  const sidebarColor = (DB?.shopInfo?.sidebarColor) || localStorage.getItem('pc_sidebar_color') || '#0f172a';
  if (!name) return alert('দয়া করে Shop Name লিখুন!');
  const r = await window.api.saveShopInfo({ name, address, phone, logo: SHOP_LOGO_DRAFT, loginTagline, sidebarColor, printFormat });
  if (r.ok) {
    DB = r.db;
    rShopInfo();
    renderLoginBranding(getShopDisplay());
    if ($('sp-shop-msg')) {
      $('sp-shop-msg').innerText = '✅ Shop Info, Print Logo ও Theme সেভ হয়েছে!';
      setTimeout(() => { if ($('sp-shop-msg')) $('sp-shop-msg').innerText = ''; }, 3500);
    }
  }
}

function rLicenseSettingsBox() {
  if ($('st-lic-mid')) $('st-lic-mid').innerText = MACHINE_ID || '-';
  if ($('st-lic-exp')) $('st-lic-exp').innerText = SHOP.exp || LICENSE_INFO.exp || '-';
  if ($('st-lic-max')) {
    $('st-lic-max').innerText = MAX_USERS === 'UNLIMITED'
      ? 'Unlimited'
      : (MAX_USERS ? `${MAX_USERS} Users` : '0 (Unlicensed)');
  }
  if (typeof renderLicenseBadges === 'function') renderLicenseBadges();
}

function syncLicenseFeaturesFromObj(obj) {
  const arr = obj?.features || obj?.info?.features;
  if (!Array.isArray(arr)) {
    LICENSE_FEATURES = null;
    return;
  }
  const set = new Set(arr.map(String));
  const featVer = Number(obj?.featVer ?? obj?.info?.featVer) || 0;
  if (featVer < 3) {
    if (featVer < 2 && !set.has('reports') && ['sales', 'purchase', 'cl', 'sl', 'el', 'al', 'pl', 'dc'].some(k => set.has(k))) {
      set.add('reports');
    }
    if (!set.has('rep_sales') && (set.has('reports') || set.has('sales'))) set.add('rep_sales');
    if (!set.has('rep_purchase') && (set.has('reports') || set.has('purchase'))) set.add('rep_purchase');
  }
  LICENSE_FEATURES = set;
}

function applyActivatedLicenseResult(r) {
  MAX_USERS = r.maxUsers || r.info?.maxUsers || 1;
  LICENSE_INFO = r.info || {};
  syncLicenseFeaturesFromObj(r);
  const newShop = r.info?.shop || r.shopInfo?.name || SHOP.shop || 'My Pharmacy';
  SHOP = { shop: newShop, exp: r.info?.exp || 'LIFETIME' };
  if (r.shopInfo && DB && typeof DB === 'object') {
    DB.shopInfo = { ...(DB.shopInfo || {}), ...r.shopInfo };
  } else if (DB && DB.shopInfo && newShop) {
    DB.shopInfo.name = newShop;
  }
}

async function activateApp() {
  const key = ($('license-input')?.value || '').trim();
  if (!key) {
    if ($('auth-msg')) {
      $('auth-msg').style.color = 'var(--d)';
      $('auth-msg').innerText = 'আগে License Key পেস্ট করুন!';
    }
    return;
  }
  const r = await window.api.activateLicense(key);
  if (!r || !r.valid) {
    if ($('auth-msg')) {
      $('auth-msg').style.color = 'var(--d)';
      $('auth-msg').innerText = r?.msg || 'ভুল বা অসম্পূর্ণ License Key!';
    }
    return;
  }
  applyActivatedLicenseResult(r);
  if ($('activation-screen')) $('activation-screen').style.display = 'none';
  if ($('login-screen')) $('login-screen').style.display = 'flex';
  if (!IS_REMOTE) {
    document.body.classList.add('desktop-auth');
    if (window.api && typeof window.api.setWindowMode === 'function') window.api.setWindowMode('login');
  }
  if ($('login-shop-name')) $('login-shop-name').innerText = '💊 ' + SHOP.shop;
  renderLoginBranding(getShopDisplay());
  if ($('login-msg')) $('login-msg').innerText = '';
  $('login-user')?.focus();
}

function openRenewModal() {
  const disp = getShopDisplay();
  const meta = formatLicenseExpMeta();
  const limitLabel = MAX_USERS === 'UNLIMITED' ? 'Unlimited Users' : (MAX_USERS ? MAX_USERS + ' Users' : 'Unlicensed');
  if ($('rm-lic-shop')) $('rm-lic-shop').innerText = disp.name;
  if ($('rm-lic-users')) $('rm-lic-users').innerText = limitLabel;
  if ($('rm-lic-exp')) {
    $('rm-lic-exp').innerText = meta.text;
    $('rm-lic-exp').style.color = meta.color;
  }
  if ($('rm-lic-mid')) $('rm-lic-mid').innerText = MACHINE_ID || '-';
  if ($('rm-lic-feats')) {
    const allowed = LICENSE_FEATURES === null ? PERM_DEFS : PERM_DEFS.filter(p => LICENSE_FEATURES.has(p.key));
    $('rm-lic-feats').innerHTML = allowed.map(p => '<span class="badge b-ok" style="margin:2px">' + esc(p.label) + '</span>').join('') || '<span class="badge b-r">No modules licensed</span>';
  }
  if ($('rm-lic-key')) $('rm-lic-key').value = '';
  if ($('rm-lic-msg')) $('rm-lic-msg').innerText = '';
  if ($('rm-lic-host-wrap')) $('rm-lic-host-wrap').style.display = IS_REMOTE ? 'none' : 'block';
  if ($('rm-lic-remote-note')) $('rm-lic-remote-note').style.display = IS_REMOTE ? 'block' : 'none';
  openM('lic-renew-modal');
}

async function renewLicenseFromModal() {
  if (IS_REMOTE) return;
  const key = ($('rm-lic-key')?.value || '').trim();
  const msgEl = $('rm-lic-msg');
  if (!key) {
    if (msgEl) { msgEl.style.color = 'var(--d)'; msgEl.innerText = 'আগে নতুন License Key পেস্ট করুন!'; }
    return;
  }
  const r = await window.api.activateLicense(key);
  if (!r || !r.valid) {
    if (msgEl) { msgEl.style.color = 'var(--d)'; msgEl.innerText = r?.msg || 'ভুল বা অসম্পূর্ণ License Key!'; }
    return;
  }
  applyActivatedLicenseResult(r);
  if ($('rm-lic-key')) $('rm-lic-key').value = '';
  if (msgEl) {
    msgEl.style.color = 'var(--ok)';
    msgEl.innerText = `✅ লাইসেন্স Renew হয়েছে! Shop: ${SHOP.shop} | Exp: ${SHOP.exp} | Users: ${MAX_USERS === 'UNLIMITED' ? 'Unlimited' : MAX_USERS}`;
  }
  rShopInfo();
  renderLoginBranding(getShopDisplay());
  rLicenseSettingsBox();
  if (isAdm()) rUsers();
  const meta = formatLicenseExpMeta();
  if ($('rm-lic-shop')) $('rm-lic-shop').innerText = getShopDisplay().name;
  if ($('rm-lic-users')) $('rm-lic-users').innerText = MAX_USERS === 'UNLIMITED' ? 'Unlimited Users' : `${MAX_USERS} Users`;
  if ($('rm-lic-exp')) { $('rm-lic-exp').innerText = meta.text; $('rm-lic-exp').style.color = meta.color; }
}

async function upgradeLicenseFromSettings() {
  const key = ($('st-lic-key')?.value || '').trim();
  const msgEl = $('st-lic-msg');
  if (!key) {
    if (msgEl) { msgEl.style.color = 'var(--d)'; msgEl.innerText = 'নতুন License Key পেস্ট করুন!'; }
    return;
  }
  const r = await window.api.activateLicense(key);
  if (!r || !r.valid) {
    if (msgEl) { msgEl.style.color = 'var(--d)'; msgEl.innerText = r?.msg || 'ভুল License Key!'; }
    return;
  }
  applyActivatedLicenseResult(r);
  if ($('st-lic-key')) $('st-lic-key').value = '';
  if (msgEl) {
    msgEl.style.color = 'var(--ok)';
    msgEl.innerText = `✅ লাইসেন্স আপডেট হয়েছে! Allowed Users: ${MAX_USERS === 'UNLIMITED' ? 'Unlimited' : MAX_USERS}`;
  }
  rShopInfo();
  renderLoginBranding(getShopDisplay());
  rLicenseSettingsBox();
  rUsers();
}

async function init() {
  applyLang();
  initPopups();
  initCopySupport();
  let st = {};
  try {
    st = (await window.api.getLicenseStatus()) || {};
  } catch {}
  IS_REMOTE = !!st.isRemote;
  MACHINE_ID = st.machineId || '';
  MAX_USERS = st.maxUsers || 0;
  LICENSE_INFO = st.info || {};
  syncLicenseFeaturesFromObj(st);
  const si = st.shopInfo || {};
  const licensed = st.licensedShop || st.info?.shop || si.name || '';
  SHOP = { shop: licensed || 'My Pharmacy', exp: st.info?.exp || 'UNLICENSED' };
  const initShopName = (si.name && !/^pharmacare\s*pro$/i.test(si.name)) ? si.name : (licensed || 'My Pharmacy');

  if ($('show-mid')) $('show-mid').innerText = MACHINE_ID || '-';
  if ($('login-shop-name')) $('login-shop-name').innerText = '💊 ' + initShopName;
  if ($('sidebar-brand-name')) $('sidebar-brand-name').innerText = '💊 ' + initShopName;
  if ($('mob-brand-name')) $('mob-brand-name').innerText = '💊 ' + initShopName;
  renderLoginBranding({
    name: initShopName,
    address: si.address || '',
    phone: si.phone || '',
    loginLogo: si.loginLogo || '',
    loginBanner: si.loginBanner || '',
    loginTagline: si.loginTagline || ''
  });
  if (si.sidebarColor) {
    try { localStorage.setItem('pc_sidebar_color', si.sidebarColor); } catch {}
  }
  renderSidebarColorControls();
  if ($('default-login-hint')) $('default-login-hint').style.display = 'none';

  if (typeof renderLicenseBadges === 'function') renderLicenseBadges();

  // Host PC shows Activation Screen when license is missing/invalid; Remote links ALWAYS show Login screen only
  if (!st.valid && !IS_REMOTE) {
    document.body.classList.add('desktop-auth');
    if (window.api && typeof window.api.setWindowMode === 'function') window.api.setWindowMode('activation');
    if ($('activation-screen')) $('activation-screen').style.display = 'flex';
    if ($('login-screen')) $('login-screen').style.display = 'none';
    if ($('auth-msg')) {
      $('auth-msg').style.color = st.expired ? 'var(--d)' : '#475569';
      $('auth-msg').innerText = st.msg || '';
    }
    $('license-input')?.focus();
    return;
  }

  if (!IS_REMOTE) {
    document.body.classList.add('desktop-auth');
    if (window.api && typeof window.api.setWindowMode === 'function') window.api.setWindowMode('login');
  }
  if ($('activation-screen')) $('activation-screen').style.display = 'none';
  if ($('login-screen')) $('login-screen').style.display = 'flex';
  if (!st.valid && IS_REMOTE && $('login-msg')) {
    $('login-msg').innerText = 'মূল পিসিতে লাইসেন্স অ্যাক্টিভ করা নেই — আগে মূল পিসিতে License Key দিন।';
  }
  $('login-user')?.focus();
}

function applyPermissions() {
  if ($('nav-dashboard')) $('nav-dashboard').style.display = hasPerm('dashboard') ? '' : 'none';
  if ($('nav-prescription')) $('nav-prescription').style.display = hasPerm('prescription') ? '' : 'none';
  if ($('nav-sales')) $('nav-sales').style.display = (hasPerm('sales') || hasPerm('sr')) ? '' : 'none';
  if ($('nav-purchase')) $('nav-purchase').style.display = (hasPerm('purchase') || hasPerm('pr')) ? '' : 'none';
  if ($('nav-po')) $('nav-po').style.display = hasPerm('po') ? '' : 'none';
  if ($('nav-userwork')) $('nav-userwork').style.display = (hasPerm('userwork') && (isAdm() || hasPerm('dashboard'))) ? '' : 'none';
  if ($('nav-receipt')) $('nav-receipt').style.display = (hasPerm('receipt') || hasPerm('payment')) ? '' : 'none';
  if ($('nav-ie')) $('nav-ie').style.display = hasPerm('payment') ? '' : 'none';
  if ($('nav-stock')) $('nav-stock').style.display = hasPerm('stock') ? '' : 'none';
  if ($('nav-employees')) $('nav-employees').style.display = hasPerm('employees') ? '' : 'none';
  if ($('nav-parties')) $('nav-parties').style.display = (hasPerm('clients') || hasPerm('suppliers')) ? '' : 'none';
  if ($('nav-personal-account')) $('nav-personal-account').style.display = (hasPerm('pl') || isAdm()) ? '' : 'none';
  if ($('nav-reports')) $('nav-reports').style.display = ['rep_sales','rep_purchase','reports','cl','sl','el','al','pl','dc'].some(hasPerm) ? '' : 'none';

  if ($('sub-sales-btn')) $('sub-sales-btn').style.display = hasPerm('sales') ? '' : 'none';
  if ($('btn-new-sale')) $('btn-new-sale').style.display = hasPerm('sales') ? '' : 'none';
  if ($('sub-sr-btn')) $('sub-sr-btn').style.display = hasPerm('sr') ? '' : 'none';
  if ($('btn-new-sr')) $('btn-new-sr').style.display = hasPerm('sr') ? '' : 'none';

  if ($('sub-purchase-btn')) $('sub-purchase-btn').style.display = hasPerm('purchase') ? '' : 'none';
  if ($('btn-new-pur')) $('btn-new-pur').style.display = hasPerm('purchase') ? '' : 'none';
  if ($('sub-po-btn')) $('sub-po-btn').style.display = hasPerm('po') ? '' : 'none';
  if ($('btn-new-po')) $('btn-new-po').style.display = hasPerm('po') ? '' : 'none';
  if ($('sub-pr-btn')) $('sub-pr-btn').style.display = hasPerm('pr') ? '' : 'none';
  if ($('btn-new-pr')) $('btn-new-pr').style.display = hasPerm('pr') ? '' : 'none';

  if ($('sub-rc-btn')) $('sub-rc-btn').style.display = hasPerm('receipt') ? '' : 'none';
  if ($('btn-new-rc')) $('btn-new-rc').style.display = hasPerm('receipt') ? '' : 'none';
  if ($('sub-sp-btn')) $('sub-sp-btn').style.display = hasPerm('payment') ? '' : 'none';
  if ($('btn-new-sp')) $('btn-new-sp').style.display = hasPerm('payment') ? '' : 'none';

  if ($('sub-clients-btn')) $('sub-clients-btn').style.display = hasPerm('clients') ? '' : 'none';
  if ($('btn-new-client')) $('btn-new-client').style.display = hasPerm('clients') ? '' : 'none';
  if ($('sub-suppliers-btn')) $('sub-suppliers-btn').style.display = hasPerm('suppliers') ? '' : 'none';
  if ($('btn-new-sup')) $('btn-new-sup').style.display = hasPerm('suppliers') ? '' : 'none';

  const canRepSales = hasPerm('rep_sales');
  const canRepPurchase = hasPerm('rep_purchase');
  const canAnalytics = hasPerm('reports');
  if ($('sub-rep-sales-btn')) $('sub-rep-sales-btn').style.display = canRepSales ? '' : 'none';
  if ($('sub-rep-purchase-btn')) $('sub-rep-purchase-btn').style.display = canRepPurchase ? '' : 'none';
  ['rep-item','rep-brand','rep-client','rep-supplier','rep-date'].forEach(k => {
    if ($('sub-' + k + '-btn')) $('sub-' + k + '-btn').style.display = canAnalytics ? '' : 'none';
  });
  if ($('btn-go-rep-sales')) $('btn-go-rep-sales').style.display = canRepSales ? '' : 'none';
  if ($('btn-go-rep-purchase')) $('btn-go-rep-purchase').style.display = canRepPurchase ? '' : 'none';
  ['cl','sl','el','al','pl','dc'].forEach(k => { if ($('sub-' + k + '-btn')) $('sub-' + k + '-btn').style.display = hasPerm(k) ? '' : 'none'; });

  if ($('sep-vouchers')) $('sep-vouchers').style.display = ['sales','sr','purchase','po','pr','receipt','payment'].some(hasPerm) ? '' : 'none';
  if ($('sep-master')) $('sep-master').style.display = ['stock','employees','clients','suppliers','rep_sales','rep_purchase','reports','cl','sl','el','al','pl','dc'].some(hasPerm) ? '' : 'none';

  if ($('st-profit-card')) $('st-profit-card').style.display = hasPerm('profit_view') ? '' : 'none';
  if ($('th-prof')) $('th-prof').style.display = hasPerm('profit_view') ? '' : 'none';
  ['st-cash-card', 'st-bkash-card', 'st-nagad-card', 'st-rocket-card', 'st-bank-card'].forEach(cid => {
    if ($(cid)) $(cid).style.display = hasPerm('cash_view') ? '' : 'none';
  });
  if ($('dash-sale-btn')) $('dash-sale-btn').style.display = hasPerm('sales') ? '' : 'none';
  if ($('dash-rx-btn')) $('dash-rx-btn').style.display = hasPerm('prescription') ? '' : 'none';
  if ($('dash-pur-btn')) $('dash-pur-btn').style.display = hasPerm('purchase') ? '' : 'none';
  if ($('dash-po-btn')) $('dash-po-btn').style.display = hasPerm('po') ? '' : 'none';
  if ($('dash-rc-btn')) $('dash-rc-btn').style.display = hasPerm('receipt') ? '' : 'none';
  if ($('dash-sp-btn')) $('dash-sp-btn').style.display = hasPerm('payment') ? '' : 'none';
  if ($('dash-pl-btn')) $('dash-pl-btn').style.display = (hasPerm('pl') || isAdm()) ? '' : 'none';
  if ($('dash-pa-card')) $('dash-pa-card').style.display = (hasPerm('pl') || isAdm()) ? '' : 'none';

  if ($('shop-info-box')) $('shop-info-box').style.display = hasPerm('shop_settings') ? '' : 'none';
  if ($('bk-box')) $('bk-box').style.display = hasPerm('backup') ? '' : 'none';
  if ($('nav-drive-backup')) $('nav-drive-backup').style.display = hasPerm('backup') ? '' : 'none';
  if ($('remote-access-box')) $('remote-access-box').style.display = (isAdm() && !IS_REMOTE && !window.IS_MOBILE_APK && hasLicenseFeature('remote_access')) ? '' : 'none';
  if ($('lic-settings-box')) $('lic-settings-box').style.display = (isAdm() && !IS_REMOTE) ? '' : 'none';
  if ($('nav-license')) $('nav-license').style.display = isAdm() ? '' : 'none';
  if ($('sidebar-renew-btn')) $('sidebar-renew-btn').style.display = (isAdm() && !IS_REMOTE) ? '' : 'none';
  if ($('u-box')) $('u-box').style.display = (isAdm() && hasLicenseFeature('user_manage')) ? '' : 'none';
  if ($('pm-scan-bar')) $('pm-scan-bar').style.display = hasPerm('barcode_scan') ? 'block' : 'none';
  if ($('sr-scan-bar')) $('sr-scan-bar').style.display = hasPerm('barcode_scan') ? 'block' : 'none';
  if ($('pr-scan-bar')) $('pr-scan-bar').style.display = hasPerm('barcode_scan') ? 'block' : 'none';
}

async function loginApp() {
  const r = await window.api.loginUser({ username: $('login-user').value.trim(), password: $('login-pass').value });
  if (!r.ok) return ($('login-msg').innerText = r.msg);
  USER = r.user;
  if (r.maxUsers) MAX_USERS = r.maxUsers;
  if (Array.isArray(r.features)) syncLicenseFeaturesFromObj(r);
  document.body.classList.remove('desktop-auth');
  if (!IS_REMOTE && window.api && typeof window.api.setWindowMode === 'function') window.api.setWindowMode('app');
  $('login-screen').style.display = 'none';
  $('app-screen').style.display = 'flex';
  $('user-badge').innerText = `${USER.name} (${USER.role})`;
  $('dc-date').value = today();
  DB = await window.api.getDB();
  if (isAdm() && hasLicenseFeature('user_manage')) {
    USERS = await window.api.getUsers();
    presetAddUserPerms();
  }
  applyPermissions();
  rShopInfo();
  rLicenseSettingsBox();
  initRxDefaults();
  initSalDefaults();
  renderAll();
  if (isAdm()) {
    if (hasLicenseFeature('user_manage')) rUsers();
    if (hasLicenseFeature('remote_access')) rRemoteInfo();
  }

  const firstPerm = PERM_DEFS.find(p => ['dashboard','prescription','sales','sr','purchase','po','pr','receipt','payment','stock','employees','clients','suppliers','rep_sales','rep_purchase','reports','cl','sl','el','al','pl','dc'].includes(p.key) && hasPerm(p.key));
  if (firstPerm) {
    const navKey = ['rep_sales','rep_purchase','reports','cl','sl','el','al','pl','dc'].includes(firstPerm.key) ? 'reports' : firstPerm.key;
    const initTabKey = firstPerm.key === 'rep_sales' ? 'rep-sales' : firstPerm.key === 'rep_purchase' ? 'rep-purchase' : firstPerm.key;
    tab(initTabKey, $('nav-' + navKey));
  } else tab('settings', $('nav-settings'));
  applyLang();
}

function logoutApp() {
  if (window.api && typeof window.api.logoutUser === 'function') window.api.logoutUser();
  USER = null;
  MINIMIZED_MODALS.clear();
  renderMinDock();
  document.querySelectorAll('.modal-bg').forEach(m => m.style.display = 'none');
  $('login-pass').value = '';
  $('app-screen').style.display = 'none';
  $('login-screen').style.display = 'flex';
  if (!IS_REMOTE) {
    document.body.classList.add('desktop-auth');
    if (window.api && typeof window.api.setWindowMode === 'function') window.api.setWindowMode('login');
  }
  const disp = getShopDisplay();
  $('login-shop-name').innerText = '💊 ' + disp.name;
  renderLoginBranding(disp);
  applyLang();
}

let IE_FILTER = 'all';
function setIeFilter(mode) {
  IE_FILTER = mode || 'all';
  const map = { all: 'sub-ie-all-btn', incomes: 'sub-ie-inc-btn', expenses: 'sub-ie-exp-btn' };
  Object.keys(map).forEach(k => { if ($(map[k])) $(map[k]).classList.toggle('active', k === IE_FILTER); });
  rPayments();
}

let ACTIVE_TAB = 'dashboard';
let ACTIVE_SUBTAB = {
  sales: 'sales',
  purchase: 'purchase',
  receipt: 'rc',
  stock: 'stock-list',
  employees: 'emp-list',
  parties: 'clients',
  reports: 'rep-sales'
};
const DIRTY_TABS = new Set();
const DIRTY_REPORT_SUBTABS = new Set();

function markAllTabsDirty() {
  ['sales','purchase','po','receipt','ie','stock','employees','parties','personal-account','reports','userwork','prescription'].forEach(t => DIRTY_TABS.add(t));
  ['rep-sales','rep-purchase','rep-item','rep-brand','rep-client','rep-supplier','rep-date','cl','sl','el','al','pl','dc'].forEach(s => DIRTY_REPORT_SUBTABS.add(s));
}

function renderReportSubtab(subKey) {
  if (subKey === 'rep-sales') rRepSales();
  else if (subKey === 'rep-purchase') rRepPurchase();
  else if (subKey === 'rep-item') rRepItem();
  else if (subKey === 'rep-brand') rRepBrand();
  else if (subKey === 'rep-client') rRepClient();
  else if (subKey === 'rep-supplier') rRepSupplier();
  else if (subKey === 'rep-date') rRepDate();
  else if (subKey === 'cl') { rLedgerSelects(); rCLedger(); }
  else if (subKey === 'sl') { rLedgerSelects(); rSLedger(); }
  else if (subKey === 'el') { rLedgerSelects(); rELedger(); }
  else if (subKey === 'al') { rAccounts(); }
  else if (subKey === 'pl') { rPLedger(); }
  else if (subKey === 'dc') { rDayCash(); }
  DIRTY_REPORT_SUBTABS.delete(subKey);
}

function renderTabContent(targetTab, forceSub) {
  if (targetTab === 'sales') { rSales(); rSR(); }
  else if (targetTab === 'purchase') { rPurchases(); rPR(); }
  else if (targetTab === 'po') { rPOs(); }
  else if (targetTab === 'receipt') { rReceipts(); }
  else if (targetTab === 'ie') { rPayments(); }
  else if (targetTab === 'stock') { rStock(); rLowStock(); rExpStock(); rOpeningStock(); }
  else if (targetTab === 'employees') { rEmployees(); rSalarySheet(); }
  else if (targetTab === 'parties') { rClients(); rSups(); }
  else if (targetTab === 'personal-account') { rPersonalAccountPage(); }
  else if (targetTab === 'prescription') { rPrescriptions(); updateRxMedCount(); }
  else if (targetTab === 'userwork') { rUserWorkSummary(); }
  else if (targetTab === 'reports') {
    const sub = forceSub || ACTIVE_SUBTAB.reports || 'rep-sales';
    rLedgerSelects();
    renderReportSubtab(sub);
  }
  DIRTY_TABS.delete(targetTab);
}

function setSubTab(group, sub) {
  if (group === 'purchase' && sub === 'po') return tab('po', $('nav-po'));
  const normGroup = group === 'ledgers' ? 'reports' : group;
  const groups = {
    sales: ['sales', 'sr'],
    purchase: ['purchase', 'pr'],
    receipt: ['rc', 'sp'],
    stock: ['stock-list', 'low-stock', 'exp-stock', 'opening-stock'],
    employees: ['emp-list', 'emp-sal'],
    parties: ['clients', 'suppliers'],
    reports: ['rep-sales', 'rep-purchase', 'rep-item', 'rep-brand', 'rep-client', 'rep-supplier', 'rep-date', 'cl', 'sl', 'el', 'al', 'pl', 'dc']
  };
  const keys = groups[normGroup];
  if (!keys) return;
  const activeKey = keys.includes(sub) ? sub : keys[0];
  ACTIVE_SUBTAB[normGroup] = activeKey;
  keys.forEach(k => {
    if ($('panel-' + k)) $('panel-' + k).style.display = k === activeKey ? 'block' : 'none';
    if ($('sub-' + k + '-btn')) $('sub-' + k + '-btn').classList.toggle('active', k === activeKey);
  });
  if (normGroup === 'reports' && DIRTY_REPORT_SUBTABS.has(activeKey)) {
    renderReportSubtab(activeKey);
  }
}

function tab(id, btn) {
  const defRepSub = hasPerm('rep_sales') ? 'rep-sales'
    : hasPerm('rep_purchase') ? 'rep-purchase'
    : hasPerm('reports') ? 'rep-item'
    : (['cl','sl','el','al','pl','dc'].find(hasPerm) || 'rep-sales');
  const route = {
    sales: ['sales', 'sales', 'sales'],
    sr: ['sales', 'sales', 'sr'],
    purchase: ['purchase', 'purchase', 'purchase'],
    po: ['po', null, null],
    userwork: ['userwork', null, null],
    pr: ['purchase', 'purchase', 'pr'],
    receipt: ['receipt', 'receipt', 'rc'],
    payment: ['receipt', 'receipt', 'sp'],
    ie: ['ie', null, null],
    parties: ['parties', 'parties', hasPerm('clients') ? 'clients' : 'suppliers'],
    clients: ['parties', 'parties', 'clients'],
    suppliers: ['parties', 'parties', 'suppliers'],
    'personal-account': ['personal-account', null, null],
    reports: ['reports', 'reports', defRepSub],
    ledgers: ['reports', 'reports', defRepSub],
    'rep-sales': ['reports', 'reports', 'rep-sales'],
    'rep-purchase': ['reports', 'reports', 'rep-purchase'],
    'rep-item': ['reports', 'reports', 'rep-item'],
    'rep-brand': ['reports', 'reports', 'rep-brand'],
    'rep-client': ['reports', 'reports', 'rep-client'],
    'rep-supplier': ['reports', 'reports', 'rep-supplier'],
    'rep-date': ['reports', 'reports', 'rep-date'],
    cl: ['reports', 'reports', 'cl'],
    sl: ['reports', 'reports', 'sl'],
    el: ['reports', 'reports', 'el'],
    al: ['reports', 'reports', 'al'],
    pl: ['reports', 'reports', 'pl'],
    dc: ['reports', 'reports', 'dc']
  };
  const mapped = route[id] || [id, null, null];
  const targetTab = mapped[0], subGroup = mapped[1], subKey = mapped[2];
  ACTIVE_TAB = targetTab;

  document.querySelectorAll('.t').forEach(x => x.style.display = 'none');
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  if ($('tab-' + targetTab)) $('tab-' + targetTab).style.display = 'block';
  const navBtn = $('nav-' + targetTab) || btn;
  if (navBtn) navBtn.classList.add('active');
  if (subGroup && subKey) setSubTab(subGroup, subKey);

  document.querySelectorAll('.mbn-btn').forEach(b => b.classList.remove('active'));
  if ($('mbn-' + targetTab)) $('mbn-' + targetTab).classList.add('active');
  if (window.innerWidth <= 768) {
    document.querySelector('.sidebar')?.classList.remove('open');
    $('mob-backdrop')?.classList.remove('open');
  }
  if (DIRTY_TABS.has(targetTab)) renderTabContent(targetTab, subKey);
  else if (targetTab === 'reports' && subKey && DIRTY_REPORT_SUBTABS.has(subKey)) renderReportSubtab(subKey);

  if (targetTab === 'settings') { loadAutoBackupUi(); if (isAdm()) rRemoteInfo(); }
  if (targetTab === 'drive-backup') initDriveBackupTab();
  if (targetTab === 'userwork' && typeof rUserWorkSummary === 'function') rUserWorkSummary();
  if (targetTab === 'po' && typeof rPOs === 'function') rPOs();
}


function amountInWords(amt) {
  var ones = ['','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'];
  var tens = ['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];
  function two(n){ return n < 20 ? ones[n] : tens[Math.floor(n/10)] + (n%10 ? '-' + ones[n%10] : ''); }
  function three(n){ var h = Math.floor(n/100), r = n%100; return (h ? ones[h] + ' Hundred' : '') + (h && r ? ' ' : '') + (r ? two(r) : ''); }
  function words(n){
    if(!n) return 'Zero';
    var out = [], cr = Math.floor(n/10000000); n %= 10000000;
    if(cr) out.push(words(cr) + ' Crore');
    var lk = Math.floor(n/100000); n %= 100000;
    if(lk) out.push(two(lk) + ' Lakh');
    var th = Math.floor(n/1000); n %= 1000;
    if(th) out.push(two(th) + ' Thousand');
    if(n) out.push(three(n));
    return out.join(' ').trim();
  }
  var val = Math.max(0, Math.round((Number(amt)||0)*100)/100);
  var tk = Math.floor(val), ps = Math.round((val - tk)*100);
  if(!tk && !ps) return 'Zero Taka Only';
  return ((tk ? words(tk) + ' Taka' : '') + (tk && ps ? ' and ' : '') + (ps ? two(ps) + ' Paisa' : '') + ' Only').trim();
}
function calcLineTotal(i) {
  var price = Number(i.price) || 0, qty = Number(i.qty) || 0;
  var dp = Math.min(100, Math.max(0, Number(i.discPct) || 0));
  return Number((price * qty * (1 - dp / 100)).toFixed(2));
}
function getInvBreakdown(s) {
  var visitAmt = Number(s.visit) || 0;
  var gross = (s.items || []).reduce(function(a,i){ return a + calcLineTotal(i); }, 0) + visitAmt;
  var disc = Number(s.discount) || 0;
  var totalAmt = gross > 0 ? gross : (Number(s.total)||0) + disc;
  var netBill = Math.max(0, totalAmt - disc);
  var prevDue = Number(s.prevDue) || 0;
  if (typeof s.prevDue !== 'number' && s.customerId) {
    var c = DB.customers.find(function(x){ return x.id === s.customerId; });
    if (c) {
      var ts = new Date(s.date).getTime();
      var priorSalesDue = DB.sales.filter(function(x){ return x.customerId === c.id && x.id !== s.id && new Date(x.date).getTime() < ts; }).reduce(function(a,x){ return a + (Number(x.due)||0); }, 0);
      var priorPaid = DB.dueHistory.filter(function(h){ return h.customerId === c.id && new Date(h.date).getTime() <= ts; }).reduce(function(a,h){ return a + (Number(h.amount)||0); }, 0);
      prevDue = Math.max(0, (Number(c.openingDue)||0) + priorSalesDue - priorPaid);
    }
  }
  var totalDue = netBill + prevDue;
  var cashAmt = Number(s.paid != null ? s.paid : s.total) || 0;
  var curBal = Math.max(0, totalDue - cashAmt);
  return { visitAmt: visitAmt, totalAmt: totalAmt, disc: disc, netBill: netBill, prevDue: prevDue, totalDue: totalDue, cashAmt: cashAmt, curBal: curBal, inWords: amountInWords(totalDue > 0 ? totalDue : netBill) };
}
function buildInvHtml(s) {
  const b = getInvBreakdown(s);
  const hasItemDisc = (s.items || []).some(i => Number(i.discPct) > 0);
  const rows = (s.items || []).map((i, idx) => {
    const m = medOf(i.id), br = i.brand ?? m.brand ?? '', gen = i.generic ?? m.generic ?? '';
    const dp = Math.min(100, Math.max(0, Number(i.discPct) || 0));
    return `<tr>
      <td class="c" style="width:28px">${idx + 1}</td>
      <td>${esc(i.name)}<span class="pos-only-sub" style="display:none;font-size:9px;color:#475569">${br ? '<br>' + esc(br) : ''}${dp > 0 ? ' (-' + dp + '%)' : ''}</span></td>
      <td class="pos-hide">${esc(br || '-')}</td>
      <td class="pos-hide">${esc(gen || '-')}</td>
      <td class="r">${i.qty}</td>
      <td class="r">${i.price}</td>
      ${hasItemDisc ? `<td class="r pos-hide">${dp > 0 ? dp + '%' : '-'}</td>` : ''}
      <td class="r">${calcLineTotal(i).toFixed(2)}</td>
    </tr>`;
  }).join('') + (b.visitAmt > 0 ? `<tr><td class="c">${(s.items || []).length + 1}</td><td>Visit / Consultation Fee</td><td class="pos-hide">-</td><td class="pos-hide">-</td><td class="r">1</td><td class="r">${b.visitAmt.toFixed(2)}</td>${hasItemDisc ? '<td class="r pos-hide">-</td>' : ''}<td class="r">${b.visitAmt.toFixed(2)}</td></tr>` : '');
  return `
    <div style="margin-bottom:6px"><b>${esc(s.id)}</b> | ${new Date(s.date).toLocaleString()} | <b>By:</b> ${esc(byTextLabel(s))}<br>Client: ${esc(s.customerCode ? s.customerCode + ' - ' : '')}${esc(s.customerName)}${s.customerPhone ? ' (' + esc(s.customerPhone) + ')' : ''}</div>
    <table><thead><tr><th class="c" style="width:28px">SL</th><th>Item</th><th class="pos-hide">Brand</th><th class="pos-hide">Generic</th><th class="r">Qty</th><th class="r">Rate</th>${hasItemDisc ? '<th class="r pos-hide">Dis%</th>' : ''}<th class="r">Total</th></tr></thead><tbody>${rows}</tbody></table>
    <div style="display:flex;justify-content:flex-end;margin-top:10px">
      <table style="width:260px;max-width:100%;margin-top:0;font-size:12px">
        <tr><td>Total Amount</td><td class="r">৳${b.totalAmt.toFixed(2)}</td></tr>
        <tr><td>Discount</td><td class="r">৳${b.disc.toFixed(2)}</td></tr>
        <tr><td>Previous Due</td><td class="r">৳${b.prevDue.toFixed(2)}</td></tr>
        <tr style="background:#f1f5f9"><th>Total Due</th><th class="r">৳${b.totalDue.toFixed(2)}</th></tr>
        <tr><td style="color:#059669">Cash Amount (${esc(s.method || 'Cash')})</td><td class="r" style="color:#059669;font-weight:700">৳${b.cashAmt.toFixed(2)}</td></tr>
        <tr style="background:${b.curBal > 0 ? '#fef2f2' : '#ecfdf5'}"><th>Current Balance</th><th class="r" style="color:${b.curBal > 0 ? '#dc2626' : '#059669'}">৳${b.curBal.toFixed(2)}</th></tr>
      </table>
    </div>
    <div class="c" style="margin-top:8px;font-size:10.5px;color:#475569;border-top:1px dashed #cbd5e1;padding-top:4px">Thank you for choosing us! Wishing you good health.</div>
    <div style="margin-top:8px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;padding:8px;font-size:11.5px">
      <b style="color:#0f766e">In Words:</b> ${esc(b.inWords)}
    </div>
    <div class="c" style="margin-top:8px;font-size:9px;color:#64748b">MSR IT · 01315789192</div>`;
}

function getPurBreakdown(p) {
  var gross = (p.items || []).reduce(function(a, i) { return a + calcLineTotal(i); }, 0);
  var disc = Number(p.discount) || 0;
  var totalAmt = gross > 0 ? gross : (Number(p.total ?? p.totalCost) || 0) + disc;
  var netBill = Math.max(0, totalAmt - disc);
  var prevDue = Number(p.prevDue) || 0;
  if (typeof p.prevDue !== 'number' && p.supplierId) {
    var sup = (DB.suppliers || []).find(function(x) { return x.id === p.supplierId; });
    if (sup) {
      var ts = new Date(p.date).getTime();
      var priorPurDue = (DB.purchases || []).filter(function(x) { return x.supplierId === sup.id && x.id !== p.id && new Date(x.date).getTime() < ts; }).reduce(function(a, x) { return a + (Number(x.due) || 0); }, 0);
      var priorPaid = (DB.supplierPayments || []).filter(function(h) { return h.supplierId === sup.id && new Date(h.date).getTime() <= ts; }).reduce(function(a, h) { return a + (Number(h.amount) || 0); }, 0);
      prevDue = Math.max(0, (Number(sup.openingDue) || 0) + priorPurDue - priorPaid);
    }
  }
  var totalDue = netBill + prevDue;
  var paidAmt = Number(p.paid != null ? p.paid : netBill) || 0;
  var curBal = Math.max(0, totalDue - paidAmt);
  return { totalAmt: totalAmt, disc: disc, netBill: netBill, prevDue: prevDue, totalDue: totalDue, paidAmt: paidAmt, curBal: curBal, inWords: amountInWords(totalDue > 0 ? totalDue : netBill) };
}

function buildPurHtml(p) {
  const b = getPurBreakdown(p);
  const sup = (DB.suppliers || []).find(x => x.id === p.supplierId) || {};
  const hasItemDisc = (p.items || []).some(i => Number(i.discPct) > 0);
  const rows = (p.items || []).map((i, idx) => {
    const m = medOf(i.id), br = i.brand ?? m.brand ?? '', gen = i.generic ?? m.generic ?? '';
    const dp = Math.min(100, Math.max(0, Number(i.discPct) || 0));
    return `<tr>
      <td class="c" style="width:28px">${idx + 1}</td>
      <td>${esc(i.name)}${i.expiry ? ` <small style="color:#64748b">(Exp:${esc(i.expiry)})</small>` : ''}<span class="pos-only-sub" style="display:none;font-size:9px;color:#475569">${br ? '<br>' + esc(br) : ''}${dp > 0 ? ' (-' + dp + '%)' : ''}</span></td>
      <td class="pos-hide">${esc(br || '-')}</td>
      <td class="pos-hide">${esc(gen || '-')}</td>
      <td class="r">${i.qty}</td>
      <td class="r">${Number(i.price).toFixed(2)}</td>
      ${hasItemDisc ? `<td class="r pos-hide">${dp > 0 ? dp + '%' : '-'}</td>` : ''}
      <td class="r">${calcLineTotal(i).toFixed(2)}</td>
    </tr>`;
  }).join('');
  return `
    <div style="margin-bottom:6px"><b>${esc(p.voucherNo)}</b>${p.poNo ? ' (<b>' + esc(p.poNo) + '</b>)' : ''} | ${new Date(p.date).toLocaleString()} | <b>By:</b> ${esc(byTextLabel(p))}<br>Supplier: ${esc(p.supplierCode ? p.supplierCode + ' - ' : (sup.code ? sup.code + ' - ' : ''))}${esc(p.supplierName || sup.name || '-')}${sup.company ? ' [' + esc(sup.company) + ']' : ''}${sup.phone ? ' (' + esc(sup.phone) + ')' : ''}</div>
    <table><thead><tr><th class="c" style="width:28px">SL</th><th>Item</th><th class="pos-hide">Brand</th><th class="pos-hide">Generic</th><th class="r">Qty</th><th class="r">Rate</th>${hasItemDisc ? '<th class="r pos-hide">Dis%</th>' : ''}<th class="r">Total</th></tr></thead><tbody>${rows}</tbody></table>
    <div style="display:flex;justify-content:flex-end;margin-top:10px">
      <table style="width:260px;max-width:100%;margin-top:0;font-size:12px">
        <tr><td>Total Amount</td><td class="r">৳${b.totalAmt.toFixed(2)}</td></tr>
        <tr><td>Discount</td><td class="r">৳${b.disc.toFixed(2)}</td></tr>
        <tr><td>Previous Due</td><td class="r">৳${b.prevDue.toFixed(2)}</td></tr>
        <tr style="background:#f1f5f9"><th>Total Payable</th><th class="r">৳${b.totalDue.toFixed(2)}</th></tr>
        <tr><td style="color:#059669">Paid Amount (${esc(p.account || 'Cash')})</td><td class="r" style="color:#059669;font-weight:700">৳${b.paidAmt.toFixed(2)}</td></tr>
        <tr style="background:${b.curBal > 0 ? '#fef2f2' : '#ecfdf5'}"><th>Current Balance</th><th class="r" style="color:${b.curBal > 0 ? '#dc2626' : '#059669'}">৳${b.curBal.toFixed(2)}</th></tr>
      </table>
    </div>
    <div class="c" style="margin-top:8px;font-size:10.5px;color:#475569;border-top:1px dashed #cbd5e1;padding-top:4px">Purchase Stock Received &amp; Verified.</div>
    <div style="margin-top:8px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;padding:8px;font-size:11.5px">
      <b style="color:#0f766e">In Words:</b> ${esc(b.inWords)}
    </div>
    <div class="c" style="margin-top:8px;font-size:9px;color:#64748b">MSR IT · 01315789192</div>`;
}

function openPrint(title, body, narrow = false) {
  if (!hasPerm('print_share')) return alert('আপনার লাইসেন্স বা ইউজার অ্যাকাউন্টে Print / Share অপশনটি চালু নেই!');
  const disp = getShopDisplay();
  const format = narrow ? 'POS80' : (disp.printFormat || 'A4');
  const isPos = format === 'POS80' || format === 'POS58';
  const hdr = `
    <div class="c" style="border-bottom:2px solid #0f172a;padding-bottom:6px;margin-bottom:8px">
      ${disp.logo ? `<img src="${disp.logo}" alt="Logo" style="max-height:${isPos ? '44px' : '64px'};max-width:170px;object-fit:contain;margin-bottom:3px"><br>` : ''}
      <h2 style="margin:0;font-size:${isPos ? '15px' : '20px'}">${esc(disp.name)}</h2>
      ${disp.address ? `<div style="font-size:11.5px;color:#334155;margin-top:2px">${esc(disp.address)}</div>` : ''}
      ${disp.phone ? `<div style="font-size:11.5px;color:#334155">📞 ${esc(disp.phone)}</div>` : ''}
      <small style="color:#475569">${esc(title)} | ${new Date().toLocaleString()}</small>
    </div>`;
  window.api.printPreview({ title, html: hdr + body, narrow: isPos, format });
}

async function tLock(col, id) {
  if (!isAdm() || !hasPerm('voucher_lock')) return alert('এই লাইসেন্স বা ইউজারে Voucher Lock অনুমোদিত নয়!');
  const r = await window.api.toggleLock({ col, id });
  if (r.ok) { DB = r.db; renderAll(); }
}

function lBtn(col, it) {
  const arg = typeof it.id === 'string' ? `'${it.id}'` : it.id;
  return isAdm()
    ? `<button class="btn-sm ${it.locked ? 'btn-w' : 'btn-k'}" onclick="tLock('${col}',${arg})">${it.locked ? '🔒' : '🔓'}</button>`
    : (it.locked ? '🔒' : '🔓');
}

function getOwnerFallbackName() {
  const list = (Array.isArray(DB.userSummaries) && DB.userSummaries.length)
    ? DB.userSummaries
    : (Array.isArray(USERS) && USERS.length ? USERS : (DB.users || []));
  const adm = list.find(u => u.role === 'Admin') || list[0];
  return adm ? adm.name : 'Shop Owner';
}
function getByName(x) {
  if (!x) return getOwnerFallbackName();
  return String(x.createdByName || x.updatedByName || x.userName || getOwnerFallbackName());
}
function getByInfo(x) {
  const name = getByName(x);
  const via = (x && (x.createdVia || x.updatedVia || x.via)) || '';
  const upd = (x && x.updatedByName && x.createdByName && x.updatedByName !== x.createdByName)
    ? ('Ed: ' + x.updatedByName) : '';
  return { name, via, upd, label: name + (via ? ' (' + via + ')' : '') + (upd ? ' [' + upd + ']' : '') };
}
function byCellHtml(x) {
  const b = getByInfo(x);
  const viaTag = b.via === 'Remote'
    ? '<span class="badge" style="background:#dbeafe;color:#1d4ed8">📱 Remote</span>'
    : b.via === 'Mobile'
    ? '<span class="badge" style="background:#dcfce7;color:#15803d">📱 Mobile</span>'
    : b.via === 'PC'
    ? '<span class="badge" style="background:#f1f5f9;color:#334155">💻 PC</span>'
    : '';
  return `<b>${esc(b.name)}</b>${viaTag ? '<br>' + viaTag : ''}${b.upd ? `<br><small style="color:#64748b">${esc(b.upd)}</small>` : ''}`;
}
function byTextLabel(x) {
  return getByInfo(x).label;
}

function formatLicenseExpMeta() {
  const raw = String((SHOP && SHOP.exp) || (LICENSE_INFO && LICENSE_INFO.exp) || '').trim();
  const up = raw.toUpperCase();
  if (!raw || up === 'UNLICENSED') {
    return { text: 'Exp: Unlicensed', shortText: 'Unlicensed', color: '#fca5a5' };
  }
  if (up === 'LIFETIME') {
    return { text: 'Exp: Lifetime', shortText: 'Lifetime', color: '#86efac' };
  }
  const expMs = new Date(raw + 'T23:59:59').getTime();
  if (isNaN(expMs)) {
    return { text: 'Exp: ' + raw, shortText: raw, color: '#fde68a' };
  }
  const days = Math.ceil((expMs - Date.now()) / 86400000);
  if (days <= 0) {
    return { text: 'Expired: ' + raw, shortText: 'Exp: ' + raw, color: '#fca5a5' };
  }
  return {
    text: 'Exp: ' + raw + ' (' + days + 'd left)',
    shortText: raw + ' (' + days + 'd)',
    color: days <= 15 ? '#fde68a' : '#e2e8f0'
  };
}

function renderLicenseBadges() {
  const meta = formatLicenseExpMeta();
  if ($('lic-exp-badge')) {
    $('lic-exp-badge').innerText = meta.text;
    $('lic-exp-badge').style.color = meta.color;
  }
  if ($('mob-lic-badge')) {
    $('mob-lic-badge').innerText = meta.shortText;
    $('mob-lic-badge').style.color = meta.color;
  }
}

function populatePoDatalist() {
  const list = Array.isArray(DB.purchaseOrders) ? DB.purchaseOrders : [];
  const prio = { Pending: 0, Sent: 1, Received: 2, Cancelled: 3 };
  const sorted = [...list].sort((a, b) => (prio[a.status] ?? 9) - (prio[b.status] ?? 9) || (b.id - a.id));
  const dl = $('pm-po-list');
  if (dl) {
    dl.innerHTML = sorted.map(po => `<option value="${esc(po.poNo)}">${esc(po.poNo)} — ${esc(po.supplierName || '')} (${esc(po.status || 'Pending')}) ৳${(Number(po.total) || 0).toFixed(0)}</option>`).join('');
  }
  ['pm-po-select', 'pur-po-select'].forEach(selId => {
    const sel = $(selId);
    if (!sel) return;
    if (document.activeElement === sel && sel.options.length > 1) return;
    const prev = sel.value;
    sel.innerHTML = '<option value="">-- Select PO Number --</option>' + sorted.map(po =>
      `<option value="${esc(po.poNo)}">${esc(po.poNo)} — ${esc(po.supplierName || '')} [${esc(po.status || 'Pending')}] ৳${(Number(po.total) || 0).toFixed(0)}</option>`
    ).join('');
    if (prev) sel.value = prev;
  });
}

function applyPoToPurchaseForm(po) {
  if (!po) return;
  if ($('pm-edit-id')) $('pm-edit-id').value = '';
  if ($('pm-po-id')) $('pm-po-id').value = po.id;
  if ($('pm-po-no')) $('pm-po-no').value = po.poNo || '';
  if ($('pm-po-select')) $('pm-po-select').value = po.poNo || '';
  if ($('pm-po-badge')) {
    $('pm-po-badge').style.display = 'block';
    $('pm-po-badge').innerText = `✅ Loaded ${po.poNo} (${po.status || 'Pending'}) — সব আইটেম, Qty, Rate, Dis% ও Expire Date Edit করে Save করতে পারবেন।`;
  }
  if ($('pm-title')) $('pm-title').innerText = `🚚 Purchase from ${po.poNo} (Editable)`;
  CART = (po.items || []).map(i => {
    const m = medOf(i.id);
    return {
      ...i,
      brand: i.brand ?? m.brand ?? '',
      generic: i.generic ?? m.generic ?? '',
      expiry: i.expiry || m.expiry || '',
      batch: i.batch || m.batch || '',
      discPct: Number(i.discPct) || 0
    };
  });
  if ($('pm-disc')) $('pm-disc').value = po.discount || 0;
  if (po.supplierId) pickModalParty(po.supplierId);
  rCart();
}

async function loadPoIntoPurchaseModal(poNoArg) {
  const raw = String(poNoArg !== undefined ? poNoArg : ($('pm-po-no')?.value || '')).trim();
  if (!raw) return alert('PO Number লিখুন (যেমন: PO-1001)!');
  const norm = raw.toUpperCase();
  const list = Array.isArray(DB.purchaseOrders) ? DB.purchaseOrders : [];
  const po = list.find(x => String(x.poNo || '').toUpperCase() === norm)
    || list.find(x => String(x.poNo || '').toUpperCase() === ('PO-' + norm));
  if (!po) return alert(`PO Number "${raw}" পাওয়া যায়নি!`);
  if (po.status === 'Cancelled') {
    if (!(await appConfirm(`${po.poNo} অর্ডারটি Cancelled অবস্থায় আছে — তবুও Purchase হিসেবে লোড করবেন?`))) return;
  } else if (po.status === 'Received') {
    if (!(await appConfirm(`${po.poNo} অর্ডারটি আগে থেকেই Received হয়েছে — আবার Edit করে নতুন Purchase করতে চান?`))) return;
  }
  const modalOpen = $('pos-modal') && $('pos-modal').style.display === 'flex' && POS_MODE === 'purchase';
  if (!modalOpen) {
    openPosModal('purchase');
  }
  applyPoToPurchaseForm(po);
}

async function refreshDashboard(showToast = true) {
  const btns = [$('dash-refresh-btn'), $('uw-refresh-btn')].filter(Boolean);
  btns.forEach(b => {
    b.disabled = true;
    b.dataset.origText = b.innerText;
    b.innerText = '⏳ Refreshing...';
  });
  try {
    const prevLogs = Array.isArray(DB.activityLogs) ? DB.activityLogs.length : 0;
    const prevSales = Array.isArray(DB.sales) ? DB.sales.length : 0;
    const freshDb = await window.api.getDB();
    if (freshDb && typeof freshDb === 'object') {
      DB = freshDb;
    }
    if (isAdm() && window.api && typeof window.api.getUsers === 'function') {
      try {
        USERS = await window.api.getUsers();
      } catch {}
    }
    if (window.api && typeof window.api.getLicenseStatus === 'function') {
      try {
        const lst = await window.api.getLicenseStatus();
        if (lst && lst.info) {
          LICENSE_INFO = lst.info;
          if (lst.info.exp) SHOP.exp = lst.info.exp;
        }
      } catch {}
    }
    renderLicenseBadges();
    renderAll();
    if (isAdm() && typeof rUsers === 'function') rUsers();
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const newLogs = Math.max(0, (DB.activityLogs || []).length - prevLogs);
    const newSales = Math.max(0, (DB.sales || []).length - prevSales);
    const infoTxt = `Last Refresh: ${nowTime} · মোট ইউজার কাজ: ${(DB.activityLogs || []).length}`;
    if ($('dash-sync-info')) $('dash-sync-info').innerText = infoTxt;
    if (showToast && $('uw-toast')) {
      const deltaMsg = (newLogs > 0 || newSales > 0)
        ? `✅ Refresh সফল (${nowTime}) — নতুন ${Math.max(newLogs, newSales)}টি কাজ পাওয়া গেছে!`
        : `✅ Refresh সফল (${nowTime}) — সব ইউজারের সর্বশেষ কাজের ফলাফল আপডেট আছে।`;
      $('uw-toast').innerText = deltaMsg;
      $('uw-toast').style.display = 'block';
      clearTimeout(window._uwToastTimer);
      window._uwToastTimer = setTimeout(() => {
        if ($('uw-toast')) $('uw-toast').style.display = 'none';
      }, 4500);
    }
  } catch (err) {
    if ($('dash-sync-info')) $('dash-sync-info').innerText = '⚠️ Refresh failed: ' + (err?.message || err);
  } finally {
    btns.forEach(b => {
      b.disabled = false;
      b.innerText = b.dataset.origText || '↻ Refresh';
    });
  }
}

function rUserWorkSummary() {
  const sumTb = $('uw-summary-tb');
  const feedTb = $('uw-feed-tb');
  if (!sumTb || !feedTb) return;

  const modeEl = $('uw-date-mode');
  const dateValEl = $('uw-date-val');
  const userFilterEl = $('uw-user-f');
  const viaFilterEl = $('uw-via-f');
  const modFilterEl = $('uw-mod-f');
  const searchEl = $('uw-q');
  const mode = modeEl ? modeEl.value : 'today';
  if (dateValEl) {
    dateValEl.style.display = mode === 'custom' ? 'inline-block' : 'none';
    if (!dateValEl.value) dateValEl.value = today();
  }
  const targetDay = mode === 'today' ? today() : (mode === 'custom' ? (dateValEl?.value || today()) : '');

  const userDirectory = Array.isArray(DB.userSummaries) && DB.userSummaries.length
    ? DB.userSummaries
    : (Array.isArray(USERS) && USERS.length ? USERS : (DB.users || []).map(u => ({ id: u.id, name: u.name, username: u.username, role: u.role })));

  if (userFilterEl) {
    const prevVal = userFilterEl.value || 'all';
    const opts = ['<option value="all">All Users</option>'];
    userDirectory.forEach(u => {
      opts.push(`<option value="${esc(u.username || u.name)}">${esc(u.name)} (${esc(u.role)})</option>`);
    });
    userFilterEl.innerHTML = opts.join('');
    if ([...userFilterEl.options].some(o => o.value === prevVal)) userFilterEl.value = prevVal;
  }
  const selectedUser = userFilterEl ? userFilterEl.value : 'all';
  const selectedVia = viaFilterEl ? viaFilterEl.value : 'all';
  const selectedMod = modFilterEl ? modFilterEl.value : 'all';
  const qText = (searchEl?.value || '').trim().toLowerCase();

  const entries = [];
  const logSeen = new Set();
  const logs = Array.isArray(DB.activityLogs) ? DB.activityLogs : [];

  logs.forEach(l => {
    const d = String(l.date || l.at || '').split('T')[0];
    if (targetDay && d !== targetDay) return;
    const uKey = String(l.username || l.userName || 'unknown');
    if (selectedUser !== 'all' && uKey !== selectedUser && String(l.userName) !== selectedUser) return;
    const via = l.via || 'PC';
    if (selectedVia !== 'all' && via !== selectedVia) return;
    const mod = l.module || 'Work';
    if (selectedMod !== 'all' && mod !== selectedMod) return;
    const row = {
      at: l.at || l.date || '',
      userId: l.userId || 0,
      userName: l.userName || 'User',
      username: l.username || uKey,
      role: l.role || 'Staff',
      via,
      module: mod,
      voucherNo: l.voucherNo || '-',
      summary: l.summary || '',
      amount: Number(l.amount) || 0,
      action: l.action || 'Create'
    };
    if (qText && !`${row.userName} ${row.username} ${row.module} ${row.voucherNo} ${row.summary}`.toLowerCase().includes(qText)) return;
    entries.push(row);
    if (l.voucherNo && l.voucherNo !== '-') logSeen.add(l.module + '::' + l.voucherNo);
  });

  const pushFallback = (arr, mod, getV, getAmt, getSum) => {
    if (selectedMod !== 'all' && mod !== selectedMod) return;
    (arr || []).forEach(x => {
      const iso = String(x.updatedAt || x.date || '');
      const d = iso.split('T')[0];
      if (targetDay && d !== targetDay) return;
      const v = String(getV(x) || '-');
      if (v !== '-' && logSeen.has(mod + '::' + v)) return;
      const uName = x.createdByName || (userDirectory[0]?.name || 'Shop Owner');
      const uUser = x.createdByUsername || (userDirectory[0]?.username || 'admin');
      const uRole = x.createdByRole || 'Admin';
      const via = x.createdVia || 'PC';
      if (selectedUser !== 'all' && uUser !== selectedUser && uName !== selectedUser) return;
      if (selectedVia !== 'all' && via !== selectedVia) return;
      const sum = String(getSum(x) || '');
      if (qText && !`${uName} ${uUser} ${mod} ${v} ${sum}`.toLowerCase().includes(qText)) return;
      entries.push({
        at: iso,
        userId: x.createdById || 1,
        userName: uName,
        username: uUser,
        role: uRole,
        via,
        module: mod,
        voucherNo: v,
        summary: sum,
        amount: Number(getAmt(x)) || 0,
        action: 'Create'
      });
    });
  };

  pushFallback(DB.sales, 'Sale', x => x.id, x => x.total, x => (x.customerName || 'Walk-in Client') + ' (' + ((x.items || []).length) + ' items)');
  pushFallback(DB.dueHistory, 'Receipt', x => x.receiptNo, x => x.amount, x => (x.customerName || 'Client') + ' (' + (x.method || 'Cash') + ')');
  pushFallback(DB.purchases, 'Purchase', x => x.voucherNo, x => (x.total ?? x.totalCost ?? 0), x => (x.supplierName || 'Supplier') + (x.poNo ? ' [PO: ' + x.poNo + ']' : ''));
  pushFallback(DB.purchaseOrders, 'Purchase Order', x => x.poNo, x => x.total, x => (x.supplierName || 'Supplier') + ' [' + (x.status || 'Pending') + ']');
  pushFallback(DB.salesReturns, 'Sales Return', x => x.voucherNo, x => x.amount, x => (x.medName || 'Medicine') + ' x' + (x.qty || 0));
  pushFallback(DB.purchaseReturns, 'Purchase Return', x => x.voucherNo, x => x.amount, x => (x.medName || 'Medicine') + ' x' + (x.qty || 0));
  pushFallback(DB.supplierPayments, 'Supplier Pay', x => x.voucherNo, x => x.amount, x => (x.supplierName || 'Supplier'));
  pushFallback(DB.expenses, 'Expense', x => x.voucherNo, x => x.amount, x => x.title || 'Expense');
  pushFallback(DB.incomes, 'Extra Income', x => x.voucherNo, x => x.amount, x => x.title || 'Income');
  pushFallback(DB.transfers, 'Transfer', x => x.voucherNo, x => x.amount, x => (x.fromAccount || '') + ' -> ' + (x.toAccount || ''));
  pushFallback(DB.ownerLedger, 'Personal Account', x => x.voucherNo, x => x.amount, x => (x.type === 'out' ? 'Withdraw: ' : 'Cash In: ') + (x.title || ''));
  pushFallback(DB.salaryRecords, 'Salary', x => x.voucherNo, x => x.paidAmount, x => (x.employeeName || 'Staff') + ' (' + (x.month || '') + ')');
  pushFallback(DB.prescriptions, 'Prescription', x => x.id, () => 0, x => (x.patientName || 'Patient'));

  entries.sort((a, b) => String(b.at).localeCompare(String(a.at)));

  const statsMap = new Map();
  if (selectedVia === 'all' && selectedMod === 'all' && !qText) {
    userDirectory.forEach(u => {
      const k = String(u.username || u.name);
      if (selectedUser !== 'all' && k !== selectedUser && String(u.name) !== selectedUser) return;
      statsMap.set(k, {
        userName: u.name,
        username: k,
        role: u.role || 'Staff',
        vias: new Set(),
        salesCnt: 0,
        salesAmt: 0,
        rcAmt: 0,
        purAmt: 0,
        expPayAmt: 0,
        otherCnt: 0,
        totalCnt: 0,
        lastAt: ''
      });
    });
  }

  entries.forEach(en => {
    const k = String(en.username || en.userName);
    if (!statsMap.has(k)) {
      statsMap.set(k, {
        userName: en.userName,
        username: k,
        role: en.role || 'Staff',
        vias: new Set(),
        salesCnt: 0,
        salesAmt: 0,
        rcAmt: 0,
        purAmt: 0,
        expPayAmt: 0,
        otherCnt: 0,
        totalCnt: 0,
        lastAt: ''
      });
    }
    const st = statsMap.get(k);
    if (en.action !== 'Delete') {
      if (en.module === 'Sale') { st.salesCnt += 1; st.salesAmt += en.amount; }
      else if (en.module === 'Receipt') { st.rcAmt += en.amount; }
      else if (en.module === 'Purchase') { st.purAmt += en.amount; }
      else if (en.module === 'Expense' || en.module === 'Supplier Pay' || en.module === 'Salary') { st.expPayAmt += en.amount; }
      else { st.otherCnt += 1; }
    }
    st.vias.add(en.via || 'PC');
    st.totalCnt += 1;
    if (!st.lastAt || String(en.at) > st.lastAt) st.lastAt = String(en.at);
  });

  const statsList = Array.from(statsMap.values());
  window.__pcLastWorkReport = { targetDay: targetDay || 'All Dates', selectedUser, statsList, entries };

  const sumRows = statsList.map(st => {
    const viaTxt = Array.from(st.vias).join(', ') || '-';
    const lastTxt = st.lastAt ? new Date(st.lastAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-';
    return `<tr>
      <td><b>${esc(st.userName)}</b><br><small style="color:#64748b">@${esc(st.username)}</small></td>
      <td><span class="badge ${st.role === 'Admin' ? 'b-ok' : 'b-w'}">${esc(st.role)}</span></td>
      <td>${esc(viaTxt)}</td>
      <td style="text-align:right"><b>৳ ${st.salesAmt.toFixed(2)}</b><br><small style="color:#64748b">${st.salesCnt} inv</small></td>
      <td style="text-align:right;color:var(--ok);font-weight:700">৳ ${st.rcAmt.toFixed(2)}</td>
      <td style="text-align:right;color:#0284c7;font-weight:700">৳ ${st.purAmt.toFixed(2)}</td>
      <td style="text-align:right;color:var(--w);font-weight:700">৳ ${st.expPayAmt.toFixed(2)}</td>
      <td style="text-align:center">${st.otherCnt}</td>
      <td style="text-align:center"><b>${st.totalCnt}</b></td>
      <td><small>${esc(lastTxt)}</small></td>
    </tr>`;
  }).join('');

  sumTb.innerHTML = sumRows || '<tr><td colspan="10">কোনো ইউজার ডাটা নেই</td></tr>';

  feedTb.innerHTML = entries.slice(0, 200).map(en => {
    const tStr = en.at ? new Date(en.at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';
    const viaBadge = en.via === 'Remote'
      ? '<span class="badge" style="background:#dbeafe;color:#1d4ed8">📱 Remote</span>'
      : '<span class="badge" style="background:#f1f5f9;color:#334155">💻 PC</span>';
    return `<tr>
      <td><small>${esc(tStr)}</small></td>
      <td><b>${esc(en.userName)}</b></td>
      <td>${viaBadge}</td>
      <td><b>${esc(en.module)}</b></td>
      <td style="font-family:monospace">${esc(en.voucherNo)}</td>
      <td><small>${esc(en.summary)}</small></td>
      <td style="text-align:right;font-weight:700">${en.amount > 0 ? '৳ ' + en.amount.toFixed(2) : '-'}</td>
    </tr>`;
  }).join('') || '<tr><td colspan="7">সিলেক্ট করা সময়ে কোনো ইউজারের কাজ পাওয়া যায়নি — <b>↻ Refresh</b> চাপুন</td></tr>';
}

function printUserWorkReport() {
  const rep = window.__pcLastWorkReport || { targetDay: today(), statsList: [], entries: [] };
  const sumRows = rep.statsList.map(st => `<tr><td><b>${esc(st.userName)}</b> (@${esc(st.username)})</td><td>${esc(st.role)}</td><td>${esc(Array.from(st.vias).join(', ') || '-')}</td><td class="r">৳${st.salesAmt.toFixed(2)} (${st.salesCnt})</td><td class="r">৳${st.rcAmt.toFixed(2)}</td><td class="r">৳${st.purAmt.toFixed(2)}</td><td class="r">৳${st.expPayAmt.toFixed(2)}</td><td class="c">${st.totalCnt}</td></tr>`).join('') || '<tr><td colspan="8">No data</td></tr>';
  const detRows = rep.entries.slice(0, 400).map(en => `<tr><td>${esc(en.at ? new Date(en.at).toLocaleString() : '-')}</td><td><b>${esc(en.userName)}</b></td><td>${esc(en.via)}</td><td>${esc(en.module)}</td><td>${esc(en.voucherNo)}</td><td>${esc(en.summary)}</td><td class="r">${en.amount > 0 ? '৳' + en.amount.toFixed(2) : '-'}</td></tr>`).join('') || '<tr><td colspan="7">No records</td></tr>';
  openPrint('All Users Work Report (' + rep.targetDay + ')', `
    <p><b>Filter Date:</b> ${esc(rep.targetDay)} &nbsp;|&nbsp; <b>Total Tasks:</b> ${rep.entries.length}</p>
    <h3>User-wise Summary</h3>
    <table><thead><tr><th>User</th><th>Role</th><th>Via</th><th class="r">Sales</th><th class="r">Receipts</th><th class="r">Purchase</th><th class="r">Exp/Pay</th><th class="c">Tasks</th></tr></thead><tbody>${sumRows}</tbody></table>
    <h3 style="margin-top:14px">Detailed Task Report (কোন কাজ কোন ইউজার করেছে)</h3>
    <table><thead><tr><th>Time</th><th>User</th><th>Via</th><th>Module</th><th>Voucher</th><th>Details</th><th class="r">Amount</th></tr></thead><tbody>${detRows}</tbody></table>`);
}

function shareUserWorkReport() {
  const rep = window.__pcLastWorkReport || { targetDay: today(), statsList: [], entries: [] };
  const lines = [
    `*${getShopDisplay().name}* — ALL USERS WORK REPORT (${rep.targetDay})`,
    ...rep.statsList.map(st => `• ${st.userName} (${st.role}): Sales ৳${st.salesAmt.toFixed(2)} | Rcpt ৳${st.rcAmt.toFixed(2)} | Pur ৳${st.purAmt.toFixed(2)} | Exp/Pay ৳${st.expPayAmt.toFixed(2)} | Work: ${st.totalCnt}`),
    '----------------------------------',
    ...rep.entries.slice(0, 40).map(en => `${en.userName} (${en.via}) | ${en.module} | ${en.voucherNo} | ${en.summary}${en.amount > 0 ? ' | ৳' + en.amount.toFixed(2) : ''}`)
  ].join('\n');
  openShareModal({ title: 'All Users Work Report (' + rep.targetDay + ')', text: lines, printFn: printUserWorkReport });
}

function exportUserWorkHtmlFile() {
  rUserWorkSummary();
  const rep = window.__pcLastWorkReport || { targetDay: today(), statsList: [], entries: [] };
  const shop = getShopDisplay();
  const sumRows = rep.statsList.map(st => `<tr><td><b>${esc(st.userName)}</b> <small>@${esc(st.username)}</small></td><td>${esc(st.role)}</td><td>${esc(Array.from(st.vias).join(', ') || '-')}</td><td class="r">৳ ${st.salesAmt.toFixed(2)} (${st.salesCnt})</td><td class="r">৳ ${st.rcAmt.toFixed(2)}</td><td class="r">৳ ${st.purAmt.toFixed(2)}</td><td class="r">৳ ${st.expPayAmt.toFixed(2)}</td><td class="c">${st.otherCnt}</td><td class="c"><b>${st.totalCnt}</b></td></tr>`).join('') || '<tr><td colspan="9">No user data</td></tr>';
  const detRows = rep.entries.map(en => `<tr><td>${esc(en.at ? new Date(en.at).toLocaleString() : '-')}</td><td><b>${esc(en.userName)}</b></td><td>${esc(en.via)}</td><td>${esc(en.module)}</td><td style="font-family:monospace">${esc(en.voucherNo)}</td><td>${esc(en.summary)}</td><td class="r">${en.amount > 0 ? '৳ ' + en.amount.toFixed(2) : '-'}</td></tr>`).join('') || '<tr><td colspan="7">No records</td></tr>';
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>User Work Report - ${esc(shop.name)}</title><style>body{font-family:'Segoe UI',sans-serif;background:#f8fafc;color:#0f172a;padding:20px;margin:0}h1{margin:0 0 4px;color:#0f766e;font-size:22px}.meta{color:#475569;font-size:13px;margin-bottom:16px}.card{background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:16px;margin-bottom:16px;overflow-x:auto}table{width:100%;border-collapse:collapse;font-size:13px}th,td{padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:left}th{background:#f1f5f9;font-size:11.5px;text-transform:uppercase}.r{text-align:right}.c{text-align:center}@media print{body{background:#fff;padding:0}.no-print{display:none}}</style></head><body><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:10px"><div><h1>${esc(shop.name)} — All Users Work Results</h1><div class="meta">Date Scope: <b>${esc(rep.targetDay)}</b> · Total Records: <b>${rep.entries.length}</b> · Generated: ${esc(new Date().toLocaleString())}</div></div><button class="no-print" onclick="window.print()" style="background:#0f766e;color:#fff;border:none;padding:8px 14px;border-radius:8px;font-weight:700;cursor:pointer">🖨️ Print Report</button></div><div class="card"><h3 style="margin-top:0">User-wise Work Summary</h3><table><thead><tr><th>User</th><th>Role</th><th>Via</th><th class="r">Sales</th><th class="r">Receipts</th><th class="r">Purchase</th><th class="r">Exp/Pay</th><th class="c">Other</th><th class="c">Total Work</th></tr></thead><tbody>${sumRows}</tbody></table></div><div class="card"><h3 style="margin-top:0">Detailed User Activity Feed</h3><table><thead><tr><th>Time</th><th>User</th><th>Via</th><th>Module</th><th>Voucher</th><th>Details</th><th class="r">Amount</th></tr></thead><tbody>${detRows}</tbody></table></div></body></html>`;
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `user-work-results-${today()}.html`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}

function renderAll() {
  rebuildMedIndex();
  const td = today();
  let tSaleAmt = 0, tSaleProf = 0, tE = 0, tI = 0, tP = 0;
  const sales = DB.sales || [];
  for (let i = 0; i < sales.length; i++) {
    const s = sales[i];
    if ((s.date || '').startsWith(td)) { tSaleAmt += Number(s.total) || 0; tSaleProf += Number(s.profit) || 0; }
  }
  const exps = DB.expenses || [];
  for (let i = 0; i < exps.length; i++) {
    if ((exps[i].date || '').startsWith(td)) tE += Number(exps[i].amount) || 0;
  }
  const incs = DB.incomes || [];
  for (let i = 0; i < incs.length; i++) {
    if ((incs[i].date || '').startsWith(td)) tI += Number(incs[i].amount) || 0;
  }
  const purs = DB.purchases || [];
  for (let i = 0; i < purs.length; i++) {
    if ((purs[i].date || '').startsWith(td)) tP += Number(purs[i].total ?? purs[i].totalCost) || 0;
  }

  const bals = getAllAccBalances();
  let stkVal = 0, lowCnt = 0, lowPcs = 0, expCnt = 0, expPcs = 0;
  const meds = DB.medicines || [];
  for (let i = 0; i < meds.length; i++) {
    const m = meds[i];
    const pcs = Number(m.stockPcs) || 0;
    stkVal += (Number(m.buyPrice) || 0) * pcs;
    if (!m.isCatalog || pcs > 0) {
      if (pcs < 20) { lowCnt++; lowPcs += pcs; }
      if (m.expiry && dUntil(m.expiry) <= 30) { expCnt++; expPcs += pcs; }
    }
  }
  let custDue = 0, supDue = 0;
  const custs = DB.customers || [];
  for (let i = 0; i < custs.length; i++) custDue += Number(custs[i].due) || 0;
  const sups = DB.suppliers || [];
  for (let i = 0; i < sups.length; i++) supDue += Number(sups[i].due) || 0;

  if ($('st-sales')) $('st-sales').innerText = '৳ ' + tSaleAmt.toFixed(2);
  if ($('st-profit')) $('st-profit').innerText = '৳ ' + (tSaleProf + tI - tE).toFixed(2);
  if ($('st-exp')) $('st-exp').innerText = '৳ ' + tE.toFixed(2);
  if ($('st-pur')) $('st-pur').innerText = '৳ ' + tP.toFixed(2);
  if ($('st-cash')) $('st-cash').innerText = '৳ ' + bals.Cash.toFixed(2);
  if ($('st-bkash')) $('st-bkash').innerText = '৳ ' + bals.bKash.toFixed(2);
  if ($('st-nagad')) $('st-nagad').innerText = '৳ ' + bals.Nagad.toFixed(2);
  if ($('st-rocket')) $('st-rocket').innerText = '৳ ' + bals.Rocket.toFixed(2);
  if ($('st-bank')) $('st-bank').innerText = '৳ ' + bals.Bank.toFixed(2);
  if ($('st-stkval')) $('st-stkval').innerText = '৳ ' + stkVal.toFixed(2);
  if ($('st-due')) $('st-due').innerText = '৳ ' + custDue.toFixed(2);
  if ($('st-supdue')) $('st-supdue').innerText = '৳ ' + supDue.toFixed(2);
  if ($('st-low')) $('st-low').innerText = lowCnt;
  if ($('st-low-pcs')) $('st-low-pcs').innerText = `${lowPcs} Pcs · View List`;
  if ($('st-expd')) $('st-expd').innerText = expCnt;
  if ($('st-expd-pcs')) $('st-expd-pcs').innerText = `${expPcs} Pcs · View List`;

  rPersonalAccountDash();
  updateRxMedCount();
  markAllTabsDirty();
  if (ACTIVE_TAB && ACTIVE_TAB !== 'dashboard') {
    renderTabContent(ACTIVE_TAB);
  }
}

// SHARED POS POPUP
function openPosModal(mode, editId = null) {
  POS_MODE = mode; SEL_MED = null; CART = [];
  $('pm-edit-id').value = editId || '';
  if ($('pm-po-id')) $('pm-po-id').value = '';
  if ($('pm-po-no')) $('pm-po-no').value = '';
  if ($('pm-po-select')) $('pm-po-select').value = '';
  if ($('pm-po-badge')) { $('pm-po-badge').style.display = 'none'; $('pm-po-badge').innerText = ''; }
  if ($('pm-po-bar')) $('pm-po-bar').style.display = (mode === 'purchase' && !editId) ? 'block' : 'none';
  if (mode === 'purchase' && typeof populatePoDatalist === 'function') populatePoDatalist();
  $('pm-q').value = ''; $('pe-name').value = ''; $('pe-qty').value = ''; $('pe-price').value = ''; if ($('pe-disc')) $('pe-disc').value = '0'; $('pe-exp').value = ''; $('pe-info').innerText = '';
  $('pm-party-reset').style.display = mode === 'sale' ? 'inline-block' : 'none';
  if ($('pm-visit-wrap')) $('pm-visit-wrap').style.display = mode === 'sale' ? 'flex' : 'none';
  $('pe-exp-wrap').style.display = mode === 'purchase' ? 'block' : 'none';
  $('pm-new-med-btn').style.display = mode === 'purchase' ? 'inline-block' : 'none';
  $('pm-new-med-box').style.display = 'none';
  if ($('pm-scan-bar')) $('pm-scan-bar').style.display = 'block';
  if ($('pm-auto-lbl')) $('pm-auto-lbl').innerText = mode === 'purchase'
    ? '⚡ Auto-Add on Scan (স্ক্যান করলেই নাম, জেনেরিক, এক্সপায়ার সহ অ্যাড হবে)'
    : '⚡ Auto-Add on Scan (স্ক্যান করলেই সেল কার্টে অটো যোগ হবে)';
  if ($('pm-link-new-btn')) $('pm-link-new-btn').style.display = mode === 'purchase' ? 'inline-block' : 'none';
  if ($('pm-scan-status')) $('pm-scan-status').style.display = 'none';
  if ($('pm-link-box')) $('pm-link-box').style.display = 'none';
  if ($('pm-q')) $('pm-q').placeholder = 'Scan Barcode / GS1 QR / Pack Text or Search Name, Generic, Brand...';
  $('pm-title').innerText = mode === 'sale' ? (editId ? `Edit Sale (${editId})` : '🛒 New Sale') : (editId ? 'Edit Purchase' : '🚚 New Purchase');
  $('pm-save-btn').innerText = editId ? 'Update & Print' : 'Complete & Print';

  if (editId) {
    const rec = mode === 'sale' ? DB.sales.find(x => x.id === editId) : DB.purchases.find(x => x.id === editId);
    if (!rec) return;
    if (rec.locked) return alert('ভাউচারটি লক করা আছে! আগে Unlock করুন।');
    CART = rec.items.map(i => { const m = medOf(i.id); return { ...i, brand: i.brand ?? m.brand ?? '', generic: i.generic ?? m.generic ?? '' }; });
    $('pm-no').innerText = mode === 'sale' ? rec.id : rec.voucherNo;
    $('pm-date').value = rec.date.split('T')[0];
    if ($('pm-visit')) $('pm-visit').value = mode === 'sale' ? (rec.visit || 0) : 0;
    $('pm-disc').value = rec.discount || 0;
    $('pm-acc').value = (mode === 'sale' ? rec.method : rec.account) || 'Cash';
    $('pm-paid').value = rec.paid ?? rec.total;
    if (mode === 'sale') {
      $('pm-party-id').value = rec.customerId || ''; $('pm-party-code').value = rec.customerCode || '';
      $('pm-party-name').value = rec.customerName || 'Walk-in Client'; $('pm-party-phone').value = rec.customerPhone || '';
      $('pm-party-badge').innerText = `${rec.customerCode || ''} ${rec.customerName || 'Walk-in Client'}`;
    } else {
      $('pm-party-id').value = rec.supplierId || ''; $('pm-party-code').value = rec.supplierCode || '';
      $('pm-party-name').value = rec.supplierName || ''; $('pm-party-phone').value = '';
      $('pm-party-badge').innerText = `Supplier: ${rec.supplierName}`;
    }
  } else {
    $('pm-no').innerText = mode === 'sale' ? nextC('INV', DB.sales, 'id') : nextC('PUR', DB.purchases, 'voucherNo');
    $('pm-date').value = today(); if ($('pm-visit')) $('pm-visit').value = '0'; $('pm-disc').value = '0'; $('pm-paid').value = ''; $('pm-acc').value = 'Cash';
    resetModalParty();
  }
  openM('pos-modal'); rModalGrid(); rCart(); requestAnimationFrame(() => { try { window.focus(); } catch {} $('pm-q')?.focus(); });
}

function toggleNewMedBox(force) {
  const box = $('pm-new-med-box');
  const show = typeof force === 'boolean' ? force : box.style.display === 'none';
  box.style.display = show ? 'block' : 'none';
  if (show) {
    const d = new Date(); d.setFullYear(d.getFullYear() + 1);
    $('nm-code').value = nextC('MED', DB.medicines);
    $('nm-bat').value = nextC('BAT', DB.medicines, 'batch');
    ['nm-bar','nm-name','nm-brand','nm-gen','nm-buy','nm-sell'].forEach(i => $(i).value = '');
    $('nm-exp').value = d.toISOString().split('T')[0];
    $('nm-box').value = '10'; $('nm-qty').value = '1';
    requestAnimationFrame(() => { try { window.focus(); } catch {} $('nm-name')?.focus(); });
  }
}

async function saveNewMedToPurchase() {
  const code = $('nm-code').value, name = $('nm-name').value.trim(), brand = $('nm-brand').value.trim(), generic = $('nm-gen').value.trim(), expiry = $('nm-exp').value;
  const buyPrice = parseFloat($('nm-buy').value) || 0, sellPrice = parseFloat($('nm-sell').value);
  const qty = parseInt($('nm-qty').value) || 1;
  if (!name || !expiry || isNaN(sellPrice) || qty <= 0) return alert('Item Name, Expire Date, Sell Price ও Buy Qty দিন!');
  DB = await window.api.saveMed({
    id: null, code, barcode: $('nm-bar').value.trim(), name, brand, generic,
    batch: $('nm-bat').value.trim(), expiry, buyPrice, sellPrice, pcsPerBox: parseInt($('nm-box').value) || 10, stockPcs: 0
  });
  const saved = DB.medicines.find(m => m.code === code) || DB.medicines[0];
  if (saved) CART.push({ id: saved.id, name: saved.name, brand: saved.brand || '', generic: saved.generic || '', price: buyPrice, qty, expiry, batch: saved.batch || '', barcode: saved.barcode || '' });
  toggleNewMedBox(false); rModalGrid(); rCart(); updateRxMedCount(); requestAnimationFrame(() => { try { window.focus(); } catch {} $('pm-q')?.focus(); });
}

function resetModalParty() {
  $('pm-party-id').value = ''; $('pm-party-code').value = ''; $('pm-party-q').value = ''; $('pm-party-phone').value = ''; $('pm-party-drop').style.display = 'none';
  if (POS_MODE === 'sale') { $('pm-party-name').value = 'Walk-in Client'; $('pm-party-badge').innerText = 'Client: Walk-in Client'; }
  else { $('pm-party-name').value = ''; $('pm-party-badge').innerText = 'Select Supplier *'; }
}

function searchModalParty() {
  const q = $('pm-party-q').value.trim().toLowerCase(), box = $('pm-party-drop');
  const src = POS_MODE === 'sale' ? DB.customers : DB.suppliers;
  const list = src.filter(x => !q || x.name.toLowerCase().includes(q) || (x.phone || '').includes(q) || (x.code || '').toLowerCase().includes(q)).slice(0, 12);
  box.innerHTML = (POS_MODE === 'sale' ? `<div class="sopt" onclick="resetModalParty()"><b>Walk-in Client</b> (Default)</div>` : '') +
    list.map(x => `<div class="sopt" onclick="pickModalParty(${x.id})"><b>${esc(x.code)}</b> - ${esc(x.name)} (${esc(x.phone || '-')}) <span style="float:right;color:var(--d)">Due:৳${x.due.toFixed(0)}</span></div>`).join('');
  box.style.display = 'block';
}

function pickModalParty(id) {
  const src = POS_MODE === 'sale' ? DB.customers : DB.suppliers, x = src.find(i => i.id === id); if (!x) return;
  $('pm-party-id').value = x.id; $('pm-party-code').value = x.code; $('pm-party-name').value = x.name; $('pm-party-phone').value = x.phone || '';
  $('pm-party-q').value = `${x.code} - ${x.name}`; $('pm-party-badge').innerText = `${x.code} | ${x.name} (Due: ৳${x.due.toFixed(0)})`; $('pm-party-drop').style.display = 'none';
}
document.addEventListener('click', e => {
  if (!e.target.closest('.swrap')) {
    if ($('pm-party-drop')) $('pm-party-drop').style.display = 'none';
    if ($('po-sup-drop')) $('po-sup-drop').style.display = 'none';
    if ($('os-med-drop')) $('os-med-drop').style.display = 'none';
  }
});

function medSearchKey(m) {
  if (!m._sk) {
    m._sk = (String(m.name || '') + '|' + String(m.brand || '') + '|' + String(m.generic || '') + '|' + String(m.barcode || '') + '|' + String(m.code || '') + '|' + String(m.batch || '')).toLowerCase();
  }
  return m._sk;
}

function rModalGrid() {
  const q = $('pm-q').value.trim().toLowerCase();
  const meds = DB.medicines || [];
  const list = [];
  const isPur = POS_MODE === 'purchase';
  for (let i = 0; i < meds.length; i++) {
    const m = meds[i];
    if (!isPur && m.stockPcs <= 0) continue;
    if (q && !medSearchKey(m).includes(q)) continue;
    list.push(m);
    if (list.length >= 60) break;
  }
  $('pm-grid').innerHTML = list.map(m => `
    <div class="mitem ${SEL_MED?.id === m.id ? 'sel' : ''}" data-med-id="${m.id}" onclick="selItem(${m.id})">
      <small style="color:#64748b">${esc(m.code)}${m.brand ? ' | ' + esc(m.brand) : ''}</small>
      <div style="font-weight:700;font-size:12px">${esc(m.name)}</div>
      <div style="font-size:11px;color:#475569">${esc(m.generic || '-')}</div>
      <div style="display:flex;justify-content:space-between;font-size:11.5px;margin-top:3px"><b style="color:var(--p)">৳${POS_MODE === 'sale' ? m.sellPrice : m.buyPrice}</b><span>Stk:${m.stockPcs}</span></div>
    </div>`).join('') || '<p style="font-size:12px;color:#64748b;padding:8px">কোনো আইটেম পাওয়া যায়নি। সার্চ করে খুঁজুন বা + New Item Entry চাপুন।</p>';
}

function selItem(id) {
  const m = MED_BY_ID.get(id) || DB.medicines.find(x => x.id === id); if (!m) return;
  SEL_MED = m; $('pe-name').value = `${m.name}${m.brand ? ' (' + m.brand + ')' : ''}`; $('pe-info').innerText = `(Stk:${m.stockPcs})`;
  $('pe-price').value = POS_MODE === 'sale' ? m.sellPrice : m.buyPrice;
  if ($('pe-disc')) $('pe-disc').value = '0';
  $('pe-exp').value = m.expiry || '';
  $('pe-qty').value = 1; $('pe-qty').focus(); $('pe-qty').select();
  document.querySelectorAll('#pm-grid .mitem.sel').forEach(el => el.classList.remove('sel'));
  const card = document.querySelector(`#pm-grid .mitem[data-med-id="${id}"]`);
  if (card) card.classList.add('sel');
}
let LAST_SCAN_META = null, CAM_STREAM = null, CAM_RAF = null, CAM_LAST_RAW = '', CAM_LAST_AT = 0, CAM_TARGET = 'pos';

function pad2(n) { return n < 10 ? '0' + n : String(n); }
function normYyMmDd(s) {
  if (!/^\d{6}$/.test(s)) return '';
  const yy = parseInt(s.slice(0, 2), 10), mm = parseInt(s.slice(2, 4), 10);
  let dd = parseInt(s.slice(4, 6), 10);
  if (mm < 1 || mm > 12) return '';
  const yyyy = 2000 + yy;
  if (dd === 0) dd = new Date(yyyy, mm, 0).getDate();
  if (dd < 1 || dd > 31) return '';
  return yyyy + '-' + pad2(mm) + '-' + pad2(dd);
}

function extractExpFromText(t) {
  const s = String(t || '').trim();
  let m = s.match(/\b(20[2-4]\d)[-/.](0[1-9]|1[0-2])[-/.](0[1-9]|[12]\d|3[01])\b/);
  if (m) return m[1] + '-' + m[2] + '-' + m[3];
  m = s.match(/\b(0?[1-9]|[12]\d|3[01])[-/.](0?[1-9]|1[0-2])[-/.](20[2-4]\d)\b/);
  if (m) return m[3] + '-' + pad2(parseInt(m[2], 10)) + '-' + pad2(parseInt(m[1], 10));
  m = s.match(/(?:exp(?:iry)?[:.\s-]*)?\b(0?[1-9]|1[0-2])[-/.](20[2-4]\d)\b/i);
  if (m) {
    const mm = parseInt(m[1], 10), yy = parseInt(m[2], 10);
    return yy + '-' + pad2(mm) + '-' + pad2(new Date(yy, mm, 0).getDate());
  }
  m = s.match(/(?:exp(?:iry)?[:.\s-]*)\b(0?[1-9]|1[0-2])[-/.]([2-4]\d)\b/i);
  if (m) {
    const mm = parseInt(m[1], 10), yy = 2000 + parseInt(m[2], 10);
    return yy + '-' + pad2(mm) + '-' + pad2(new Date(yy, mm, 0).getDate());
  }
  const mons = { jan:1, feb:2, mar:3, apr:4, may:5, jun:6, jul:7, aug:8, sep:9, oct:10, nov:11, dec:12 };
  m = s.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s/-]*(20[2-4]\d|[2-4]\d)\b/i);
  if (m) {
    const mm = mons[m[1].slice(0, 3).toLowerCase()], rY = parseInt(m[2], 10), yy = rY < 100 ? 2000 + rY : rY;
    return yy + '-' + pad2(mm) + '-' + pad2(new Date(yy, mm, 0).getDate());
  }
  return '';
}

function parseScanPayload(rawInput) {
  const raw = String(rawInput || '').trim();
  const out = { raw, barcode: '', name: '', generic: '', brand: '', expiry: '', batch: '', price: null };
  if (!raw) return out;
  if (raw.startsWith('{') && raw.endsWith('}')) {
    try {
      const o = JSON.parse(raw);
      return {
        raw,
        barcode: String(o.barcode || o.gtin || o.code || '').trim(),
        name: String(o.name || o.item || '').trim(),
        generic: String(o.generic || '').trim(),
        brand: String(o.brand || o.company || '').trim(),
        expiry: String(o.expiry || o.exp || '').trim(),
        batch: String(o.batch || o.lot || '').trim(),
        price: o.buyPrice != null ? Number(o.buyPrice) : o.price != null ? Number(o.price) : null
      };
    } catch {}
  }
  if (/\(01\)\d{8,14}/.test(raw)) {
    const gtin = (raw.match(/\(01\)(\d{8,14})/) || [])[1] || '';
    const exp = (raw.match(/\(17\)(\d{6})/) || [])[1] || '';
    const bat = (raw.match(/\(10\)([^\x1D(]+)/) || [])[1] || '';
    out.barcode = gtin.length === 14 && gtin.startsWith('0') ? gtin.slice(1) : gtin;
    out.expiry = normYyMmDd(exp);
    out.batch = bat.trim();
    return out;
  }
  const cleanGs1 = raw.replace(/^\x1D+/, '');
  const gM = cleanGs1.match(/^01(\d{14})(?:17(\d{6}))?(?:10([^\x1D]+))?/);
  if (gM && cleanGs1.length >= 18) {
    out.barcode = gM[1].startsWith('0') ? gM[1].slice(1) : gM[1];
    out.expiry = gM[2] ? normYyMmDd(gM[2]) : '';
    out.batch = (gM[3] || '').split('\x1D')[0].trim();
    return out;
  }
  if (/^(MED-\d+|\d{6,14})$/i.test(raw)) {
    out.barcode = raw;
    return out;
  }
  out.expiry = extractExpFromText(raw);
  const bM = raw.match(/(?:batch|lot|b\.?\s*no\.?)[:\s#-]*([A-Z0-9-]{2,18})/i);
  const pM = raw.match(/(?:mrp|price|tk|৳|rate)[:.\s-]*(\d+(?:\.\d{1,2})?)/i);
  out.batch = bM ? bM[1].trim() : '';
  out.price = pM ? Number(pM[1]) : null;
  out.name = raw
    .replace(/(?:exp(?:iry)?[:.\s-]*(?:\d{1,4}[-/.]\d{1,2}(?:[-/.]\d{2,4})?|[a-z]{3,9}[\s/-]*\d{2,4}))/gi, ' ')
    .replace(/(?:batch|lot|b\.?\s*no\.?)[:\s#-]*[A-Z0-9-]{2,18}/gi, ' ')
    .replace(/(?:mrp|price|tk|৳|rate)[:.\s-]*\d+(?:\.\d{1,2})?/gi, ' ')
    .replace(/\s+/g, ' ').trim();
  return out;
}

function findMedByScan(parsed, includeOutOfStock) {
  const meds = DB.medicines || [];
  const allowAll = typeof includeOutOfStock === 'boolean' ? includeOutOfStock : POS_MODE === 'purchase';
  if (parsed.barcode) {
    const bL = parsed.barcode.toLowerCase(), bT = bL.replace(/^0+/, '');
    const m = meds.find(x => (allowAll || x.stockPcs > 0) && (
      (x.barcode && x.barcode.toLowerCase() === bL) ||
      (x.code || '').toLowerCase() === bL ||
      (bT && x.barcode && x.barcode.toLowerCase().replace(/^0+/, '') === bT)
    ));
    if (m) return m;
  }
  const qTxt = [parsed.name, parsed.generic, parsed.brand].filter(Boolean).join(' ').trim();
  if (!qTxt) return null;
  const toks = qTxt.toLowerCase().split(/[\s,/()|+-]+/).filter(t => t.length >= 2);
  if (!toks.length) return null;
  let best = null, bestScore = 0;
  for (let i = 0; i < meds.length; i++) {
    const m = meds[i];
    if (!allowAll && m.stockPcs <= 0) continue;
    const hay = medSearchKey(m);
    let sc = 0;
    for (let j = 0; j < toks.length; j++) {
      if (hay.includes(toks[j])) sc += m.name.toLowerCase().includes(toks[j]) ? 3 : 1;
    }
    if (parsed.name && m.name.toLowerCase() === parsed.name.toLowerCase()) sc += 10;
    if (sc > bestScore) { bestScore = sc; best = m; }
  }
  return bestScore >= Math.min(3, toks.length * 2) ? best : null;
}

function playScanBeep(ok) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC(), osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = ok ? 'sine' : 'triangle';
    osc.frequency.value = ok ? 920 : 320;
    g.gain.value = 0.08;
    osc.connect(g); g.connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + (ok ? 0.09 : 0.16));
  } catch {}
}

function setScanStatus(ok, htmlMsg) {
  const el = $('pm-scan-status');
  if (!el) return;
  el.style.display = 'block';
  el.style.borderColor = ok ? '#10b981' : '#f59e0b';
  el.style.color = ok ? '#065f46' : '#92400e';
  el.innerHTML = htmlMsg;
}

function autoAddPurchaseMed(med, meta) {
  const defExp = (() => { const d = new Date(); d.setFullYear(d.getFullYear() + 1); return d.toISOString().split('T')[0]; })();
  const expiry = (meta && meta.expiry) || med.expiry || defExp;
  const batch = (meta && meta.batch) || med.batch || '';
  const price = (meta && meta.price != null && meta.price >= 0) ? meta.price : (Number(med.buyPrice) || Number(((med.sellPrice || 0) * 0.88).toFixed(2)));
  const ex = CART.find(c => c.id === med.id && (c.expiry || '') === expiry);
  if (ex) { ex.qty += 1; if (price > 0) ex.price = price; if (batch) ex.batch = batch; }
  else CART.push({ id: med.id, name: med.name, brand: med.brand || '', generic: med.generic || '', price, qty: 1, discPct: 0, expiry, batch, barcode: (meta && meta.barcode) || med.barcode || '' });
  SEL_MED = null;
  ['pe-name','pe-qty','pe-price','pe-exp'].forEach(i => { if ($(i)) $(i).value = ''; });
  if ($('pe-disc')) $('pe-disc').value = '0';
  if ($('pe-info')) $('pe-info').innerText = '';
  if ($('pm-link-box')) $('pm-link-box').style.display = 'none';
  if ($('pm-q')) { $('pm-q').value = ''; $('pm-q').focus(); }
  document.querySelectorAll('#pm-grid .mitem.sel').forEach(el => el.classList.remove('sel'));
  rCart(); playScanBeep(true);
  setScanStatus(true, `✅ <b>Auto-Added:</b> ${esc(med.name)} (${esc(med.generic || '-')}) · ${esc(med.brand || '-')} · Buy: ৳${price} · Exp: ${esc(expiry)}${batch ? ' · Bat: ' + esc(batch) : ''}`);
}

function autoAddSaleMed(med) {
  const ex = CART.find(c => c.id === med.id);
  const nextQty = (ex ? ex.qty : 0) + 1;
  if (!$('pm-edit-id')?.value && nextQty > med.stockPcs) {
    playScanBeep(false);
    setScanStatus(false, `⚠️ <b>${esc(med.name)}</b>-এর পর্যাপ্ত স্টক নেই (Available: ${med.stockPcs})`);
    return false;
  }
  const price = Number(med.sellPrice) || 0;
  if (ex) { ex.qty = nextQty; }
  else CART.push({ id: med.id, name: med.name, brand: med.brand || '', generic: med.generic || '', price, qty: 1, discPct: 0, expiry: med.expiry || '', batch: med.batch || '', barcode: med.barcode || '' });
  SEL_MED = null;
  ['pe-name','pe-qty','pe-price','pe-exp'].forEach(i => { if ($(i)) $(i).value = ''; });
  if ($('pe-disc')) $('pe-disc').value = '0';
  if ($('pe-info')) $('pe-info').innerText = '';
  if ($('pm-link-box')) $('pm-link-box').style.display = 'none';
  if ($('pm-q')) { $('pm-q').value = ''; $('pm-q').focus(); }
  document.querySelectorAll('#pm-grid .mitem.sel').forEach(el => el.classList.remove('sel'));
  rCart(); playScanBeep(true);
  setScanStatus(true, `✅ <b>Added to Sale:</b> ${esc(med.name)} (${esc(med.generic || '-')}) · MRP: ৳${price} · Stk: ${med.stockPcs}`);
  return true;
}

function rScanLinkList() {
  const q = ($('pm-link-q')?.value || '').trim().toLowerCase(), box = $('pm-link-list');
  if (!box) return;
  const meds = DB.medicines || [], list = [], isSale = POS_MODE === 'sale';
  for (let i = 0; i < meds.length; i++) {
    const m = meds[i];
    if (isSale && m.stockPcs <= 0) continue;
    if (!q || medSearchKey(m).includes(q)) { list.push(m); if (list.length >= 25) break; }
  }
  box.innerHTML = list.map(m => `<div class="sopt" style="display:flex;justify-content:space-between;align-items:center;gap:6px" onclick="linkScannedBarcode(${m.id})"><span><b>${esc(m.name)}</b> <small>(${esc(m.generic || '-')} · ${esc(m.brand || '-')}${isSale ? ' · Stk:' + m.stockPcs : ''})</small></span><button type="button" class="btn-sm" style="white-space:nowrap">Link &amp; Add</button></div>`).join('') || '<small style="color:#64748b">নাম লিখে সার্চ করুন...</small>';
}

async function linkScannedBarcode(medId) {
  const m = DB.medicines.find(x => x.id === medId);
  if (!m || !LAST_SCAN_META) return;
  const newBar = LAST_SCAN_META.barcode || m.barcode || '';
  if (newBar) {
    m.barcode = newBar; m._sk = '';
    try { DB = await window.api.saveMed({ ...m, barcode: newBar }); } catch {}
  }
  const fresh = DB.medicines.find(x => x.id === medId) || m;
  if (POS_MODE === 'sale') autoAddSaleMed(fresh);
  else autoAddPurchaseMed(fresh, LAST_SCAN_META);
}

function useScannedForNewMed() {
  toggleNewMedBox(true);
  if (!LAST_SCAN_META) return;
  if ($('nm-bar') && LAST_SCAN_META.barcode) $('nm-bar').value = LAST_SCAN_META.barcode;
  if ($('nm-name') && LAST_SCAN_META.name) $('nm-name').value = LAST_SCAN_META.name;
  if ($('nm-gen') && LAST_SCAN_META.generic) $('nm-gen').value = LAST_SCAN_META.generic;
  if ($('nm-brand') && LAST_SCAN_META.brand) $('nm-brand').value = LAST_SCAN_META.brand;
  if ($('nm-exp') && LAST_SCAN_META.expiry) $('nm-exp').value = LAST_SCAN_META.expiry;
  if ($('nm-bat') && LAST_SCAN_META.batch) $('nm-bat').value = LAST_SCAN_META.batch;
  if ($('pm-link-box')) $('pm-link-box').style.display = 'none';
}

function handlePosScan(rawStr) {
  const parsed = parseScanPayload(rawStr);
  const isPur = POS_MODE === 'purchase';
  const med = findMedByScan(parsed, isPur);
  if (med) {
    const autoOn = $('pm-auto-scan') ? $('pm-auto-scan').checked : true;
    if (autoOn) {
      return isPur ? autoAddPurchaseMed(med, parsed) : autoAddSaleMed(med);
    }
    selItem(med.id);
    if (isPur && parsed.expiry && $('pe-exp')) $('pe-exp').value = parsed.expiry;
    if ($('pm-q')) $('pm-q').value = '';
    playScanBeep(true);
    return true;
  }
  if (!isPur && parsed.barcode) {
    const oos = findMedByScan(parsed, true);
    if (oos && oos.stockPcs <= 0) {
      playScanBeep(false);
      setScanStatus(false, `⚠️ <b>${esc(oos.name)}</b>-এর স্টক ০ (Stock: 0)! আগে Purchase-এ স্টক তুলুন।`);
      return false;
    }
  }
  LAST_SCAN_META = parsed;
  playScanBeep(false);
  if (parsed.barcode) {
    if ($('pm-link-code')) $('pm-link-code').innerText = parsed.barcode;
    if ($('pm-link-box')) $('pm-link-box').style.display = 'block';
    if ($('pm-link-q')) { $('pm-link-q').value = parsed.name || ''; rScanLinkList(); $('pm-link-q').focus(); }
    setScanStatus(false, `⚠️ Barcode <b>${esc(parsed.barcode)}</b> এখনো কোনো ওষুধের সাথে লিংক নেই — নিচে থেকে লিংক করুন${isPur ? ' অথবা <b>+ New Item Entry</b> দিন।' : '।'}`);
  } else if (parsed.name && isPur) {
    useScannedForNewMed();
    setScanStatus(false, `⚠️ <b>${esc(parsed.name)}</b> ক্যাটালগে মেলেনি — New Item Entry-তে তথ্য বসানো হয়েছে।`);
  } else {
    setScanStatus(false, `⚠️ "${esc(rawStr)}" খুঁজে পাওয়া যায়নি।`);
  }
  return false;
}
const handlePurchaseScan = handlePosScan;

function handleReturnScan(kind, rawStr) {
  const txt = String(rawStr || '').trim();
  if (!txt) return false;
  const parsed = parseScanPayload(txt);
  const selEl = $(kind + '-med'), qtyEl = $(kind + '-qty'), amtEl = $(kind + '-amt');
  const qEl = $(kind + '-scan-q'), stEl = $(kind + '-scan-status'), autoEl = $(kind + '-auto-scan');
  let med = findMedByScan(parsed, true);
  if (!med && parsed.barcode) {
    const bL = parsed.barcode.toLowerCase();
    med = (DB.medicines || []).find(m => (m.code || '').toLowerCase() === bL || (m.barcode || '').toLowerCase() === bL);
  }
  if (!med) {
    playScanBeep(false);
    if (stEl) { stEl.style.display = 'inline'; stEl.style.color = '#b45309'; stEl.innerText = '⚠️ পাওয়া যায়নি: ' + (parsed.barcode || txt); }
    return false;
  }
  if (selEl) {
    if (!Array.from(selEl.options).some(o => Number(o.value) === med.id)) {
      const opt = document.createElement('option');
      opt.value = String(med.id);
      opt.text = `${med.code} - ${med.name} (${med.brand || '-'})`;
      selEl.appendChild(opt);
    }
    const prevId = Number(selEl.value);
    selEl.value = String(med.id);
    const autoOn = autoEl ? autoEl.checked : true;
    const prevQty = parseInt(qtyEl?.value, 10) || 0;
    const nextQty = autoOn ? (prevId === med.id && prevQty > 0 ? prevQty + 1 : 1) : (prevQty > 0 ? prevQty : 1);
    if (qtyEl) qtyEl.value = String(nextQty);
    let unitPrice = kind === 'sr' ? (Number(med.sellPrice) || 0) : (Number(med.buyPrice) || Number(((med.sellPrice || 0) * 0.88).toFixed(2)));
    if (kind === 'sr' && $('sr-inv')?.value) {
      const inv = DB.sales.find(s => s.id.toUpperCase() === $('sr-inv').value.trim().toUpperCase());
      const invIt = inv && (inv.items || []).find(it => it.id === med.id);
      if (invIt && invIt.price != null) unitPrice = Number(invIt.price) || unitPrice;
    }
    if (amtEl) amtEl.value = (nextQty * unitPrice).toFixed(2);
    if (stEl) {
      stEl.style.display = 'inline';
      stEl.style.color = '#065f46';
      stEl.innerText = `✅ ${med.name} · Qty: ${nextQty} · ৳${amtEl ? amtEl.value : unitPrice}`;
    }
  }
  if (qEl) { qEl.value = ''; qEl.focus(); }
  playScanBeep(true);
  return true;
}

function onBarcode(e) {
  if (e.key !== 'Enter') return;
  const raw = e.target.value.trim();
  if (!raw) return;
  e.preventDefault();
  handlePosScan(raw);
}

async function openCamScanModal(target) {
  if (!hasPerm('barcode_scan')) return alert('আপনার লাইসেন্সে Barcode / Camera Scan অপশনটি চালু নেই!');
  CAM_TARGET = target || 'pos';
  if ($('cam-scan-title')) {
    const lbl = CAM_TARGET === 'sr' ? 'Sales Return' : CAM_TARGET === 'pr' ? 'Purchase Return' : (POS_MODE === 'sale' ? 'Sale' : 'Purchase');
    $('cam-scan-title').innerText = '📷 Camera & Pack Scanner (' + lbl + ')';
  }
  openM('cam-scan-modal');
  if ($('cam-pack-text')) $('cam-pack-text').value = '';
  const msg = $('cam-scan-msg'), vid = $('cam-scan-video'), qrEl = $('cam-scan-qr-reader');
  if (vid) vid.style.display = '';
  if (qrEl) qrEl.style.display = 'none';

  try {
    if (window.__PC_NATIVE__ && typeof window.__PC_NATIVE__.ensureCameraPermission === 'function') {
      const granted = await window.__PC_NATIVE__.ensureCameraPermission();
      if (!granted) {
        if (msg) msg.innerText = 'ক্যামেরা পারমিশন দেওয়া হয়নি — ফোনের Settings থেকে Camera অনুমতি দিন বা নিচের বক্সে লিখুন।';
        return;
      }
    }
  } catch {}

  const onCodeDetected = (rawVal) => {
    const raw = String(rawVal || '').trim(), now = Date.now();
    if (!raw || (raw === CAM_LAST_RAW && now - CAM_LAST_AT <= 2200)) return;
    CAM_LAST_RAW = raw; CAM_LAST_AT = now;
    if (msg) msg.innerText = '📦 Scanned: ' + raw;
    if (CAM_TARGET === 'sr' || CAM_TARGET === 'pr') handleReturnScan(CAM_TARGET, raw);
    else handlePosScan(raw);
    closeCamScanModal();
  };

  if (!('BarcodeDetector' in window) && window.__PC_QR__ && qrEl) {
    if (vid) vid.style.display = 'none';
    qrEl.style.display = 'block';
    if (msg) msg.innerText = '✅ ক্যামেরা চালু — ওষুধের Barcode / DataMatrix / QR সামনে ধরুন...';
    await window.__PC_QR__.startScan('cam-scan-qr-reader', onCodeDetected, (errMsg) => {
      if (msg) msg.innerText = 'ক্যামেরা চালু করা যায়নি (' + (errMsg || 'No Camera') + ') — নিচের বক্স ব্যবহার করুন।';
    });
    return;
  }

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    if (msg) msg.innerText = 'ক্যামেরা পাওয়া যায়নি — নিচের বক্সে তথ্য দিন।';
    return;
  }
  try {
    CAM_STREAM = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    vid.srcObject = CAM_STREAM;
    await vid.play();
    if ('BarcodeDetector' in window) {
      const detector = new BarcodeDetector({ formats: ['ean_13','ean_8','code_128','code_39','upc_a','upc_e','qr_code','data_matrix'] });
      if (msg) msg.innerText = '✅ ক্যামেরা চালু — ওষুধের Barcode / DataMatrix / QR সামনে ধরুন...';
      const loop = async () => {
        if (!CAM_STREAM) return;
        try {
          if (vid.readyState >= 2) {
            const codes = await detector.detect(vid);
            if (codes && codes.length && codes[0].rawValue) {
              onCodeDetected(codes[0].rawValue);
              if (!CAM_STREAM) return;
            }
          }
        } catch {}
        CAM_RAF = requestAnimationFrame(loop);
      };
      CAM_RAF = requestAnimationFrame(loop);
    } else if (msg) {
      msg.innerText = 'ক্যামেরা চালু হয়েছে (অটো-ডিটেক্ট না থাকলে নিচের বক্স বা USB স্ক্যানার ব্যবহার করুন)।';
    }
  } catch (err) {
    if (window.__PC_QR__ && qrEl) {
      if (vid) vid.style.display = 'none';
      qrEl.style.display = 'block';
      await window.__PC_QR__.startScan('cam-scan-qr-reader', onCodeDetected, (errMsg) => {
        if (msg) msg.innerText = 'ক্যামেরা চালু করা যায়নি (' + (errMsg || err.message || 'No Camera') + ') — নিচের বক্স ব্যবহার করুন।';
      });
    } else if (msg) {
      msg.innerText = 'ক্যামেরা চালু করা যায়নি (' + (err.message || 'No Camera') + ') — নিচের বক্স বা USB স্ক্যানার ব্যবহার করুন।';
    }
  }
}

function closeCamScanModal() {
  if (CAM_RAF) { cancelAnimationFrame(CAM_RAF); CAM_RAF = null; }
  if (CAM_STREAM) { CAM_STREAM.getTracks().forEach(t => t.stop()); CAM_STREAM = null; }
  if (window.__PC_QR__ && typeof window.__PC_QR__.stopScan === 'function') {
    try { window.__PC_QR__.stopScan(); } catch {}
  }
  const vid = $('cam-scan-video'), qrEl = $('cam-scan-qr-reader');
  if (vid) { vid.srcObject = null; vid.style.display = ''; }
  if (qrEl) qrEl.style.display = 'none';
  closeM('cam-scan-modal');
}

function submitCamPackText() {
  const txt = ($('cam-pack-text')?.value || '').trim();
  if (!txt) return;
  if (CAM_TARGET === 'sr' || CAM_TARGET === 'pr') handleReturnScan(CAM_TARGET, txt);
  else handlePosScan(txt);
  closeCamScanModal();
}

function openMobilePurScan() {
  openPosModal('purchase');
  setTimeout(() => { if ($('pm-scan-bar')) openCamScanModal('pos'); }, 180);
}

function pePriceFocus() { $('pe-price').focus(); $('pe-price').select(); }
function pePriceKey(e) { if (e.key === 'Enter') { e.preventDefault(); if ($('pe-disc')) { $('pe-disc').focus(); $('pe-disc').select(); } else if (POS_MODE === 'purchase') $('pe-exp').focus(); else addCart(); } }
function peDiscKey(e) { if (e.key === 'Enter') { e.preventDefault(); if (POS_MODE === 'purchase') $('pe-exp').focus(); else addCart(); } }

function addCart() {
  if (!SEL_MED) return alert('আইটেম সিলেক্ট করুন!');
  const qty = parseInt($('pe-qty').value), price = parseFloat($('pe-price').value);
  const discPct = Math.min(100, Math.max(0, parseFloat($('pe-disc')?.value) || 0));
  const expiry = POS_MODE === 'purchase' ? $('pe-exp').value : '';
  if (!qty || qty <= 0 || isNaN(price) || price < 0) return alert('সঠিক Qty ও Price দিন!');
  const ex = CART.find(c => c.id === SEL_MED.id && (POS_MODE !== 'purchase' || (c.expiry || '') === (expiry || '')));
  if (POS_MODE === 'sale' && !$('pm-edit-id').value && (ex ? ex.qty : 0) + qty > SEL_MED.stockPcs) return alert('স্টকে পর্যাপ্ত ওষুধ নেই!');
  if (ex) { ex.qty += qty; ex.price = price; ex.discPct = discPct; if (expiry) ex.expiry = expiry; }
  else CART.push({ id: SEL_MED.id, name: SEL_MED.name, brand: SEL_MED.brand || '', generic: SEL_MED.generic || '', price, qty, discPct, expiry, batch: SEL_MED.batch || '', barcode: SEL_MED.barcode || '' });
  SEL_MED = null; ['pe-name','pe-qty','pe-price','pe-exp'].forEach(i => $(i).value = ''); if ($('pe-disc')) $('pe-disc').value = '0'; $('pe-info').innerText = ''; $('pm-q').focus();
  document.querySelectorAll('#pm-grid .mitem.sel').forEach(el => el.classList.remove('sel'));
  rCart();
}
const getVisit = () => (POS_MODE === 'sale' ? Math.max(0, parseFloat($('pm-visit')?.value) || 0) : 0);
const getNet = () => Math.max(0, CART.reduce((a, c) => a + calcLineTotal(c), 0) + getVisit() - (parseFloat($('pm-disc').value) || 0));
function updCartRow(i) {
  const c = CART[i];
  if (!c) return;
  const sub = $('cart-sub-' + i);
  if (sub) sub.innerText = calcLineTotal(c).toFixed(2);
  $('pm-net').innerText = '৳ ' + getNet().toFixed(2);
  updDue();
}
function rCart() {
  const isPur = POS_MODE === 'purchase';
  $('pm-cart-tb').innerHTML = CART.map((c, i) => `<tr><td>${esc(c.name)}${isPur ? `<div style="display:flex;gap:4px;align-items:center;margin-top:3px;flex-wrap:wrap"><small style="color:#64748b">Exp:</small><input type="date" value="${esc(c.expiry || '')}" onchange="CART[${i}].expiry=this.value" style="width:128px;margin:0;padding:2px 4px;font-size:11px;min-height:26px">${c.batch ? `<small style="color:#64748b">Bat:${esc(c.batch)}</small>` : ''}</div>` : (c.expiry || c.batch) ? `<br><small style="color:#64748b">${c.expiry ? 'Exp:' + esc(c.expiry) : ''}${c.batch ? ' · Bat:' + esc(c.batch) : ''}</small>` : ''}</td><td>${esc(c.brand || '-')}</td><td>${esc(c.generic || '-')}</td><td><input type="number" min="1" value="${c.qty}" oninput="CART[${i}].qty=Math.max(1,parseInt(this.value,10)||1);updCartRow(${i})" style="width:56px;margin:0;padding:3px 4px;font-size:12px;min-height:28px"></td><td><input type="number" step="0.01" min="0" value="${c.price}" oninput="CART[${i}].price=Math.max(0,parseFloat(this.value)||0);updCartRow(${i})" style="width:66px;margin:0;padding:3px 4px;font-size:12px;min-height:28px"></td><td><input type="number" step="0.01" min="0" max="100" value="${Number(c.discPct) || 0}" oninput="CART[${i}].discPct=Math.min(100,Math.max(0,parseFloat(this.value)||0));updCartRow(${i})" style="width:54px;margin:0;padding:3px 4px;font-size:12px;min-height:28px"></td><td id="cart-sub-${i}">${calcLineTotal(c).toFixed(2)}</td><td><button class="btn-d btn-sm" onclick="CART.splice(${i},1);rCart()">×</button></td></tr>`).join('');
  $('pm-net').innerText = '৳ ' + getNet().toFixed(2); updDue();
}
function updDue() {
  const n = getNet(), r = $('pm-paid').value, p = r === '' ? n : parseFloat(r) || 0;
  $('pm-due-prev').innerText = n > p ? `Due: ৳ ${(n - p).toFixed(2)}` : p > n ? `Change: ৳ ${(p - n).toFixed(2)}` : '';
}

async function savePosModal() {
  const visit = getVisit();
  if (!CART.length && visit <= 0) return alert('কার্ট খালি!');
  const discount = parseFloat($('pm-disc').value) || 0, total = getNet(), r = $('pm-paid').value, paid = Math.min(total, r === '' ? total : parseFloat(r) || 0), due = Math.max(0, total - paid);
  const date = $('pm-date').value || today(), acc = $('pm-acc').value, editId = $('pm-edit-id').value;
  if (POS_MODE === 'sale') {
    const customerName = $('pm-party-name').value.trim() || 'Walk-in Client';
    if (due > 0 && customerName === 'Walk-in Client') return alert('বাকি রাখতে কাস্টমার সিলেক্ট করুন!');
    const res = await window.api.saveSale({ id: editId || null, items: CART, discount, visit, total, paid, due, method: acc, date, customerId: Number($('pm-party-id').value) || null, customerCode: $('pm-party-code').value, customerName, customerPhone: $('pm-party-phone').value.trim() });
    if (!res.ok) return alert(res.msg);
    DB = res.db; closeM('pos-modal'); renderAll(); printInv(res.invId);
  } else {
    const supplierId = Number($('pm-party-id').value);
    if (!supplierId) return alert('সাপ্লায়ার সার্চ করে সিলেক্ট করুন!');
    const poId = $('pm-po-id')?.value ? Number($('pm-po-id').value) : null;
    const poNo = ($('pm-po-no')?.value || '').trim();
    const res = await window.api.savePurchase({ id: editId ? Number(editId) : null, poId, poNo, supplierId, items: CART, discount, total, totalCost: total, qty: CART.reduce((a, c) => a + c.qty, 0), paid, due, account: acc, date });
    if (!res.ok) return alert(res.msg);
    if ($('pm-po-id')) $('pm-po-id').value = '';
    if ($('pm-po-no')) $('pm-po-no').value = '';
    if ($('pm-po-badge')) { $('pm-po-badge').style.display = 'none'; $('pm-po-badge').innerText = ''; }
    DB = res.db; closeM('pos-modal'); renderAll(); printPur(res.voucherNo);
  }
}

function fmtItemsSummary(items) {
  return (items || []).slice(0, 2).map(i => {
    const m = medOf(i.id), br = i.brand ?? m.brand ?? '';
    return `${esc(i.name)}${br ? ' [' + esc(br) + ']' : ''} ×${i.qty}`;
  }).join(', ') + ((items || []).length > 2 ? ` +${items.length - 2}` : '');
}

function rSales() {
  const q = $('sales-q').value.trim().toLowerCase(), adm = isAdm(), showProf = hasPerm('profit_view');
  const filtered = q ? DB.sales.filter(s => s.id.toLowerCase().includes(q) || (s.customerName || '').toLowerCase().includes(q) || (s.customerPhone || '').includes(q) || (s.customerCode || '').toLowerCase().includes(q)) : DB.sales;
  const vis = filtered.slice(0, 200);
  $('sales-tb').innerHTML = (vis.map(s => `
    <tr><td>${vNoHtml(s.id)}</td><td>${new Date(s.date).toLocaleDateString()}</td><td>${esc(s.customerCode ? s.customerCode + ' ' : '')}${esc(s.customerName)}</td><td><small>${fmtItemsSummary(s.items)}${Number(s.visit) > 0 ? `${(s.items || []).length ? ' + ' : ''}<b>Visit: ৳${Number(s.visit).toFixed(2)}</b>` : ''}</small></td><td>৳${s.total.toFixed(2)}</td><td>৳${(s.paid ?? s.total).toFixed(2)} / <span style="color:var(--d)">৳${(s.due || 0).toFixed(2)}</span></td>
    ${showProf ? `<td style="color:var(--ok)">৳${(s.profit || 0).toFixed(2)}</td>` : ''}<td>${byCellHtml(s)}</td><td>${lBtn('sales', s)}</td>
    <td><button class="btn-sm btn-k" onclick="printInv('${esc(s.id)}')">🖨️</button> <button class="btn-sm" style="background:#16a34a" onclick="shareInv('${esc(s.id)}')">📤</button> ${!s.locked ? `<button class="btn-sm" onclick="openPosModal('sale','${esc(s.id)}')">Edit</button>` : ''} ${!s.locked && adm ? `<button class="btn-d btn-sm" onclick="delSale('${esc(s.id)}')">Del</button>` : ''}</td></tr>
  `).join('') + (filtered.length > 200 ? `<tr><td colspan="10" style="text-align:center;color:#64748b;font-size:11.5px">Showing latest 200 of ${filtered.length} invoices — use Search to find older bills.</td></tr>` : '')) || '<tr><td colspan="10">তথ্য নেই</td></tr>';
}
async function delSale(id) { if (await appConfirm('ইনভয়েস ডিলিট করবেন?')) { const r = await window.api.delSale(id); if (!r.ok) return alert(r.msg); DB = r.db; renderAll(); } }
function printInv(id) {
  const s = DB.sales.find(x => x.id === id); if (!s) return;
  openPrint(`Sale Invoice ${s.id}`, buildInvHtml(s), false);
}

function rPurchases() {
  const q = $('pur-q').value.trim().toLowerCase(), adm = isAdm();
  const filtered = q ? DB.purchases.filter(p => (p.voucherNo || '').toLowerCase().includes(q) || (p.supplierName || '').toLowerCase().includes(q) || (p.poNo || '').toLowerCase().includes(q)) : DB.purchases;
  const vis = filtered.slice(0, 200);
  $('pur-tb').innerHTML = (vis.map(p => `
    <tr><td>${vNoHtml(p.voucherNo)}${p.poNo ? `<br><small class="badge vno-txt" style="background:#dbeafe;color:#1d4ed8">${esc(p.poNo)}</small>` : ''}</td><td>${new Date(p.date).toLocaleDateString()}</td><td>${esc(p.supplierName)}</td><td><small>${fmtItemsSummary(p.items)}</small></td><td>৳${(p.total ?? p.totalCost).toFixed(2)}</td><td>৳${p.paid}/৳${p.due}</td><td>${byCellHtml(p)}</td><td>${lBtn('purchases', p)}</td>
    <td><button class="btn-sm btn-k" onclick="printPur('${esc(p.voucherNo)}')">🖨️</button> <button class="btn-sm" style="background:#16a34a" onclick="sharePur('${esc(p.voucherNo)}')">📤</button> ${!p.locked ? `<button class="btn-sm" onclick="openPosModal('purchase',${p.id})">Edit</button>` : ''} ${!p.locked && adm ? `<button class="btn-d btn-sm" onclick="delPur(${p.id})">Del</button>` : ''}</td></tr>
  `).join('') + (filtered.length > 200 ? `<tr><td colspan="9" style="text-align:center;color:#64748b;font-size:11.5px">Showing latest 200 of ${filtered.length} vouchers — use Search to narrow.</td></tr>` : '')) || '<tr><td colspan="9">তথ্য নেই</td></tr>';
}
async function delPur(id) { if (await appConfirm('ডিলিট করবেন?')) { const r = await window.api.delPurchase(id); if (!r.ok) return alert(r.msg); DB = r.db; renderAll(); } }
function printPur(vNo) {
  const p = DB.purchases.find(x => x.voucherNo === vNo); if (!p) return;
  openPrint(`Purchase Invoice ${p.voucherNo}`, buildPurHtml(p), false);
}

// PURCHASE ORDERS (SUPPLIER ORDERS - NO STOCK / DUE EFFECT UNTIL RECEIVED)
let PO_CART = [];
let PO_SEL_MED = null;

function openPoModal(editId = null) {
  PO_SEL_MED = null; PO_CART = [];
  if ($('po-edit-id')) $('po-edit-id').value = editId || '';
  ['po-q-med','po-pe-name','po-pe-qty','po-pe-price','po-sup-q','po-m-note'].forEach(i => { if ($(i)) $(i).value = ''; });
  if ($('po-pe-disc')) $('po-pe-disc').value = '0';
  if ($('po-pe-info')) $('po-pe-info').innerText = '';
  if ($('po-sup-drop')) $('po-sup-drop').style.display = 'none';

  if (editId) {
    const po = (DB.purchaseOrders || []).find(x => x.id === Number(editId));
    if (!po) return;
    if (po.locked) return alert('Purchase Order লক করা আছে!');
    PO_CART = (po.items || []).map(i => {
      const m = medOf(i.id);
      return { ...i, brand: i.brand ?? m.brand ?? '', generic: i.generic ?? m.generic ?? '' };
    });
    if ($('po-m-title')) $('po-m-title').innerText = `✏️ Edit Purchase Order (${po.poNo})`;
    if ($('po-m-no')) $('po-m-no').innerText = po.poNo;
    if ($('po-m-date')) $('po-m-date').value = (po.date || today()).split('T')[0];
    if ($('po-m-exp')) $('po-m-exp').value = po.expectedDate || '';
    if ($('po-m-status')) $('po-m-status').value = po.status || 'Pending';
    if ($('po-m-disc')) $('po-m-disc').value = po.discount || 0;
    if ($('po-m-note')) $('po-m-note').value = po.note || '';
    if ($('po-sup-id')) $('po-sup-id').value = po.supplierId || '';
    if ($('po-sup-q')) $('po-sup-q').value = `${po.supplierCode || ''} - ${po.supplierName || ''}`;
    if ($('po-sup-badge')) $('po-sup-badge').innerText = `${po.supplierCode || ''} | ${po.supplierName || ''}`;
  } else {
    if ($('po-m-title')) $('po-m-title').innerText = '📋 New Purchase Order (Supplier Order)';
    if ($('po-m-no')) $('po-m-no').innerText = nextC('PO', DB.purchaseOrders || [], 'poNo');
    if ($('po-m-date')) $('po-m-date').value = today();
    if ($('po-m-exp')) $('po-m-exp').value = '';
    if ($('po-m-status')) $('po-m-status').value = 'Pending';
    if ($('po-m-disc')) $('po-m-disc').value = '0';
    if ($('po-sup-id')) $('po-sup-id').value = '';
    if ($('po-sup-badge')) $('po-sup-badge').innerText = 'Select Supplier *';
  }
  openM('po-modal');
  rPoGrid();
  rPoCart();
  $('po-q-med')?.focus();
}

function searchPoSup() {
  const q = ($('po-sup-q')?.value || '').trim().toLowerCase(), box = $('po-sup-drop');
  if (!box) return;
  const list = (DB.suppliers || []).filter(s => !q || (s.name || '').toLowerCase().includes(q) || (s.company || '').toLowerCase().includes(q) || (s.phone || '').includes(q) || (s.code || '').toLowerCase().includes(q)).slice(0, 14);
  box.innerHTML = list.map(s => `<div class="sopt" onclick="pickPoSup(${s.id})"><b>${esc(s.code)}</b> - ${esc(s.name)}${s.company ? ' (' + esc(s.company) + ')' : ''} <small style="color:#64748b">${esc(s.phone || '-')}</small></div>`).join('') || '<div class="sopt">সাপ্লায়ার পাওয়া যায়নি</div>';
  box.style.display = 'block';
}

function pickPoSup(id) {
  const s = (DB.suppliers || []).find(x => x.id === id);
  if (!s) return;
  if ($('po-sup-id')) $('po-sup-id').value = s.id;
  if ($('po-sup-q')) $('po-sup-q').value = `${s.code} - ${s.name}`;
  if ($('po-sup-badge')) $('po-sup-badge').innerText = `${s.code} | ${s.name}${s.phone ? ' (' + s.phone + ')' : ''}`;
  if ($('po-sup-drop')) $('po-sup-drop').style.display = 'none';
}

function rPoGrid() {
  const q = ($('po-q-med')?.value || '').trim().toLowerCase(), grid = $('po-grid');
  if (!grid) return;
  const meds = DB.medicines || [], list = [];
  for (let i = 0; i < meds.length; i++) {
    const m = meds[i];
    if (q && !medSearchKey(m).includes(q)) continue;
    list.push(m);
    if (list.length >= 60) break;
  }
  grid.innerHTML = list.map(m => `
    <div class="mitem ${PO_SEL_MED?.id === m.id ? 'sel' : ''}" data-med-id="${m.id}" onclick="poSelItem(${m.id})">
      <small style="color:#64748b">${esc(m.code)}${m.brand ? ' | ' + esc(m.brand) : ''}</small>
      <div style="font-weight:700;font-size:12px">${esc(m.name)}</div>
      <div style="font-size:11px;color:#475569">${esc(m.generic || '-')}</div>
      <div style="display:flex;justify-content:space-between;font-size:11.5px;margin-top:3px"><b style="color:#0369a1">Est: ৳${m.buyPrice}</b><span>Cur Stk:${m.stockPcs}</span></div>
    </div>`).join('') || '<p style="font-size:12px;color:#64748b;padding:8px">কোনো ওষুধ পাওয়া যায়নি।</p>';
}

function poSelItem(id) {
  const m = MED_BY_ID.get(id) || (DB.medicines || []).find(x => x.id === id);
  if (!m) return;
  PO_SEL_MED = m;
  if ($('po-pe-name')) $('po-pe-name').value = `${m.name}${m.brand ? ' (' + m.brand + ')' : ''}`;
  if ($('po-pe-info')) $('po-pe-info').innerText = `(Cur Stk:${m.stockPcs})`;
  if ($('po-pe-price')) $('po-pe-price').value = m.buyPrice || 0;
  if ($('po-pe-disc')) $('po-pe-disc').value = '0';
  if ($('po-pe-qty')) { $('po-pe-qty').value = 1; $('po-pe-qty').focus(); $('po-pe-qty').select(); }
  document.querySelectorAll('#po-grid .mitem.sel').forEach(el => el.classList.remove('sel'));
  const card = document.querySelector(`#po-grid .mitem[data-med-id="${id}"]`);
  if (card) card.classList.add('sel');
}

function addPoCart() {
  if (!PO_SEL_MED) return alert('আগে ওষুধ সিলেক্ট করুন!');
  const qty = parseInt($('po-pe-qty').value, 10), price = parseFloat($('po-pe-price').value) || 0;
  const discPct = Math.min(100, Math.max(0, parseFloat($('po-pe-disc')?.value) || 0));
  if (!qty || qty <= 0) return alert('সঠিক Order Qty দিন!');
  const ex = PO_CART.find(c => c.id === PO_SEL_MED.id);
  if (ex) { ex.qty += qty; ex.price = price; ex.discPct = discPct; }
  else PO_CART.push({ id: PO_SEL_MED.id, name: PO_SEL_MED.name, brand: PO_SEL_MED.brand || '', generic: PO_SEL_MED.generic || '', price, qty, discPct, expiry: PO_SEL_MED.expiry || '', batch: PO_SEL_MED.batch || '', barcode: PO_SEL_MED.barcode || '' });
  PO_SEL_MED = null;
  ['po-pe-name','po-pe-qty','po-pe-price'].forEach(i => { if ($(i)) $(i).value = ''; });
  if ($('po-pe-disc')) $('po-pe-disc').value = '0';
  if ($('po-pe-info')) $('po-pe-info').innerText = '';
  $('po-q-med')?.focus();
  document.querySelectorAll('#po-grid .mitem.sel').forEach(el => el.classList.remove('sel'));
  rPoCart();
}

const getPoNet = () => Math.max(0, PO_CART.reduce((a, c) => a + calcLineTotal(c), 0) - (parseFloat($('po-m-disc')?.value) || 0));

function updPoCartRow(i) {
  const c = PO_CART[i]; if (!c) return;
  if ($('po-sub-' + i)) $('po-sub-' + i).innerText = calcLineTotal(c).toFixed(2);
  if ($('po-m-net')) $('po-m-net').innerText = '৳ ' + getPoNet().toFixed(2);
}

function rPoCart() {
  if (!$('po-cart-tb')) return;
  $('po-cart-tb').innerHTML = PO_CART.map((c, i) => `
    <tr>
      <td style="min-width:95px;word-break:break-word"><b>${esc(c.name)}</b>${c.brand ? `<br><small style="color:#64748b">${esc(c.brand)}</small>` : ''}</td>
      <td><input type="number" min="1" value="${c.qty}" oninput="PO_CART[${i}].qty=Math.max(1,parseInt(this.value,10)||1);updPoCartRow(${i})" style="width:44px;margin:0;padding:3px 4px;font-size:11.5px;min-height:26px"></td>
      <td><input type="number" step="0.01" min="0" value="${c.price}" oninput="PO_CART[${i}].price=Math.max(0,parseFloat(this.value)||0);updPoCartRow(${i})" style="width:54px;margin:0;padding:3px 4px;font-size:11.5px;min-height:26px"></td>
      <td><input type="number" step="0.01" min="0" max="100" value="${Number(c.discPct) || 0}" oninput="PO_CART[${i}].discPct=Math.min(100,Math.max(0,parseFloat(this.value)||0));updPoCartRow(${i})" style="width:42px;margin:0;padding:3px 4px;font-size:11.5px;min-height:26px"></td>
      <td id="po-sub-${i}" style="white-space:nowrap;font-weight:600">${calcLineTotal(c).toFixed(2)}</td>
      <td><button type="button" class="btn-d btn-sm" style="padding:2px 6px;min-height:24px" onclick="PO_CART.splice(${i},1);rPoCart()">×</button></td>
    </tr>`).join('') || '<tr><td colspan="6" style="text-align:center;color:#64748b">অর্ডারে কোনো ওষুধ নেই</td></tr>';
  if ($('po-m-net')) $('po-m-net').innerText = '৳ ' + getPoNet().toFixed(2);
}

async function savePoModal(sendToSupplier = false) {
  if (!PO_CART.length) return alert('অর্ডারে অন্তত একটি ওষুধ যোগ করুন!');
  const supplierId = Number($('po-sup-id')?.value);
  if (!supplierId) return alert('সাপ্লায়ার সিলেক্ট করুন!');
  const id = $('po-edit-id')?.value ? Number($('po-edit-id').value) : null;
  const status = sendToSupplier && ($('po-m-status')?.value === 'Pending') ? 'Sent' : ($('po-m-status')?.value || 'Pending');
  const res = await window.api.savePo({
    id,
    supplierId,
    date: $('po-m-date')?.value || today(),
    expectedDate: $('po-m-exp')?.value || '',
    status,
    discount: parseFloat($('po-m-disc')?.value) || 0,
    total: getPoNet(),
    note: ($('po-m-note')?.value || '').trim(),
    items: PO_CART
  });
  if (!res || !res.ok) return alert(res?.msg || 'সেভ করা যায়নি!');
  DB = res.db;
  closeM('po-modal');
  renderAll();
  tab('po', $('nav-po'));
  if (sendToSupplier && res.po) sharePO(res.po.id);
}

function rPOs() {
  if (typeof populatePoDatalist === 'function') populatePoDatalist();
  const allPos = Array.isArray(DB.purchaseOrders) ? DB.purchaseOrders : [];
  if ($('po-tot-cnt')) $('po-tot-cnt').innerText = allPos.length;
  if ($('po-pend-cnt')) $('po-pend-cnt').innerText = allPos.filter(p => p.status === 'Pending' || p.status === 'Sent' || !p.status).length;
  if ($('po-rec-cnt')) $('po-rec-cnt').innerText = allPos.filter(p => p.status === 'Received').length;
  if ($('po-tot-val')) $('po-tot-val').innerText = '৳ ' + allPos.reduce((a, b) => a + (Number(b.total) || 0), 0).toFixed(0);

  const tb = $('po-tb');
  if (!tb) return;
  const q = ($('po-q')?.value || '').trim().toLowerCase();
  const st = $('po-f')?.value || 'all';
  const f = $('po-from')?.value || '';
  const t = $('po-to')?.value || '';
  const adm = isAdm();
  const statusColors = { Pending: 'b-w', Sent: 'b-ok', Received: 'b-ok', Cancelled: 'b-r' };
  const list = allPos.filter(po =>
    (st === 'all' || po.status === st) &&
    inRng(po.date, f, t) &&
    (!q || (po.poNo || '').toLowerCase().includes(q) || (po.supplierName || '').toLowerCase().includes(q) || (po.supplierCode || '').toLowerCase().includes(q) || (po.items || []).some(i => (i.name || '').toLowerCase().includes(q)))
  );
  window.__pcLastPoList = list;
  const vis = list.slice(0, 200);
  tb.innerHTML = (vis.map(po => `
    <tr>
      <td>${vNoHtml(po.poNo)}</td>
      <td>${fmtLdDate(po.date)}${po.expectedDate ? `<br><small style="color:#0369a1">Exp: ${fmtLdDate(po.expectedDate)}</small>` : ''}</td>
      <td><b>${esc(po.supplierName)}</b><br><small style="color:#64748b">${esc(po.supplierPhone || '')}</small></td>
      <td><small>${fmtItemsSummary(po.items)}</small>${po.note ? `<br><small style="color:#64748b">${esc(po.note)}</small>` : ''}</td>
      <td><b>৳${(Number(po.total) || 0).toFixed(2)}</b></td>
      <td>
        <select onchange="changePoStatus(${po.id},this.value)" ${po.locked ? 'disabled' : ''} style="width:110px;margin:0;padding:3px 6px;font-size:11.5px;min-height:28px">
          ${['Pending','Sent','Received','Cancelled'].map(s => `<option value="${s}" ${po.status === s ? 'selected' : ''}>${s}</option>`).join('')}
        </select>
        <div style="margin-top:2px"><span class="badge ${statusColors[po.status] || 'b-w'}">${esc(po.status || 'Pending')}</span></div>
      </td>
      <td>${byCellHtml(po)}</td>
      <td>${lBtn('purchaseOrders', po)}</td>
      <td style="white-space:nowrap">
        ${po.status !== 'Cancelled' ? `<button class="btn-sm" style="background:#0369a1" onclick="convertPoToPurchase(${po.id})" title="Purchase & Edit from PO">🛒 ${po.status === 'Received' ? 'Purchase Again' : 'Purchase / Edit'}</button>` : ''}
        <button class="btn-sm" style="background:#16a34a" onclick="sharePO(${po.id})" title="Send Order to Supplier">📤 Send</button>
        <button class="btn-sm btn-k" onclick="printPO(${po.id})" title="Print PO">🖨️</button>
        ${!po.locked ? `<button class="btn-sm" onclick="openPoModal(${po.id})">Edit</button>` : ''}
        ${!po.locked && adm ? `<button class="btn-d btn-sm" onclick="delPO(${po.id})">Del</button>` : ''}
      </td>
    </tr>`).join('') + (list.length > 200 ? `<tr><td colspan="9" style="text-align:center;color:#64748b;font-size:11.5px">Showing first 200 of ${list.length} POs — use Search/Date filter to narrow.</td></tr>` : '')) || '<tr><td colspan="9" style="text-align:center;color:#64748b">কোনো Purchase Order নেই — + New Purchase Order চাপুন</td></tr>';
}

function printAllPOHistory() {
  const list = window.__pcLastPoList || (DB.purchaseOrders || []);
  let tot = 0;
  const rows = list.map(po => {
    tot += Number(po.total) || 0;
    return `<tr><td><b>${esc(po.poNo)}</b></td><td>${fmtLdDate(po.date)}</td><td>${esc(po.supplierName)}</td><td>${esc(fmtItemsSummary(po.items))}</td><td>${esc(po.status || 'Pending')}</td><td>${esc(byTextLabel(po))}</td><td class="r"><b>৳${(Number(po.total) || 0).toFixed(2)}</b></td></tr>`;
  }).join('') || '<tr><td colspan="7">No PO records</td></tr>';
  openPrint('Purchase Order History', `<table><thead><tr><th>PO No</th><th>Date</th><th>Supplier</th><th>Items</th><th>Status</th><th>By User</th><th class="r">Est. Total</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><th colspan="6" class="r">Total (${list.length} Orders):</th><th class="r">৳ ${tot.toFixed(2)}</th></tr></tfoot></table>`);
}

async function changePoStatus(id, status) {
  const r = await window.api.setPoStatus({ id, status });
  if (!r || !r.ok) return alert(r?.msg || 'আপডেট করা যায়নি!');
  DB = r.db;
  renderAll();
}

function buildPoPrintHtml(po) {
  const sup = (DB.suppliers || []).find(s => s.id === po.supplierId) || {};
  const hasDisc = (po.items || []).some(i => Number(i.discPct) > 0);
  const rows = (po.items || []).map((i, idx) => {
    const m = medOf(i.id), br = i.brand ?? m.brand ?? '', gen = i.generic ?? m.generic ?? '';
    const dp = Math.min(100, Math.max(0, Number(i.discPct) || 0));
    return `<tr>
      <td>${idx + 1}</td>
      <td><b>${esc(i.name)}</b></td>
      <td>${esc(br || '-')}</td>
      <td>${esc(gen || '-')}</td>
      <td class="r">${i.qty}</td>
      <td class="r">${Number(i.price || 0).toFixed(2)}</td>
      ${hasDisc ? `<td class="r">${dp > 0 ? dp + '%' : '-'}</td>` : ''}
      <td class="r"><b>${calcLineTotal(i).toFixed(2)}</b></td>
    </tr>`;
  }).join('');
  return `
    <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;padding:8px 10px;margin-bottom:8px;font-size:12.5px">
      <b>Order No:</b> ${esc(po.poNo)} &nbsp;|&nbsp; <b>Date:</b> ${fmtLdDate(po.date)} &nbsp;|&nbsp; <b>Status:</b> ${esc(po.status || 'Pending')} &nbsp;|&nbsp; <b>By:</b> ${esc(byTextLabel(po))}<br>
      <b>Supplier:</b> ${esc(po.supplierCode ? po.supplierCode + ' - ' : '')}${esc(po.supplierName)}${sup.company ? ' (' + esc(sup.company) + ')' : ''} &nbsp;|&nbsp; <b>Mobile:</b> ${esc(po.supplierPhone || sup.phone || '-')}<br>
      ${po.expectedDate ? `<b>Expected Delivery:</b> ${fmtLdDate(po.expectedDate)} &nbsp;|&nbsp; ` : ''}${po.note ? `<b>Note:</b> ${esc(po.note)}` : ''}
    </div>
    <table>
      <thead><tr><th>SL</th><th>Medicine Name</th><th>Brand</th><th>Generic</th><th class="r">Order Qty</th><th class="r">Est. Rate</th>${hasDisc ? '<th class="r">Dis%</th>' : ''}<th class="r">Est. Total</th></tr></thead>
      <tbody>${rows}</tbody>
      <tfoot>
        ${Number(po.discount) > 0 ? `<tr><th colspan="${hasDisc ? 7 : 6}" class="r">Extra Discount:</th><th class="r">৳${Number(po.discount).toFixed(2)}</th></tr>` : ''}
        <tr><th colspan="${hasDisc ? 7 : 6}" class="r">Estimated Order Total:</th><th class="r">৳${(Number(po.total) || 0).toFixed(2)}</th></tr>
      </tfoot>
    </table>
    <div style="margin-top:8px;background:#f8fafc;border:1px solid #cbd5e1;padding:6px 8px;border-radius:6px;font-size:11.5px"><b>In Words:</b> ${esc(amountInWords(po.total || 0))}</div>`;
}

function printPO(id) {
  const po = (DB.purchaseOrders || []).find(x => x.id === Number(id));
  if (!po) return;
  openPrint(`Purchase Order ${po.poNo}`, buildPoPrintHtml(po), false);
}

function sharePO(id) {
  const po = (DB.purchaseOrders || []).find(x => x.id === Number(id));
  if (!po) return;
  const sup = (DB.suppliers || []).find(s => s.id === po.supplierId) || {};
  const shop = getShopDisplay();
  const phone = po.supplierPhone || sup.phone || '';
  const lines = [
    `*${shop.name}* — PURCHASE ORDER (${po.poNo})`,
    shop.phone ? `Pharmacy Phone: ${shop.phone}` : '',
    `Supplier: ${po.supplierName}${sup.company ? ' (' + sup.company + ')' : ''}`,
    `Order Date: ${fmtLdDate(po.date)}${po.expectedDate ? ` | Expected: ${fmtLdDate(po.expectedDate)}` : ''} | Prepared By: ${byTextLabel(po)}`,
    '----------------------------------',
    ...(po.items || []).map((i, idx) => `${idx + 1}. ${i.name}${i.brand ? ' (' + i.brand + ')' : ''} — Qty: ${i.qty} @৳${i.price}${Number(i.discPct) > 0 ? ` (-${i.discPct}%)` : ''} = ৳${calcLineTotal(i).toFixed(2)}`),
    '----------------------------------',
    `Est. Order Total: ৳${(Number(po.total) || 0).toFixed(2)}`,
    po.note ? `Note: ${po.note}` : '',
    'Please confirm availability and delivery schedule.'
  ].filter(Boolean).join('\n');
  openShareModal({ title: `Purchase_Order_${po.poNo}`, phone, text: lines, html: buildPoPrintHtml(po), printFn: () => printPO(po.id) });
}

function convertPoToPurchase(id) {
  const po = (DB.purchaseOrders || []).find(x => x.id === Number(id));
  if (!po) return;
  openPosModal('purchase');
  if (typeof applyPoToPurchaseForm === 'function') {
    applyPoToPurchaseForm(po);
  } else {
    if ($('pm-po-id')) $('pm-po-id').value = po.id;
    if ($('pm-title')) $('pm-title').innerText = `🚚 Purchase from ${po.poNo} (Editable)`;
    CART = (po.items || []).map(i => {
      const m = medOf(i.id);
      return { ...i, brand: i.brand ?? m.brand ?? '', generic: i.generic ?? m.generic ?? '', expiry: i.expiry || m.expiry || '', batch: i.batch || m.batch || '' };
    });
    if ($('pm-disc')) $('pm-disc').value = po.discount || 0;
    if (po.supplierId) pickModalParty(po.supplierId);
    rCart();
  }
}

async function delPO(id) {
  if (!(await appConfirm('Purchase Order মুছে ফেলবেন?'))) return;
  const r = await window.api.delPo(id);
  if (!r || !r.ok) return alert(r?.msg || 'ডিলিট করা যায়নি!');
  DB = r.db;
  renderAll();
}

// SALES & PURCHASE RETURN POPUPS
function openSrModal(editId = null) {
  SR_CUST_ID = null; $('sr-id').value = editId || ''; $('sr-inv').value = ''; $('sr-date').value = today();
  const meds = DB.medicines.filter(isActiveMed).slice(0, 200);
  $('sr-med').innerHTML = meds.map(m => `<option value="${m.id}">${esc(m.code)} - ${esc(m.name)} (${esc(m.brand || '-')})</option>`).join('');
  if (editId) {
    const r = DB.salesReturns.find(x => x.id === editId); if (!r || r.locked) return alert('লক করা!');
    SR_CUST_ID = r.customerId; $('sr-inv').value = r.invoiceId || ''; $('sr-med').value = r.medId; $('sr-qty').value = r.qty; $('sr-amt').value = r.amount; $('sr-mode').value = r.refundMode; $('sr-acc').value = r.account; $('sr-date').value = r.date.split('T')[0];
  } else { $('sr-qty').value = ''; $('sr-amt').value = ''; }
  if ($('sr-scan-q')) $('sr-scan-q').value = '';
  if ($('sr-scan-status')) $('sr-scan-status').style.display = 'none';
  openM('sr-modal');
  setTimeout(() => $('sr-scan-q')?.focus(), 80);
}
function findSR() {
  const s = DB.sales.find(x => x.id.toUpperCase() === $('sr-inv').value.trim().toUpperCase()); if (!s) return alert('পাওয়া যায়নি!');
  SR_CUST_ID = s.customerId;
  $('sr-med').innerHTML = s.items.map(i => `<option value="${i.id}">${esc(i.name)} (Sold:${i.qty})</option>`).join('');
  $('sr-qty').value = 1; $('sr-amt').value = s.items[0]?.price || 0;
}
async function saveSR() {
  const id = $('sr-id').value ? Number($('sr-id').value) : null, medId = Number($('sr-med').value), qty = parseInt($('sr-qty').value), amount = parseFloat($('sr-amt').value);
  if (!medId || !qty || isNaN(amount)) return alert('তথ্য দিন!');
  const r = await window.api.saveReturn({ type: 'sales', id, invoiceId: $('sr-inv').value.trim(), customerId: SR_CUST_ID, medId, qty, amount, refundMode: $('sr-mode').value, account: $('sr-acc').value, date: $('sr-date').value });
  if (!r.ok) return alert(r.msg); DB = r.db; closeM('sr-modal'); renderAll();
}
function rSR() {
  $('sr-tb').innerHTML = DB.salesReturns.map(r => {
    const m = medOf(r.medId);
    return `<tr><td>${vNoHtml(r.voucherNo)}</td><td>${new Date(r.date).toLocaleDateString()}</td><td>${esc(r.invoiceId || '-')}</td><td>${esc(r.medName)}</td><td>${esc(r.brand ?? m.brand ?? '-')}</td><td>${esc(r.generic ?? m.generic ?? '-')}</td><td>${r.qty}</td><td>৳${r.amount}</td><td>${esc(r.refundMode)}</td><td>${byCellHtml(r)}</td><td>${lBtn('salesReturns', r)}</td><td>${!r.locked ? `<button class="btn-sm" onclick="openSrModal(${r.id})">Edit</button>` : ''} ${!r.locked && isAdm() ? `<button class="btn-d btn-sm" onclick="delRet('sales',${r.id})">Del</button>` : ''}</td></tr>`;
  }).join('') || '<tr><td colspan="12">নেই</td></tr>';
}

function openPrModal(editId = null) {
  $('pr-id').value = editId || ''; $('pr-date').value = today();
  $('pr-sup').innerHTML = DB.suppliers.map(s => `<option value="${s.id}">${esc(s.code)} - ${esc(s.name)}</option>`).join('');
  const meds = DB.medicines.filter(isActiveMed).slice(0, 200);
  $('pr-med').innerHTML = meds.map(m => `<option value="${m.id}">${esc(m.code)} - ${esc(m.name)} (${esc(m.brand || '-')})</option>`).join('');
  if (editId) {
    const r = DB.purchaseReturns.find(x => x.id === editId); if (!r || r.locked) return alert('লক করা!');
    $('pr-sup').value = r.supplierId; $('pr-med').value = r.medId; $('pr-qty').value = r.qty; $('pr-amt').value = r.amount; $('pr-mode').value = r.refundMode; $('pr-acc').value = r.account; $('pr-date').value = r.date.split('T')[0];
  } else { $('pr-qty').value = ''; $('pr-amt').value = ''; }
  if ($('pr-scan-q')) $('pr-scan-q').value = '';
  if ($('pr-scan-status')) $('pr-scan-status').style.display = 'none';
  openM('pr-modal');
  setTimeout(() => $('pr-scan-q')?.focus(), 80);
}
async function savePR() {
  const id = $('pr-id').value ? Number($('pr-id').value) : null, supplierId = Number($('pr-sup').value), medId = Number($('pr-med').value), qty = parseInt($('pr-qty').value), amount = parseFloat($('pr-amt').value);
  if (!supplierId || !medId || !qty || isNaN(amount)) return alert('তথ্য দিন!');
  const r = await window.api.saveReturn({ type: 'purchase', id, supplierId, medId, qty, amount, refundMode: $('pr-mode').value, account: $('pr-acc').value, date: $('pr-date').value });
  if (!r.ok) return alert(r.msg); DB = r.db; closeM('pr-modal'); renderAll();
}
function rPR() {
  $('pr-tb').innerHTML = DB.purchaseReturns.map(r => {
    const m = medOf(r.medId);
    return `<tr><td>${vNoHtml(r.voucherNo)}</td><td>${new Date(r.date).toLocaleDateString()}</td><td>${esc(r.supplierName)}</td><td>${esc(r.medName)}</td><td>${esc(r.brand ?? m.brand ?? '-')}</td><td>${esc(r.generic ?? m.generic ?? '-')}</td><td>${r.qty}</td><td>৳${r.amount}</td><td>${esc(r.refundMode)}</td><td>${byCellHtml(r)}</td><td>${lBtn('purchaseReturns', r)}</td><td>${!r.locked ? `<button class="btn-sm" onclick="openPrModal(${r.id})">Edit</button>` : ''} ${!r.locked && isAdm() ? `<button class="btn-d btn-sm" onclick="delRet('purchase',${r.id})">Del</button>` : ''}</td></tr>`;
  }).join('') || '<tr><td colspan="12">নেই</td></tr>';
}
async function delRet(type, id) { if (await appConfirm('ডিলিট?')) { const r = await window.api.delReturn({ type, id }); if (!r.ok) return alert(r.msg); DB = r.db; renderAll(); } }

// RECEIPT & PAYMENT POPUPS
const fClients = q => DB.customers.filter(c => !q || c.name.toLowerCase().includes(q.toLowerCase()) || (c.phone || '').includes(q) || (c.code || '').toLowerCase().includes(q.toLowerCase()));
function filterRcSelect() { $('rc-c').innerHTML = '<option value="">-- Select Client --</option>' + fClients($('rc-q').value).map(c => `<option value="${c.id}">${esc(c.code)} - ${esc(c.name)} (${esc(c.phone || '-')}) Due:৳${c.due.toFixed(0)}</option>`).join(''); }
function updRcPrev() { const c = DB.customers.find(x => x.id === Number($('rc-c').value)); $('rc-prev').innerText = '৳ ' + (c ? c.due.toFixed(2) : '0'); if (c && !$('rc-id').value) $('rc-amt').value = c.due > 0 ? c.due : ''; }
function openRcModal(editId = null) {
  $('rc-id').value = editId || ''; $('rc-q').value = ''; $('rc-date').value = today(); filterRcSelect();
  if (editId) { const r = DB.dueHistory.find(x => x.id === editId); if (!r || r.locked) return alert('লক করা!'); $('rc-c').value = r.customerId; $('rc-amt').value = r.amount; $('rc-acc').value = r.method; $('rc-note').value = r.note || ''; $('rc-date').value = r.date.split('T')[0]; updRcPrev(); }
  else { $('rc-amt').value = ''; $('rc-note').value = ''; $('rc-prev').innerText = '৳ 0'; }
  openM('rc-modal');
}
async function saveRc() {
  const id = $('rc-id').value ? Number($('rc-id').value) : null, customerId = Number($('rc-c').value), amount = parseFloat($('rc-amt').value);
  if (!customerId || !amount || amount <= 0) return alert('সঠিক তথ্য দিন!');
  const r = await window.api.saveReceipt({ id, customerId, amount, method: $('rc-acc').value, note: $('rc-note').value, date: $('rc-date').value });
  if (!r.ok) return alert(r.msg); DB = r.db; closeM('rc-modal'); renderAll(); printRcObj(r.receipt);
}
function rReceipts() { const vis = DB.dueHistory.slice(0, 200); $('rc-tb').innerHTML = (vis.map(h => `<tr><td>${vNoHtml(h.receiptNo)}</td><td>${new Date(h.date).toLocaleDateString()}</td><td>${esc(h.customerName)}</td><td>${esc(h.method)}</td><td style="color:var(--ok)">৳${h.amount}</td><td>${esc(h.note || '-')}</td><td>${byCellHtml(h)}</td><td>${lBtn('dueHistory', h)}</td><td><button class="btn-sm btn-k" onclick="printRcId(${h.id})">🖨️</button> <button class="btn-sm" style="background:#16a34a" onclick="shareRcId(${h.id})">📤</button> ${!h.locked ? `<button class="btn-sm" onclick="openRcModal(${h.id})">Edit</button>` : ''} ${!h.locked && isAdm() ? `<button class="btn-d btn-sm" onclick="delRc(${h.id})">Del</button>` : ''}</td></tr>`).join('') + (DB.dueHistory.length > 200 ? `<tr><td colspan="9" style="text-align:center;color:#64748b;font-size:11.5px">Showing latest 200 of ${DB.dueHistory.length} receipts.</td></tr>` : '')) || '<tr><td colspan="9">নেই</td></tr>'; }
function printRcId(id) { const r = DB.dueHistory.find(x => x.id === id); if (r) printRcObj(r); }
function printRcObj(r) { openPrint(`Money Receipt ${r.receiptNo}`, `<p><b>Receipt:</b> ${esc(r.receiptNo)} | <b>Date:</b> ${new Date(r.date).toLocaleDateString()} | <b>Received By:</b> ${esc(byTextLabel(r))}<br><b>Client:</b> ${esc(r.customerCode || '')} ${esc(r.customerName)} (${esc(r.phone || '-')})<br><b>Account:</b> ${esc(r.method)} | <b>Note:</b> ${esc(r.note || '-')}</p><table><tr><td>Prev Due</td><td class="r">৳${(r.prevDue ?? r.amount).toFixed(2)}</td></tr><tr><th>Paid</th><th class="r">৳${r.amount.toFixed(2)}</th></tr><tr><td>Remaining Due</td><td class="r">৳${(r.remainingDue ?? 0).toFixed(2)}</td></tr></table>`, false); }
async function delRc(id) { if (await appConfirm('ডিলিট?')) { const r = await window.api.delReceipt(id); if (!r.ok) return alert(r.msg); DB = r.db; renderAll(); } }

function updSpPrev() { const s = DB.suppliers.find(x => x.id === Number($('sp-s').value)); $('sp-prev').innerText = '৳ ' + (s ? s.due.toFixed(2) : '0'); if (s && !$('sp-id').value) $('sp-amt').value = s.due > 0 ? s.due : ''; }
function openSpModal(editId = null, preSupId = null) {
  $('sp-id').value = editId || ''; $('sp-date').value = today();
  $('sp-s').innerHTML = '<option value="">-- Select Supplier --</option>' + DB.suppliers.map(s => `<option value="${s.id}">${esc(s.code)} - ${esc(s.name)} (Due:৳${s.due.toFixed(0)})</option>`).join('');
  if (editId) { const p = DB.supplierPayments.find(x => x.id === editId); if (!p || p.locked) return alert('লক করা!'); $('sp-s').value = p.supplierId; $('sp-amt').value = p.amount; $('sp-acc').value = p.account; $('sp-note').value = p.note || ''; $('sp-date').value = p.date.split('T')[0]; updSpPrev(); }
  else if (preSupId) { $('sp-s').value = preSupId; $('sp-note').value = ''; updSpPrev(); }
  else { $('sp-amt').value = ''; $('sp-note').value = ''; $('sp-prev').innerText = '৳ 0'; }
  openM('sp-modal');
}
async function saveSp() {
  const id = $('sp-id').value ? Number($('sp-id').value) : null, supplierId = Number($('sp-s').value), amount = parseFloat($('sp-amt').value);
  if (!supplierId || !amount || amount <= 0) return alert('তথ্য দিন!');
  const r = await window.api.saveSupPay({ id, supplierId, amount, account: $('sp-acc').value, note: $('sp-note').value, date: $('sp-date').value });
  if (!r.ok) return alert(r.msg); DB = r.db; closeM('sp-modal'); renderAll();
}
function rPayments() {
  const spVis = DB.supplierPayments.slice(0, 200);
  $('sp-tb').innerHTML = (spVis.map(p => `<tr><td>${vNoHtml(p.voucherNo)}</td><td>${new Date(p.date).toLocaleDateString()}</td><td>${esc(p.supplierName)}</td><td>${esc(p.account)}</td><td>৳${p.amount}</td><td>${byCellHtml(p)}</td><td>${lBtn('supplierPayments', p)}</td><td>${!p.locked ? `<button class="btn-sm" onclick="openSpModal(${p.id})">Edit</button>` : ''} ${!p.locked && isAdm() ? `<button class="btn-d btn-sm" onclick="delSp(${p.id})">Del</button>` : ''}</td></tr>`).join('') + (DB.supplierPayments.length > 200 ? `<tr><td colspan="8" style="text-align:center;color:#64748b;font-size:11.5px">Showing latest 200 of ${DB.supplierPayments.length} payments.</td></tr>` : '')) || '<tr><td colspan="8">নেই</td></tr>';
  const totInc = (DB.incomes || []).reduce((a, x) => a + (Number(x.amount) || 0), 0);
  const totExp = (DB.expenses || []).reduce((a, x) => a + (Number(x.amount) || 0), 0);
  if ($('ie-tot-in')) $('ie-tot-in').innerText = '৳ ' + totInc.toFixed(2);
  if ($('ie-tot-out')) $('ie-tot-out').innerText = '৳ ' + totExp.toFixed(2);
  if ($('ie-tot-net')) $('ie-tot-net').innerText = '৳ ' + (totInc - totExp).toFixed(2);
  const all = [...DB.expenses.map(x => ({ ...x, col: 'expenses' })), ...DB.incomes.map(x => ({ ...x, col: 'incomes' }))]
    .filter(x => IE_FILTER === 'all' || x.col === IE_FILTER)
    .sort((a, b) => isoMs(b.date) - isoMs(a.date));
  const ieVis = all.slice(0, 200);
  $('ie-tb').innerHTML = (ieVis.map(x => `<tr><td>${vNoHtml(x.voucherNo)}</td><td>${new Date(x.date).toLocaleDateString()}</td><td><span class="badge ${x.col === 'incomes' ? 'b-ok' : 'b-r'}">${x.col === 'incomes' ? 'Income (+)' : 'Expense (-)'}</span></td><td>${esc(x.title)}</td><td>${esc(x.account)}</td><td style="color:${x.col === 'incomes' ? 'var(--ok)' : 'var(--d)'}">৳${x.amount}</td><td>${byCellHtml(x)}</td><td>${lBtn(x.col, x)}</td><td>${!x.locked ? `<button class="btn-sm" onclick="openTxModal('${x.col}',${x.id})">Edit</button>` : ''} ${!x.locked && isAdm() ? `<button class="btn-d btn-sm" onclick="delTx('${x.col}',${x.id})">Del</button>` : ''}</td></tr>`).join('') + (all.length > 200 ? `<tr><td colspan="9" style="text-align:center;color:#64748b;font-size:11.5px">Showing latest 200 of ${all.length} entries.</td></tr>` : '')) || '<tr><td colspan="9">নেই</td></tr>';
}
function updRpSummary() {
  const rec = (DB.customers || []).reduce((a, c) => a + (Number(c.due) || 0), 0);
  const pay = (DB.suppliers || []).reduce((a, s) => a + (Number(s.due) || 0), 0);
  if ($('rp-tot-rec')) $('rp-tot-rec').innerText = '৳ ' + rec.toFixed(2);
  if ($('rp-tot-pay')) $('rp-tot-pay').innerText = '৳ ' + pay.toFixed(2);
  if ($('rp-tot-net')) $('rp-tot-net').innerText = '৳ ' + (rec - pay).toFixed(2);
}
async function delSp(id) { if (await appConfirm('ডিলিট?')) { const r = await window.api.delSupPay(id); if (!r.ok) return alert(r.msg); DB = r.db; renderAll(); } }

function openTxModal(col = 'expenses', editId = null) {
  $('tx-id').value = editId || ''; $('tx-col').value = col; $('tx-date').value = today();
  if (editId) { const x = DB[col].find(i => i.id === editId); if (!x || x.locked) return alert('লক করা!'); $('tx-title').value = x.title; $('tx-amt').value = x.amount; $('tx-acc').value = x.account; $('tx-date').value = x.date.split('T')[0]; }
  else { $('tx-title').value = ''; $('tx-amt').value = ''; $('tx-acc').value = 'Cash'; }
  openM('tx-modal');
}
async function saveTx() {
  const id = $('tx-id').value ? Number($('tx-id').value) : null, col = $('tx-col').value, title = $('tx-title').value.trim(), amount = parseFloat($('tx-amt').value);
  if (!title || !amount || amount <= 0) return alert('তথ্য দিন!');
  const r = await window.api.saveTx({ col, id, title, amount, account: $('tx-acc').value, date: $('tx-date').value });
  if (r.ok === false) return alert(r.msg); DB = r.db || r; closeM('tx-modal'); renderAll();
}
async function delTx(col, id) { if (await appConfirm('ডিলিট?')) { const r = await window.api.delTx({ col, id }); if (!r.ok) return alert(r.msg); DB = r.db; renderAll(); } }

// STOCK, CLIENTS & SUPPLIERS MODALS
function openMedModal(id = null) {
  if (id) {
    const m = DB.medicines.find(x => x.id === id);
    $('m-id').value = m.id; $('m-code').value = m.code; $('m-bar').value = m.barcode || '';
    $('m-name').value = m.name; $('m-brand').value = m.brand || ''; $('m-gen').value = m.generic || '';
    $('m-bat').value = m.batch; $('m-exp').value = m.expiry; $('m-buy').value = m.buyPrice; $('m-sell').value = m.sellPrice; $('m-box').value = m.pcsPerBox; $('m-stk').value = m.stockPcs;
  } else {
    ['m-id','m-bar','m-name','m-brand','m-gen','m-exp','m-buy','m-sell','m-stk'].forEach(i => $(i).value = '');
    $('m-box').value = '10'; $('m-code').value = nextC('MED', DB.medicines); $('m-bat').value = nextC('BAT', DB.medicines, 'batch');
  }
  openM('med-modal');
}
async function saveMed() {
  const m = {
    id: $('m-id').value ? Number($('m-id').value) : null,
    code: $('m-code').value, barcode: $('m-bar').value.trim(),
    name: $('m-name').value.trim(), brand: $('m-brand').value.trim(), generic: $('m-gen').value.trim(),
    batch: $('m-bat').value.trim(), expiry: $('m-exp').value,
    buyPrice: parseFloat($('m-buy').value) || 0, sellPrice: parseFloat($('m-sell').value),
    pcsPerBox: parseInt($('m-box').value) || 10, stockPcs: parseInt($('m-stk').value)
  };
  if (!m.name || !m.expiry || isNaN(m.sellPrice) || isNaN(m.stockPcs)) return alert('তথ্য দিন!');
  DB = await window.api.saveMed(m); closeM('med-modal'); renderAll();
}
async function delMed(id) { if (await appConfirm('ডিলিট?')) { DB = await window.api.delMed(id); renderAll(); } }
async function loadBdCatalog() {
  const r = await window.api.importBdMedicines();
  if (r.ok) {
    DB = r.db;
    renderAll();
    alert(`সফল! নতুন ${r.added} টি BD Medicine যোগ হয়েছে (মোট: ${r.total} টি)। Purchase Popup থেকে সহজে সার্চ করে কিনতে পারবেন।`);
  }
}
function getStkList() {
  const q = $('sk-q').value.trim().toLowerCase(), f = $('sk-f').value;
  return DB.medicines.filter(m =>
    (!q || medSearchKey(m).includes(q)) &&
    (f === 'instock' ? m.stockPcs > 0 : f === 'low' ? (isActiveMed(m) && m.stockPcs < 20) : f === 'exp' ? (isActiveMed(m) && dUntil(m.expiry) <= 30) : true)
  );
}
function rStock() {
  const list = getStkList();
  let q = 0, b = 0, s = 0;
  list.forEach(m => { q += m.stockPcs; b += (m.buyPrice || 0) * m.stockPcs; s += m.sellPrice * m.stockPcs; });
  const visible = list.slice(0, 200);
  $('sk-note').innerText = list.length > 200 ? `Showing first 200 of ${list.length} items — নির্দিষ্ট ওষুধ পেতে উপরের Search বক্সে লিখুন।` : `Showing ${list.length} items`;
  $('sk-tb').innerHTML = visible.map(m => `<tr><td><b>${esc(m.code)}</b></td><td><b>${esc(m.name)}</b></td><td>${esc(m.brand || '-')}</td><td>${esc(m.generic || '-')}</td><td>${esc(m.batch)}</td><td>${esc(m.expiry)}</td><td>৳${m.buyPrice}/৳${m.sellPrice}</td><td>${m.stockPcs}</td><td>৳${((m.buyPrice || 0) * m.stockPcs).toFixed(2)}</td><td>${byCellHtml(m)}</td><td><button class="btn-sm" onclick="openMedModal(${m.id})">Edit</button> <button class="btn-d btn-sm" onclick="delMed(${m.id})">Del</button></td></tr>`).join('') || '<tr><td colspan="11">নেই</td></tr>';
  $('sk-cnt').innerText = list.length; $('sk-qty').innerText = q; $('sk-bval').innerText = '৳ ' + b.toFixed(2); $('sk-sval').innerText = '৳ ' + s.toFixed(2);
}
function printStock() {
  let tot = 0;
  const rows = getStkList().slice(0, 500).map(m => { tot += (m.buyPrice || 0) * m.stockPcs; return `<tr><td>${esc(m.code)}</td><td>${esc(m.name)}</td><td class="pos-hide">${esc(m.brand || '-')}</td><td class="pos-hide">${esc(m.generic || '-')}</td><td class="pos-hide">${esc(m.batch)}</td><td class="pos-hide">${esc(m.expiry)}</td><td class="pos-hide">${esc(byTextLabel(m))}</td><td class="r">${m.stockPcs}</td><td class="r">${((m.buyPrice || 0) * m.stockPcs).toFixed(2)}</td></tr>`; }).join('');
  openPrint('Stock Report', `<table><thead><tr><th>ID</th><th>Item Name</th><th class="pos-hide">Brand</th><th class="pos-hide">Generic</th><th class="pos-hide">Batch</th><th class="pos-hide">Expiry</th><th class="pos-hide">By User</th><th class="r">Stock</th><th class="r">Value</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><th colspan="8" class="r">Total:</th><th class="r">৳ ${tot.toFixed(2)}</th></tr></tfoot></table>`);
}

function openStockSubTab(sub) {
  tab('stock', $('nav-stock'));
  setSubTab('stock', sub || 'stock-list');
}

function getLowStockList() {
  const q = ($('low-q')?.value || '').trim().toLowerCase();
  const thRaw = $('low-th')?.value || '20';
  const th = parseInt(thRaw, 10);
  return DB.medicines.filter(m => {
    if (!isActiveMed(m)) return false;
    if (q && !medSearchKey(m).includes(q)) return false;
    const stk = Number(m.stockPcs) || 0;
    if (th === 0) return stk <= 0;
    return stk < (isNaN(th) ? 20 : th);
  }).sort((a, b) => (Number(a.stockPcs) || 0) - (Number(b.stockPcs) || 0));
}

function rLowStock() {
  const allLow = DB.medicines.filter(m => isActiveMed(m) && (Number(m.stockPcs) || 0) < 20);
  if ($('low-tab-cnt')) $('low-tab-cnt').innerText = allLow.length;
  const list = getLowStockList();
  let zeroCnt = 0, pcs = 0, bval = 0;
  list.forEach(m => {
    const s = Number(m.stockPcs) || 0;
    if (s <= 0) zeroCnt++;
    pcs += s;
    bval += (Number(m.buyPrice) || 0) * s;
  });
  if ($('low-cnt')) $('low-cnt').innerText = list.length;
  if ($('low-zero')) $('low-zero').innerText = zeroCnt;
  if ($('low-pcs')) $('low-pcs').innerText = pcs;
  if ($('low-bval')) $('low-bval').innerText = '৳ ' + bval.toFixed(2);
  if (!$('low-tb')) return;
  const visible = list.slice(0, 250);
  if ($('low-note')) {
    $('low-note').innerText = list.length > 250 ? `Showing first 250 of ${list.length} low stock items` : `Showing ${list.length} low stock items`;
  }
  $('low-tb').innerHTML = visible.map(m => {
    const s = Number(m.stockPcs) || 0;
    const badge = s <= 0 ? '<span class="badge b-r">Out of Stock</span>' : '<span class="badge b-w">Low Stock</span>';
    return `<tr>
      <td><b>${esc(m.code)}</b></td>
      <td><b>${esc(m.name)}</b></td>
      <td>${esc(m.brand || '-')}</td>
      <td>${esc(m.generic || '-')}</td>
      <td>${esc(m.batch || '-')}</td>
      <td>${esc(m.expiry || '-')}</td>
      <td>৳${m.buyPrice || 0}/৳${m.sellPrice || 0}</td>
      <td style="font-weight:700;color:${s <= 0 ? 'var(--d)' : 'var(--w)'}">${s}</td>
      <td>${badge}</td>
      <td style="white-space:nowrap"><button class="btn-sm" onclick="openMedModal(${m.id})">Edit</button> <button class="btn-sm btn-w" onclick="openPosModal('purchase')">+ Buy</button></td>
    </tr>`;
  }).join('') || '<tr><td colspan="10" style="text-align:center;color:#64748b">কোনো Low Stock প্রোডাক্ট নেই 👍</td></tr>';
}

function printLowStock() {
  const list = getLowStockList().slice(0, 500);
  const rows = list.map(m => `<tr><td>${esc(m.code)}</td><td>${esc(m.name)}</td><td class="pos-hide">${esc(m.brand || '-')}</td><td class="pos-hide">${esc(m.generic || '-')}</td><td class="pos-hide">${esc(m.batch || '-')}</td><td class="r">${m.stockPcs}</td><td class="r">৳${Number(m.buyPrice || 0).toFixed(2)}</td></tr>`).join('');
  openPrint('Low Stock Product List', `<table><thead><tr><th>ID</th><th>Item Name</th><th class="pos-hide">Brand</th><th class="pos-hide">Generic</th><th class="pos-hide">Batch</th><th class="r">Stock</th><th class="r">Buy Rate</th></tr></thead><tbody>${rows || '<tr><td colspan="7">None</td></tr>'}</tbody></table>`);
}

function shareLowStock() {
  const list = getLowStockList();
  const lines = [`*${getShopDisplay().name}* — LOW STOCK LIST (${list.length} items)`, ...list.slice(0, 40).map(m => `• ${m.name} (${m.brand || '-'}) | Stock: ${m.stockPcs} Pcs | Buy: ৳${m.buyPrice || 0}`)].join('\n');
  openShareModal({ title: 'Low Stock Product List', text: lines, printFn: printLowStock });
}

function getExpStockList() {
  const q = ($('exp-q')?.value || '').trim().toLowerCase();
  const f = $('exp-f')?.value || '30';
  return DB.medicines.filter(m => {
    if (!isActiveMed(m) || !m.expiry) return false;
    if (q && !medSearchKey(m).includes(q)) return false;
    const days = dUntil(m.expiry);
    if (f === '0') return days <= 0;
    if (f === 'soon30') return days > 0 && days <= 30;
    if (f === '90') return days <= 90;
    return days <= 30;
  }).sort((a, b) => dUntil(a.expiry) - dUntil(b.expiry));
}

function rExpStock() {
  const allExp = DB.medicines.filter(m => isActiveMed(m) && m.expiry && dUntil(m.expiry) <= 30);
  if ($('exp-tab-cnt')) $('exp-tab-cnt').innerText = allExp.length;
  const list = getExpStockList();
  let already = 0, soon = 0, pcs = 0, bval = 0;
  list.forEach(m => {
    const days = dUntil(m.expiry);
    const s = Number(m.stockPcs) || 0;
    if (days <= 0) already++;
    else if (days <= 30) soon++;
    pcs += s;
    bval += (Number(m.buyPrice) || 0) * s;
  });
  if ($('exp-already')) $('exp-already').innerText = already;
  if ($('exp-soon')) $('exp-soon').innerText = soon;
  if ($('exp-pcs')) $('exp-pcs').innerText = pcs;
  if ($('exp-bval')) $('exp-bval').innerText = '৳ ' + bval.toFixed(2);
  if (!$('exp-tb')) return;
  const visible = list.slice(0, 250);
  if ($('exp-note')) {
    $('exp-note').innerText = list.length > 250 ? `Showing first 250 of ${list.length} items` : `Showing ${list.length} expired / expiring items`;
  }
  $('exp-tb').innerHTML = visible.map(m => {
    const days = dUntil(m.expiry);
    const s = Number(m.stockPcs) || 0;
    const val = (Number(m.buyPrice) || 0) * s;
    const badge = days <= 0 ? '<span class="badge b-r">Expired</span>' : '<span class="badge b-w">Expiring Soon</span>';
    const dayTxt = days <= 0 ? `${Math.abs(days)}d ago` : `${days}d left`;
    return `<tr>
      <td><b>${esc(m.code)}</b></td>
      <td><b>${esc(m.name)}</b></td>
      <td>${esc(m.brand || '-')}</td>
      <td>${esc(m.generic || '-')}</td>
      <td>${esc(m.batch || '-')}</td>
      <td style="font-weight:700;color:${days <= 0 ? 'var(--d)' : 'var(--w)'}">${esc(m.expiry)}</td>
      <td>${dayTxt}</td>
      <td>${s}</td>
      <td>৳${val.toFixed(2)}</td>
      <td>${badge}</td>
      <td style="white-space:nowrap"><button class="btn-sm" onclick="openMedModal(${m.id})">Edit</button> <button class="btn-d btn-sm" onclick="delMed(${m.id})">Del</button></td>
    </tr>`;
  }).join('') || '<tr><td colspan="11" style="text-align:center;color:#64748b">কোনো Expired বা Expiring প্রোডাক্ট নেই 👍</td></tr>';
}

function printExpStock() {
  let tot = 0;
  const list = getExpStockList().slice(0, 500);
  const rows = list.map(m => {
    const val = (Number(m.buyPrice) || 0) * (Number(m.stockPcs) || 0);
    tot += val;
    const days = dUntil(m.expiry);
    return `<tr><td>${esc(m.code)}</td><td>${esc(m.name)}</td><td class="pos-hide">${esc(m.brand || '-')}</td><td class="pos-hide">${esc(m.batch || '-')}</td><td>${esc(m.expiry)}</td><td>${days <= 0 ? 'Expired' : days + 'd left'}</td><td class="r">${m.stockPcs}</td><td class="r">${val.toFixed(2)}</td></tr>`;
  }).join('');
  openPrint('Expired & Expiring Stock List', `<table><thead><tr><th>ID</th><th>Item Name</th><th class="pos-hide">Brand</th><th class="pos-hide">Batch</th><th>Expiry</th><th>Status</th><th class="r">Stock</th><th class="r">Value</th></tr></thead><tbody>${rows || '<tr><td colspan="8">None</td></tr>'}</tbody><tfoot><tr><th colspan="7" class="r">Total Value:</th><th class="r">৳ ${tot.toFixed(2)}</th></tr></tfoot></table>`);
}

function shareExpStock() {
  const list = getExpStockList();
  const lines = [`*${getShopDisplay().name}* — EXPIRED & EXPIRING LIST (${list.length} items)`, ...list.slice(0, 40).map(m => `• ${m.name} (${m.brand || '-'}) | Batch:${m.batch || '-'} | Exp:${m.expiry} | Stk:${m.stockPcs}`)].join('\n');
  openShareModal({ title: 'Expired & Expiring Stock List', text: lines, printFn: printExpStock });
}

function searchOpenStkMed() {
  const q = ($('os-med-q')?.value || '').trim().toLowerCase(), dr = $('os-med-drop');
  if (!dr) return;
  if ($('os-med-id')) $('os-med-id').value = '';
  if (!q) { dr.style.display = 'none'; return; }
  const hits = DB.medicines.filter(m => medSearchKey(m).includes(q)).slice(0, 12);
  dr.innerHTML = hits.map(m => `<div class="sopt" onclick="pickOpenStkMed(${m.id})"><b>${esc(m.name)}</b> ${m.brand ? `(${esc(m.brand)})` : ''} <span style="float:right;color:var(--p)">Stk: ${m.stockPcs}</span><br><small style="color:#64748b">${esc(m.code)} · ${esc(m.generic || '-')}</small></div>`).join('') || '<div class="sopt">পাওয়া যায়নি</div>';
  dr.style.display = 'block';
}
function pickOpenStkMed(id) {
  const m = DB.medicines.find(x => x.id === id);
  if (!m) return;
  if ($('os-med-id')) $('os-med-id').value = m.id;
  if ($('os-med-q')) $('os-med-q').value = `${m.name}${m.brand ? ' (' + m.brand + ')' : ''}`;
  if ($('os-q-qty')) $('os-q-qty').value = m.openingStock !== undefined ? m.openingStock : (m.isCatalog ? 0 : m.stockPcs);
  if ($('os-q-buy')) $('os-q-buy').value = m.buyPrice || 0;
  if ($('os-q-sell')) $('os-q-sell').value = m.sellPrice || 0;
  if ($('os-q-exp')) $('os-q-exp').value = m.expiry || '2027-12-31';
  if ($('os-q-date') && !$('os-q-date').value) $('os-q-date').value = today();
  if ($('os-med-drop')) $('os-med-drop').style.display = 'none';
}
async function saveSingleOpeningStock() {
  const id = Number($('os-med-id')?.value || 0);
  if (!id) return alert('আগে তালিকা থেকে একটি ওষুধ সিলেক্ট করুন!');
  const m = DB.medicines.find(x => x.id === id);
  if (!m) return;
  const qtyVal = Math.max(0, parseInt($('os-q-qty')?.value || '0', 10) || 0);
  const mode = $('os-mode')?.value || 'set';
  const prevOpen = Number(m.openingStock !== undefined ? m.openingStock : (m.isCatalog ? 0 : m.stockPcs)) || 0;
  const prevStk = Number(m.stockPcs) || 0;
  const nextOpen = mode === 'add' ? prevOpen + qtyVal : qtyVal;
  const nextStk = mode === 'add' ? prevStk + qtyVal : Math.max(0, prevStk - prevOpen + qtyVal);
  const r = await window.api.saveOpeningStock([{
    id: m.id,
    openingStock: nextOpen,
    openingDate: $('os-q-date')?.value || today(),
    stockPcs: nextStk,
    buyPrice: Math.max(0, parseFloat($('os-q-buy')?.value || '0') || 0),
    sellPrice: Math.max(0, parseFloat($('os-q-sell')?.value || '0') || 0),
    expiry: $('os-q-exp')?.value || m.expiry || '2027-12-31'
  }]);
  if (r && r.ok) {
    DB = r.db;
    if ($('os-med-id')) $('os-med-id').value = '';
    if ($('os-med-q')) $('os-med-q').value = '';
    if ($('os-q-qty')) $('os-q-qty').value = '';
    renderAll();
  }
}
function rOpeningStock() {
  if ($('os-q-date') && !$('os-q-date').value) $('os-q-date').value = today();
  const meds = DB.medicines || [];
  let cnt = 0, qty = 0, val = 0;
  meds.forEach(m => {
    const oq = Number(m.openingStock !== undefined ? m.openingStock : (m.isCatalog ? 0 : m.stockPcs)) || 0;
    if (oq > 0) cnt++;
    qty += oq;
    val += oq * (Number(m.buyPrice) || 0);
  });
  if ($('os-cnt')) $('os-cnt').innerText = cnt;
  if ($('os-qty')) $('os-qty').innerText = qty + ' Pcs';
  if ($('os-val')) $('os-val').innerText = '৳ ' + val.toFixed(2);
  const tb = $('os-tb');
  if (!tb) return;
  const q = ($('os-tbl-q')?.value || '').trim().toLowerCase();
  const f = $('os-tbl-f')?.value || 'all';
  const rows = meds.filter(m => {
    if (q && !medSearchKey(m).includes(q)) return false;
    const oq = Number(m.openingStock !== undefined ? m.openingStock : (m.isCatalog ? 0 : m.stockPcs)) || 0;
    if (f === 'has_opening') return oq > 0;
    if (f === 'zero') return (m.stockPcs || 0) <= 0;
    return true;
  }).slice(0, 120);
  tb.innerHTML = rows.map(m => {
    const oq = Number(m.openingStock !== undefined ? m.openingStock : (m.isCatalog ? 0 : m.stockPcs)) || 0;
    return `<tr data-os-id="${m.id}">
      <td><b>${esc(m.code)}</b></td>
      <td><b>${esc(m.name)}</b><br><small style="color:#64748b">${esc(m.brand || '-')} · ${esc(m.generic || '-')}</small></td>
      <td><input type="date" id="os-exp-${m.id}" value="${esc(m.expiry || '2027-12-31')}" style="margin:0;width:130px;padding:4px"></td>
      <td><input type="number" step="0.01" id="os-buy-${m.id}" value="${Number(m.buyPrice) || 0}" style="margin:0;width:72px;padding:4px"></td>
      <td><input type="number" step="0.01" id="os-sell-${m.id}" value="${Number(m.sellPrice) || 0}" style="margin:0;width:72px;padding:4px"></td>
      <td><input type="number" min="0" id="os-qty-${m.id}" value="${oq}" style="margin:0;width:76px;padding:4px;border:2px solid var(--p);font-weight:700"></td>
      <td>${m.stockPcs}</td>
      <td><b>৳${(oq * (Number(m.buyPrice) || 0)).toFixed(2)}</b></td>
      <td>${byCellHtml(m)}</td>
      <td><button type="button" class="btn-sm" onclick="saveRowOpeningStock(${m.id})">Save</button></td>
    </tr>`;
  }).join('') || '<tr><td colspan="10" style="text-align:center;color:#64748b">ওষুধ পাওয়া যায়নি</td></tr>';
}
async function saveRowOpeningStock(id) {
  const m = DB.medicines.find(x => x.id === id);
  if (!m) return;
  const nextOpen = Math.max(0, parseInt($('os-qty-' + id)?.value || '0', 10) || 0);
  const prevOpen = Number(m.openingStock !== undefined ? m.openingStock : (m.isCatalog ? 0 : m.stockPcs)) || 0;
  const nextStk = Math.max(0, (Number(m.stockPcs) || 0) + (nextOpen - prevOpen));
  const r = await window.api.saveOpeningStock([{
    id,
    openingStock: nextOpen,
    openingDate: m.openingDate || today(),
    stockPcs: nextStk,
    buyPrice: Math.max(0, parseFloat($('os-buy-' + id)?.value || '0') || 0),
    sellPrice: Math.max(0, parseFloat($('os-sell-' + id)?.value || '0') || 0),
    expiry: $('os-exp-' + id)?.value || m.expiry || '2027-12-31'
  }]);
  if (r && r.ok) { DB = r.db; renderAll(); }
}
async function saveAllOpeningStock() {
  const trs = Array.from(document.querySelectorAll('#os-tb tr[data-os-id]'));
  const updates = [];
  trs.forEach(tr => {
    const id = Number(tr.getAttribute('data-os-id'));
    const m = DB.medicines.find(x => x.id === id);
    if (!m) return;
    const nextOpen = Math.max(0, parseInt($('os-qty-' + id)?.value || '0', 10) || 0);
    const prevOpen = Number(m.openingStock !== undefined ? m.openingStock : (m.isCatalog ? 0 : m.stockPcs)) || 0;
    const nextStk = Math.max(0, (Number(m.stockPcs) || 0) + (nextOpen - prevOpen));
    updates.push({
      id,
      openingStock: nextOpen,
      openingDate: m.openingDate || today(),
      stockPcs: nextStk,
      buyPrice: Math.max(0, parseFloat($('os-buy-' + id)?.value || '0') || 0),
      sellPrice: Math.max(0, parseFloat($('os-sell-' + id)?.value || '0') || 0),
      expiry: $('os-exp-' + id)?.value || m.expiry || '2027-12-31'
    });
  });
  if (!updates.length) return;
  const r = await window.api.saveOpeningStock(updates);
  if (r && r.ok) { DB = r.db; renderAll(); alert(`✅ ${updates.length} টি ওষুধের Opening Stock সেভ হয়েছে!`); }
}
function printOpeningStock() {
  let tot = 0, tq = 0;
  const rows = (DB.medicines || []).filter(m => {
    const oq = Number(m.openingStock !== undefined ? m.openingStock : (m.isCatalog ? 0 : m.stockPcs)) || 0;
    return oq > 0;
  }).slice(0, 500).map(m => {
    const oq = Number(m.openingStock !== undefined ? m.openingStock : (m.isCatalog ? 0 : m.stockPcs)) || 0;
    const val = oq * (Number(m.buyPrice) || 0);
    tot += val; tq += oq;
    return `<tr><td>${esc(m.code)}</td><td>${esc(m.name)}</td><td class="pos-hide">${esc(m.brand || '-')}</td><td class="pos-hide">${esc(m.expiry || '-')}</td><td class="pos-hide">${esc(byTextLabel(m))}</td><td class="r">${(Number(m.buyPrice)||0).toFixed(2)}</td><td class="r">${oq}</td><td class="r">${val.toFixed(2)}</td></tr>`;
  }).join('');
  openPrint('Opening Stock Sheet', `<table><thead><tr><th>ID</th><th>Medicine</th><th class="pos-hide">Brand</th><th class="pos-hide">Expiry</th><th class="pos-hide">By User</th><th class="r">Buy</th><th class="r">Open Qty</th><th class="r">Open Value</th></tr></thead><tbody>${rows || '<tr><td colspan="8" style="text-align:center">No Opening Stock</td></tr>'}</tbody><tfoot><tr><th colspan="6" class="r">Total:</th><th class="r">${tq} Pcs</th><th class="r">৳ ${tot.toFixed(2)}</th></tr></tfoot></table>`);
}

function partyJoinDate(party, evDates) {
  if (party && party.joinedDate) return String(party.joinedDate).split('T')[0];
  if (party && party.id && party.id > 1500000000000 && party.id < 4102444800000) {
    try { return new Date(party.id).toISOString().split('T')[0]; } catch {}
  }
  const valid = (evDates || []).filter(d => d && d !== '1970-01-01').map(d => String(d).split('T')[0]).sort();
  return valid[0] || '-';
}

function fmtLdDate(d) {
  if (!d || d === '1970-01-01') return '-';
  const s = String(d).split('T')[0];
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s.split('-').reverse().join('/') : new Date(d).toLocaleDateString();
}

function openPartyLedger(kind, partyId) {
  tab(kind);
  const sel = $(kind === 'cl' ? 'cl-c' : 'sl-s');
  if (sel) sel.value = String(partyId);
  if (kind === 'cl') rCLedger(); else rSLedger();
}

function clearLedgerDates(kind) {
  if ($(kind + '-from')) $(kind + '-from').value = '';
  if ($(kind + '-to')) $(kind + '-to').value = '';
  if (kind === 'cl') rCLedger();
  else if (kind === 'sl') rSLedger();
  else if (kind === 'el') rELedger();
}

function openCustModal(id = null) {
  if (id) {
    const c = DB.customers.find(x => x.id === id);
    $('c-id').value = c.id; $('c-code').value = c.code; $('c-name').value = c.name;
    $('c-phone').value = c.phone || ''; $('c-addr').value = c.address || ''; $('c-due').value = c.due;
    if ($('c-join')) $('c-join').value = partyJoinDate(c) !== '-' ? partyJoinDate(c) : today();
  } else {
    ['c-id','c-name','c-phone','c-addr'].forEach(i => $(i).value = '');
    $('c-due').value = '0'; $('c-code').value = nextC('C', DB.customers);
    if ($('c-join')) $('c-join').value = today();
  }
  openM('cust-modal');
}
async function saveCust() {
  const c = {
    id: $('c-id').value ? Number($('c-id').value) : null,
    name: $('c-name').value.trim(),
    phone: $('c-phone').value.trim(),
    address: $('c-addr').value.trim(),
    joinedDate: $('c-join') ? $('c-join').value : today(),
    due: parseFloat($('c-due').value) || 0
  };
  if (!c.name) return alert('নাম দিন!');
  DB = await window.api.saveCust(c); closeM('cust-modal'); renderAll();
}
async function delCust(id) { if (await appConfirm('ডিলিট?')) { DB = await window.api.delCust(id); renderAll(); } }
function rClients() {
  updRpSummary();
  const list = fClients($('c-q').value).filter(c => $('c-f').value === 'due' ? c.due > 0 : true);
  $('c-totdue').innerText = list.reduce((a, c) => a + c.due, 0).toFixed(2);
  const vis = list.slice(0, 200);
  $('c-tb').innerHTML = (vis.map(c => `<tr><td><b>${esc(c.code)}</b></td><td>${esc(c.name)}</td><td>${esc(c.phone || '-')}</td><td>${esc(c.address || '-')}</td><td style="color:var(--d);font-weight:700">৳${c.due.toFixed(2)}</td><td>${byCellHtml(c)}</td><td><button class="btn-sm" onclick="openPartyLedger('cl',${c.id})">📒 Ledger</button> <button class="btn-sm btn-k" onclick="openCustModal(${c.id})">Edit</button> <button class="btn-d btn-sm" onclick="delCust(${c.id})">Del</button></td></tr>`).join('') + (list.length > 200 ? `<tr><td colspan="7" style="text-align:center;color:#64748b;font-size:11.5px">Showing first 200 of ${list.length} clients — use Search to narrow.</td></tr>` : '')) || '<tr><td colspan="7">নেই</td></tr>';
}
function printDue() {
  let ct = 0, st = 0;
  const crows = DB.customers.filter(c => c.due > 0).map(c => { ct += c.due; return `<tr><td>${esc(c.code)}</td><td>${esc(c.name)}</td><td>${esc(c.phone || '-')}</td><td>${esc(c.address || '-')}</td><td>${esc(byTextLabel(c))}</td><td class="r">${c.due.toFixed(2)}</td></tr>`; }).join('');
  const srows = DB.suppliers.filter(s => s.due > 0).map(s => { st += s.due; return `<tr><td>${esc(s.code)}</td><td>${esc(s.name)}${s.company ? ' (' + esc(s.company) + ')' : ''}</td><td>${esc(s.phone || '-')}</td><td>${esc(s.address || '-')}</td><td>${esc(byTextLabel(s))}</td><td class="r">${s.due.toFixed(2)}</td></tr>`; }).join('');
  openPrint('Receivable & Payable Due List', `<h3>Client Receivable Due</h3><table><thead><tr><th>ID</th><th>Name</th><th>Mobile</th><th>Address</th><th>By User</th><th class="r">Due (৳)</th></tr></thead><tbody>${crows || '<tr><td colspan="6">None</td></tr>'}</tbody><tfoot><tr><th colspan="5" class="r">Total Receivable:</th><th class="r">৳ ${ct.toFixed(2)}</th></tr></tfoot></table><h3 style="margin-top:14px">Supplier Payable Due</h3><table><thead><tr><th>ID</th><th>Name</th><th>Mobile</th><th>Address</th><th>By User</th><th class="r">Payable (৳)</th></tr></thead><tbody>${srows || '<tr><td colspan="6">None</td></tr>'}</tbody><tfoot><tr><th colspan="5" class="r">Total Payable:</th><th class="r">৳ ${st.toFixed(2)}</th></tr></tfoot></table>`);
}

function openSupModal(id = null) {
  if (id) {
    const s = DB.suppliers.find(x => x.id === id);
    $('s-id').value = s.id; $('s-code').value = s.code; $('s-name').value = s.name;
    $('s-comp').value = s.company || ''; $('s-phone').value = s.phone || '';
    if ($('s-addr')) $('s-addr').value = s.address || '';
    $('s-due').value = s.due;
    if ($('s-join')) $('s-join').value = partyJoinDate(s) !== '-' ? partyJoinDate(s) : today();
  } else {
    ['s-id','s-name','s-comp','s-phone','s-addr'].forEach(i => { if ($(i)) $(i).value = ''; });
    $('s-due').value = '0'; $('s-code').value = nextC('S', DB.suppliers);
    if ($('s-join')) $('s-join').value = today();
  }
  openM('sup-modal');
}
async function saveSup() {
  const s = {
    id: $('s-id').value ? Number($('s-id').value) : null,
    name: $('s-name').value.trim(),
    company: $('s-comp').value.trim(),
    phone: $('s-phone').value.trim(),
    address: $('s-addr') ? $('s-addr').value.trim() : '',
    joinedDate: $('s-join') ? $('s-join').value : today(),
    due: parseFloat($('s-due').value) || 0
  };
  if (!s.name) return alert('নাম দিন!');
  DB = await window.api.saveSup(s); closeM('sup-modal'); renderAll();
}
async function delSup(id) { if (await appConfirm('ডিলিট?')) { DB = await window.api.delSup(id); renderAll(); } }
function rSups() {
  updRpSummary();
  const q = $('s-q').value.toLowerCase(), list = DB.suppliers.filter(s => !q || s.name.toLowerCase().includes(q) || (s.phone || '').includes(q) || (s.code || '').toLowerCase().includes(q) || (s.company || '').toLowerCase().includes(q));
  $('s-totdue').innerText = list.reduce((a, s) => a + s.due, 0).toFixed(2);
  const vis = list.slice(0, 200);
  $('s-tb').innerHTML = (vis.map(s => `<tr><td><b>${esc(s.code)}</b></td><td>${esc(s.name)}</td><td>${esc(s.company || '-')}</td><td>${esc(s.phone || '-')}</td><td style="color:var(--d);font-weight:700">৳${s.due.toFixed(2)}</td><td>${byCellHtml(s)}</td><td><button class="btn-sm" onclick="openPartyLedger('sl',${s.id})">📙 Ledger</button> <button class="btn-sm btn-k" onclick="openSupModal(${s.id})">Edit</button> <button class="btn-d btn-sm" onclick="delSup(${s.id})">Del</button></td></tr>`).join('') + (list.length > 200 ? `<tr><td colspan="7" style="text-align:center;color:#64748b;font-size:11.5px">Showing first 200 of ${list.length} suppliers — use Search to narrow.</td></tr>` : '')) || '<tr><td colspan="7">নেই</td></tr>';
}

// SEPARATE LEDGERS, PERSONAL LEDGER & DAY CASH
function rLedgerSelects() {
  const cCur = $('cl-c').value, cList = fClients($('cl-q').value);
  $('cl-c').innerHTML = '<option value="">-- Select Client --</option>' + cList.map(c => `<option value="${c.id}">${esc(c.code)} - ${esc(c.name)} (${esc(c.phone || '-')})</option>`).join('');
  if (cCur) $('cl-c').value = cCur;
  const sCur = $('sl-s').value, sq = $('sl-q').value.toLowerCase(), sList = DB.suppliers.filter(s => !sq || s.name.toLowerCase().includes(sq) || (s.code || '').toLowerCase().includes(sq));
  $('sl-s').innerHTML = '<option value="">-- Select Supplier --</option>' + sList.map(s => `<option value="${s.id}">${esc(s.code)} - ${esc(s.name)}</option>`).join('');
  if (sCur) $('sl-s').value = sCur;
  if ($('el-e')) {
    const eCur = $('el-e').value, eq = ($('el-q')?.value || '').trim().toLowerCase();
    const eList = (DB.employees || []).filter(e => !eq || (e.name || '').toLowerCase().includes(eq) || (e.code || '').toLowerCase().includes(eq) || (e.phone || '').includes(eq));
    $('el-e').innerHTML = '<option value="">-- Select Employee --</option>' + eList.map(e => `<option value="${e.id}">${esc(e.code)} - ${esc(e.name)} (${esc(e.designation || 'Staff')})</option>`).join('');
    if (eCur) $('el-e').value = eCur;
  }
}
function fmtItemsNarration(items, extra) {
  const parts = (items || []).slice(0, 3).map(i => `${i.name} ×${i.qty}`);
  if ((items || []).length > 3) parts.push('+' + (items.length - 3) + ' more');
  if (extra) parts.push(extra);
  return parts.join(', ') || 'Sales Invoice';
}

function fmtPeriodLabel(f, t) {
  if (f && t) return `${fmtLdDate(f)} to ${fmtLdDate(t)}`;
  if (f) return `From ${fmtLdDate(f)}`;
  if (t) return `Up to ${fmtLdDate(t)}`;
  return 'All Dates (Start to Present)';
}

function getCLRows() {
  const c = DB.customers.find(x => x.id === Number($('cl-c').value)), f = $('cl-from').value, t = $('cl-to').value;
  if (!c) return { c: null, rows: [], totalAmount: 0, totDr: 0, totCr: 0, closingBal: 0, joinDate: '-', periodText: '' };
  const ev = [];
  if (c.openingDue > 0) ev.push({ date: '1970-01-01', ref: 'OPEN', mode: 'Opening', desc: 'Previous Opening Due Balance', dr: Number(c.openingDue) || 0, cr: 0, isBill: false, by: byTextLabel(c) });
  DB.sales.filter(s => s.customerId === c.id || (!s.customerId && s.customerName === c.name)).forEach(s => {
    const tot = Number(s.total ?? s.due ?? 0), due = Number(s.due || 0), paidAtBill = Math.max(0, Number((tot - due).toFixed(2)));
    const narr = fmtItemsNarration(s.items, Number(s.visit) > 0 ? `Visit:৳${Number(s.visit).toFixed(0)}` : '') + (s.discount > 0 ? ` (Disc:৳${s.discount})` : '');
    ev.push({ date: s.date, ref: s.id, mode: `Sales / ${s.method || 'Cash'}`, desc: narr, dr: tot, cr: paidAtBill, isBill: true, by: byTextLabel(s) });
  });
  DB.dueHistory.filter(h => h.customerId === c.id).forEach(h => {
    ev.push({ date: h.date, ref: h.receiptNo, mode: h.method || 'Cash', desc: h.note ? `Receipt: ${h.note}` : `Due Payment Receipt (${h.method || 'Cash'})`, dr: 0, cr: Number(h.amount) || 0, isBill: false, by: byTextLabel(h) });
  });
  DB.salesReturns.filter(r => r.customerId === c.id && r.refundMode === 'AdjustDue').forEach(r => {
    ev.push({ date: r.date, ref: r.voucherNo, mode: 'Due Adjust', desc: `Sales Return: ${r.medName || ''} ×${r.qty || 0}`, dr: 0, cr: Number(r.amount) || 0, isBill: false, by: byTextLabel(r) });
  });
  ev.sort((a, b) => isoMs(a.date) - isoMs(b.date));
  const joinDate = partyJoinDate(c, ev.map(x => x.date));
  let bal = 0, bfBal = 0;
  const computed = ev.map(x => { bal += x.dr - x.cr; return { ...x, bal }; });
  let rows;
  if (f) {
    bfBal = computed.filter(x => x.ref === 'OPEN' || (x.date || '').split('T')[0] < f).reduce((a, x) => a + (x.dr - x.cr), 0);
    rows = computed.filter(x => x.ref !== 'OPEN' && inRng(x.date, f, t));
    if (bfBal !== 0) rows.unshift({ date: f, ref: 'B/F', mode: 'Opening', desc: 'Opening Balance (Before ' + fmtLdDate(f) + ')', dr: bfBal > 0 ? bfBal : 0, cr: bfBal < 0 ? Math.abs(bfBal) : 0, bal: bfBal, isBill: false, isBF: true });
  } else {
    rows = computed.filter(x => x.ref === 'OPEN' || inRng(x.date, f, t));
  }
  const totalAmount = rows.filter(r => r.isBill).reduce((a, r) => a + r.dr, 0);
  const totDr = rows.reduce((a, r) => a + r.dr, 0);
  const totCr = rows.reduce((a, r) => a + r.cr, 0);
  const closingBal = rows.length ? rows[rows.length - 1].bal : (f ? bfBal : 0);
  return { c, rows, totalAmount, totDr, totCr, closingBal, joinDate, from: f, to: t, periodText: fmtPeriodLabel(f, t) };
}

function renderPartyHeaderHtml(info, kind) {
  const p = info.c || info.s;
  const joinFmt = info.joinDate && info.joinDate !== '-' ? fmtLdDate(info.joinDate) : '-';
  const extraComp = kind === 'sl' && p.company ? ` · <b>Company:</b> ${esc(p.company)}` : '';
  return `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px;font-size:12.5px">
    <div><b>Name:</b> ${esc(p.code || '')} — ${esc(p.name)}${extraComp}<br><b>Address:</b> ${esc(p.address || '-')}</div>
    <div><b>Phone:</b> ${esc(p.phone || '-')}<br><b>Joining Date:</b> ${esc(joinFmt)}</div>
    <div><b>Date Range:</b> ${esc(info.periodText)}<br><b>Closing Balance:</b> <b style="color:var(--d)">৳ ${info.closingBal.toFixed(2)}</b></div>
  </div>`;
}

function rCLedger() {
  const info = getCLRows(), box = $('cl-party-box');
  if (!info.c) {
    if (box) box.style.display = 'none';
    $('cl-tb').innerHTML = '<tr><td colspan="8">কাস্টমার সিলেক্ট করুন</td></tr>';
    if ($('cl-tf')) $('cl-tf').innerHTML = '';
    return;
  }
  if (box) { box.style.display = 'block'; box.innerHTML = renderPartyHeaderHtml(info, 'cl'); }
  $('cl-tb').innerHTML = info.rows.map(r => `<tr>
    <td>${r.ref === 'OPEN' ? '-' : fmtLdDate(r.date)}</td>
    <td><b>${esc(r.ref)}</b></td>
    <td>${esc(r.mode)}</td>
    <td>${esc(r.desc)}</td>
    <td><small>${esc(r.by || '-')}</small></td>
    <td style="text-align:right;color:var(--d)">${r.dr ? '৳' + r.dr.toFixed(2) : '-'}</td>
    <td style="text-align:right;color:var(--ok)">${r.cr ? '৳' + r.cr.toFixed(2) : '-'}</td>
    <td style="text-align:right"><b>৳${r.bal.toFixed(2)}</b></td>
  </tr>`).join('') || '<tr><td colspan="8">নির্বাচিত তারিখে কোনো লেনদেন নেই</td></tr>';
  if ($('cl-tf')) $('cl-tf').innerHTML = `<tr style="background:#f1f5f9;font-weight:700">
    <td colspan="5" style="text-align:right">Total Sales Amount: ৳${info.totalAmount.toFixed(2)} &nbsp;|&nbsp; Total Debit / Credit:</td>
    <td style="text-align:right;color:var(--d)">৳${info.totDr.toFixed(2)}</td>
    <td style="text-align:right;color:var(--ok)">৳${info.totCr.toFixed(2)}</td>
    <td style="text-align:right">৳${info.closingBal.toFixed(2)}</td>
  </tr>`;
}

function buildCLedgerPrintHtml(info) {
  return `<div style="border:1px solid #cbd5e1;border-radius:8px;padding:8px 10px;margin-bottom:8px;background:#f8fafc">${renderPartyHeaderHtml(info, 'cl')}</div>
    <table><thead><tr><th>Date</th><th>Voucher No</th><th>Sales / Cash / Bank</th><th>Narration</th><th>By User</th><th class="r">Debit (+)</th><th class="r">Credit (-)</th><th class="r">Balance</th></tr></thead>
    <tbody>${info.rows.map(r => `<tr><td>${r.ref === 'OPEN' ? '-' : fmtLdDate(r.date)}</td><td>${esc(r.ref)}</td><td>${esc(r.mode)}</td><td>${esc(r.desc)}</td><td>${esc(r.by || '-')}</td><td class="r">${r.dr ? r.dr.toFixed(2) : '-'}</td><td class="r">${r.cr ? r.cr.toFixed(2) : '-'}</td><td class="r"><b>${r.bal.toFixed(2)}</b></td></tr>`).join('') || '<tr><td colspan="8">No transactions</td></tr>'}</tbody>
    <tfoot><tr><th colspan="5" class="r">Total Amount (Sales): ৳${info.totalAmount.toFixed(2)} | Total Dr / Cr:</th><th class="r">৳${info.totDr.toFixed(2)}</th><th class="r">৳${info.totCr.toFixed(2)}</th><th class="r">৳${info.closingBal.toFixed(2)}</th></tr></tfoot></table>`;
}

function printCLedger() {
  const info = getCLRows(); if (!info.c) return alert('কাস্টমার সিলেক্ট করুন!');
  openPrint(`Client Ledger - ${info.c.code} ${info.c.name}`, buildCLedgerPrintHtml(info));
}

function getSLRows() {
  const s = DB.suppliers.find(x => x.id === Number($('sl-s').value)), f = $('sl-from').value, t = $('sl-to').value;
  if (!s) return { s: null, rows: [], totalAmount: 0, totDr: 0, totCr: 0, closingBal: 0, joinDate: '-', periodText: '' };
  const ev = [];
  if (s.openingDue > 0) ev.push({ date: '1970-01-01', ref: 'OPEN', mode: 'Opening', desc: 'Previous Opening Payable Balance', dr: Number(s.openingDue) || 0, cr: 0, isBill: false, by: byTextLabel(s) });
  DB.purchases.filter(p => p.supplierId === s.id).forEach(p => {
    const tot = Number(p.total ?? p.totalCost ?? p.due ?? 0), due = Number(p.due || 0), paidAtBill = Math.max(0, Number((tot - due).toFixed(2)));
    const narr = (p.items && p.items.length) ? fmtItemsNarration(p.items, p.discount > 0 ? `Disc:৳${p.discount}` : '') : `${p.medName || 'Purchase'} ×${p.qty || 0}`;
    ev.push({ date: p.date, ref: p.voucherNo || 'PUR', mode: `Purchase / ${p.account || 'Cash'}`, desc: narr, dr: tot, cr: paidAtBill, isBill: true, by: byTextLabel(p) });
  });
  DB.supplierPayments.filter(p => p.supplierId === s.id).forEach(p => {
    ev.push({ date: p.date, ref: p.voucherNo, mode: p.account || 'Cash', desc: p.note ? `Payment: ${p.note}` : `Supplier Payment (${p.account || 'Cash'})`, dr: 0, cr: Number(p.amount) || 0, isBill: false, by: byTextLabel(p) });
  });
  DB.purchaseReturns.filter(r => r.supplierId === s.id && r.refundMode === 'AdjustDue').forEach(r => {
    ev.push({ date: r.date, ref: r.voucherNo, mode: 'Due Adjust', desc: `Purchase Return: ${r.medName || ''} ×${r.qty || 0}`, dr: 0, cr: Number(r.amount) || 0, isBill: false, by: byTextLabel(r) });
  });
  ev.sort((a, b) => isoMs(a.date) - isoMs(b.date));
  const joinDate = partyJoinDate(s, ev.map(x => x.date));
  let bal = 0, bfBal = 0;
  const computed = ev.map(x => { bal += x.dr - x.cr; return { ...x, bal }; });
  let rows;
  if (f) {
    bfBal = computed.filter(x => x.ref === 'OPEN' || (x.date || '').split('T')[0] < f).reduce((a, x) => a + (x.dr - x.cr), 0);
    rows = computed.filter(x => x.ref !== 'OPEN' && inRng(x.date, f, t));
    if (bfBal !== 0) rows.unshift({ date: f, ref: 'B/F', mode: 'Opening', desc: 'Opening Balance (Before ' + fmtLdDate(f) + ')', dr: bfBal > 0 ? bfBal : 0, cr: bfBal < 0 ? Math.abs(bfBal) : 0, bal: bfBal, isBill: false, isBF: true });
  } else {
    rows = computed.filter(x => x.ref === 'OPEN' || inRng(x.date, f, t));
  }
  const totalAmount = rows.filter(r => r.isBill).reduce((a, r) => a + r.dr, 0);
  const totDr = rows.reduce((a, r) => a + r.dr, 0);
  const totCr = rows.reduce((a, r) => a + r.cr, 0);
  const closingBal = rows.length ? rows[rows.length - 1].bal : (f ? bfBal : 0);
  return { s, rows, totalAmount, totDr, totCr, closingBal, joinDate, from: f, to: t, periodText: fmtPeriodLabel(f, t) };
}

function rSLedger() {
  const info = getSLRows(), box = $('sl-party-box');
  if (!info.s) {
    if (box) box.style.display = 'none';
    $('sl-tb').innerHTML = '<tr><td colspan="8">সাপ্লায়ার সিলেক্ট করুন</td></tr>';
    if ($('sl-tf')) $('sl-tf').innerHTML = '';
    return;
  }
  if (box) { box.style.display = 'block'; box.innerHTML = renderPartyHeaderHtml(info, 'sl'); }
  $('sl-tb').innerHTML = info.rows.map(r => `<tr>
    <td>${r.ref === 'OPEN' ? '-' : fmtLdDate(r.date)}</td>
    <td><b>${esc(r.ref)}</b></td>
    <td>${esc(r.mode)}</td>
    <td>${esc(r.desc)}</td>
    <td><small>${esc(r.by || '-')}</small></td>
    <td style="text-align:right;color:var(--d)">${r.dr ? '৳' + r.dr.toFixed(2) : '-'}</td>
    <td style="text-align:right;color:var(--ok)">${r.cr ? '৳' + r.cr.toFixed(2) : '-'}</td>
    <td style="text-align:right"><b>৳${r.bal.toFixed(2)}</b></td>
  </tr>`).join('') || '<tr><td colspan="8">নির্বাচিত তারিখে কোনো লেনদেন নেই</td></tr>';
  if ($('sl-tf')) $('sl-tf').innerHTML = `<tr style="background:#f1f5f9;font-weight:700">
    <td colspan="5" style="text-align:right">Total Purchase Amount: ৳${info.totalAmount.toFixed(2)} &nbsp;|&nbsp; Total Debit / Credit:</td>
    <td style="text-align:right;color:var(--d)">৳${info.totDr.toFixed(2)}</td>
    <td style="text-align:right;color:var(--ok)">৳${info.totCr.toFixed(2)}</td>
    <td style="text-align:right">৳${info.closingBal.toFixed(2)}</td>
  </tr>`;
}

function buildSLedgerPrintHtml(info) {
  return `<div style="border:1px solid #cbd5e1;border-radius:8px;padding:8px 10px;margin-bottom:8px;background:#f8fafc">${renderPartyHeaderHtml(info, 'sl')}</div>
    <table><thead><tr><th>Date</th><th>Voucher No</th><th>Sales / Cash / Bank</th><th>Narration</th><th>By User</th><th class="r">Debit (+)</th><th class="r">Credit (-)</th><th class="r">Balance</th></tr></thead>
    <tbody>${info.rows.map(r => `<tr><td>${r.ref === 'OPEN' ? '-' : fmtLdDate(r.date)}</td><td>${esc(r.ref)}</td><td>${esc(r.mode)}</td><td>${esc(r.desc)}</td><td>${esc(r.by || '-')}</td><td class="r">${r.dr ? r.dr.toFixed(2) : '-'}</td><td class="r">${r.cr ? r.cr.toFixed(2) : '-'}</td><td class="r"><b>${r.bal.toFixed(2)}</b></td></tr>`).join('') || '<tr><td colspan="8">No transactions</td></tr>'}</tbody>
    <tfoot><tr><th colspan="5" class="r">Total Amount (Purchase): ৳${info.totalAmount.toFixed(2)} | Total Dr / Cr:</th><th class="r">৳${info.totDr.toFixed(2)}</th><th class="r">৳${info.totCr.toFixed(2)}</th><th class="r">৳${info.closingBal.toFixed(2)}</th></tr></tfoot></table>`;
}

function printSLedger() {
  const info = getSLRows(); if (!info.s) return alert('সাপ্লায়ার সিলেক্ট করুন!');
  openPrint(`Supplier Ledger - ${info.s.code} ${info.s.name}`, buildSLedgerPrintHtml(info));
}

// EMPLOYEE LEDGER
function openEmpLedger(empId) {
  tab('el');
  rLedgerSelects();
  if ($('el-e')) $('el-e').value = String(empId);
  rELedger();
}

function getELRows() {
  const emp = (DB.employees || []).find(x => x.id === Number($('el-e')?.value));
  const f = $('el-from')?.value || '', t = $('el-to')?.value || '';
  if (!emp) return { emp: null, rows: [], totPayable: 0, totPaid: 0, closingBal: 0, periodText: '' };
  const recs = (DB.salaryRecords || [])
    .filter(s => Number(s.employeeId) === Number(emp.id))
    .slice()
    .sort((a, b) => isoMs(a.date) - isoMs(b.date));
  let bal = 0;
  const computed = recs.map(s => {
    const payable = Number(s.netSalary) || 0;
    const paid = Number(s.paidAmount) || 0;
    bal = Number((bal + payable - paid).toFixed(2));
    const extras = [
      `Base:৳${Number(s.monthlySalary) || 0}`,
      Number(s.bonus) > 0 ? `Bonus:+৳${s.bonus}` : '',
      Number(s.deduction) > 0 ? `Ded:-৳${s.deduction}` : '',
      s.method ? `Via ${s.method}` : '',
      s.note || ''
    ].filter(Boolean).join(' · ');
    return {
      date: s.date,
      ref: s.voucherNo,
      periodHazira: `${s.month || '-'} (${s.attendanceDays}/${s.workingDays}d)`,
      desc: extras,
      payable,
      paid,
      bal,
      by: byTextLabel(s)
    };
  });
  let rows, bfBal = 0;
  if (f) {
    bfBal = computed.filter(x => (x.date || '').split('T')[0] < f).reduce((a, x) => a + (x.payable - x.paid), 0);
    rows = computed.filter(x => inRng(x.date, f, t));
    if (bfBal !== 0) {
      rows.unshift({
        date: f,
        ref: 'B/F',
        periodHazira: 'Opening',
        desc: 'Opening Balance (Before ' + fmtLdDate(f) + ')',
        payable: bfBal > 0 ? bfBal : 0,
        paid: bfBal < 0 ? Math.abs(bfBal) : 0,
        bal: bfBal
      });
    }
  } else {
    rows = computed.filter(x => inRng(x.date, f, t));
  }
  const totPayable = rows.reduce((a, r) => a + r.payable, 0);
  const totPaid = rows.reduce((a, r) => a + r.paid, 0);
  const closingBal = rows.length ? rows[rows.length - 1].bal : (f ? bfBal : 0);
  return { emp, rows, totPayable, totPaid, closingBal, from: f, to: t, periodText: fmtPeriodLabel(f, t) };
}

function renderEmpHeaderHtml(info) {
  const e = info.emp;
  return `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px;font-size:12.5px">
    <div><b>Employee:</b> ${esc(e.code || '')} — ${esc(e.name)} (${esc(e.designation || 'Staff')})<br><b>Address:</b> ${esc(e.address || '-')}</div>
    <div><b>Mobile:</b> ${esc(e.phone || '-')}<br><b>Joining Date:</b> ${e.joiningDate ? fmtLdDate(e.joiningDate) : '-'} &nbsp;|&nbsp; <b>Base Salary:</b> ৳${(Number(e.monthlySalary) || 0).toLocaleString()}</div>
    <div><b>Date Range:</b> ${esc(info.periodText)}<br><b>Closing Salary Due:</b> <b style="color:${info.closingBal > 0 ? 'var(--d)' : 'var(--ok)'}">৳ ${info.closingBal.toFixed(2)}</b></div>
  </div>`;
}

function rELedger() {
  const tb = $('el-tb'), tf = $('el-tf'), box = $('el-party-box');
  if (!tb) return;
  const info = getELRows();
  if (!info.emp) {
    if (box) box.style.display = 'none';
    tb.innerHTML = '<tr><td colspan="8" style="text-align:center;color:#64748b">কর্মচারী সিলেক্ট করুন</td></tr>';
    if (tf) tf.innerHTML = '';
    return;
  }
  if (box) { box.style.display = 'block'; box.innerHTML = renderEmpHeaderHtml(info); }
  tb.innerHTML = info.rows.map(r => `
    <tr>
      <td>${fmtLdDate(r.date)}</td>
      <td><b>${esc(r.ref)}</b></td>
      <td><span class="badge b-ok">${esc(r.periodHazira)}</span></td>
      <td><small>${esc(r.desc)}</small></td>
      <td><small>${esc(r.by || '-')}</small></td>
      <td style="text-align:right;color:#0369a1">${r.payable ? '৳' + r.payable.toFixed(2) : '-'}</td>
      <td style="text-align:right;color:var(--ok)">${r.paid ? '৳' + r.paid.toFixed(2) : '-'}</td>
      <td style="text-align:right;color:${r.bal > 0 ? 'var(--d)' : '#0f172a'}"><b>৳${r.bal.toFixed(2)}</b></td>
    </tr>`).join('') || '<tr><td colspan="8" style="text-align:center;color:#64748b">নির্বাচিত তারিখে কোনো স্যালারি লেনদেন নেই</td></tr>';
  if (tf) tf.innerHTML = `<tr style="background:#f1f5f9;font-weight:700">
    <td colspan="5" style="text-align:right">Total Payable / Paid (Auto Expense):</td>
    <td style="text-align:right;color:#0369a1">৳${info.totPayable.toFixed(2)}</td>
    <td style="text-align:right;color:var(--ok)">৳${info.totPaid.toFixed(2)}</td>
    <td style="text-align:right;color:${info.closingBal > 0 ? 'var(--d)' : 'var(--ok)'}">৳${info.closingBal.toFixed(2)}</td>
  </tr>`;
}

function buildELedgerPrintHtml(info) {
  return `<div style="border:1px solid #cbd5e1;border-radius:8px;padding:8px 10px;margin-bottom:8px;background:#f8fafc">${renderEmpHeaderHtml(info)}</div>
    <table><thead><tr><th>Date</th><th>Voucher</th><th>Month / Hazira</th><th>Details</th><th>By User</th><th class="r">Payable (+)</th><th class="r">Paid (-)</th><th class="r">Due Bal</th></tr></thead>
    <tbody>${info.rows.map(r => `<tr><td>${fmtLdDate(r.date)}</td><td>${esc(r.ref)}</td><td>${esc(r.periodHazira)}</td><td>${esc(r.desc)}</td><td>${esc(r.by || '-')}</td><td class="r">${r.payable ? r.payable.toFixed(2) : '-'}</td><td class="r">${r.paid ? r.paid.toFixed(2) : '-'}</td><td class="r"><b>${r.bal.toFixed(2)}</b></td></tr>`).join('') || '<tr><td colspan="8">No records</td></tr>'}</tbody>
    <tfoot><tr><th colspan="5" class="r">Totals:</th><th class="r">৳${info.totPayable.toFixed(2)}</th><th class="r">৳${info.totPaid.toFixed(2)}</th><th class="r">৳${info.closingBal.toFixed(2)}</th></tr></tfoot></table>`;
}

function printELedger() {
  const info = getELRows(); if (!info.emp) return alert('কর্মচারী সিলেক্ট করুন!');
  openPrint(`Employee Ledger - ${info.emp.code} ${info.emp.name}`, buildELedgerPrintHtml(info));
}

function shareELedger() {
  const info = getELRows(); if (!info.emp) return alert('কর্মচারী সিলেক্ট করুন!');
  const shop = getShopDisplay();
  const lines = [
    `*${shop.name}* — EMPLOYEE LEDGER`,
    `Employee: ${info.emp.code || ''} ${info.emp.name} (${info.emp.designation || 'Staff'})`,
    `Mobile: ${info.emp.phone || '-'} | Base Salary: ৳${info.emp.monthlySalary}`,
    `Period: ${info.periodText}`,
    '----------------------------------',
    ...info.rows.map(r => `${fmtLdDate(r.date)} | ${r.ref} | ${r.periodHazira} | By:${r.by || '-'} | Payable:৳${r.payable.toFixed(2)} | Paid:৳${r.paid.toFixed(2)} | Due:৳${r.bal.toFixed(2)}`),
    '----------------------------------',
    `Total Payable: ৳${info.totPayable.toFixed(2)} | Total Paid: ৳${info.totPaid.toFixed(2)} | Remaining Due: ৳${info.closingBal.toFixed(2)}`
  ].join('\n');
  openShareModal({ title: `Employee_Ledger_${info.emp.name}`, phone: info.emp.phone || '', text: lines, html: buildELedgerPrintHtml(info), printFn: printELedger });
}

// UNIVERSAL SHARE MODAL (WHATSAPP / EMAIL / PDF) FOR ALL REPORTS

let ACTIVE_SHARE_HTML = '';
function wrapWithShopHeader(title, bodyHtml) {
  const disp = getShopDisplay();
  return `<div class="c" style="border-bottom:2px solid #0f172a;padding-bottom:6px;margin-bottom:8px">
    ${disp.logo ? `<img src="${disp.logo}" alt="Logo" style="max-height:56px;max-width:160px;object-fit:contain;margin-bottom:3px"><br>` : ''}
    <h2 style="margin:0;font-size:19px">${esc(disp.name)}</h2>
    ${disp.address ? `<div style="font-size:11.5px;color:#334155;margin-top:2px">${esc(disp.address)}</div>` : ''}
    ${disp.phone ? `<div style="font-size:11.5px;color:#334155">Phone: ${esc(disp.phone)}</div>` : ''}
    <small style="color:#475569">${esc(title)} | ${new Date().toLocaleString()}</small>
  </div>` + bodyHtml;
}
async function sendSharePdfWA() {
  const txt = $('sh-text')?.value || '';
  const ph = fmtWaPhone($('sh-phone')?.value || '');
  const title = $('sh-subj')?.value || 'PharmaCare_Invoice';
  const html = ACTIVE_SHARE_HTML ? wrapWithShopHeader(title, ACTIVE_SHARE_HTML) : wrapWithShopHeader(title, '<pre style="white-space:pre-wrap;font-family:inherit">' + esc(txt) + '</pre>');
  if (window.api && typeof window.api.exportPdf === 'function') {
    const r = await window.api.exportPdf({ title, html, phone: ph, shareText: txt, openWhatsApp: true });
    if (r && r.ok && !r.webFallback) {
      if ($('sh-msg')) $('sh-msg').innerText = '✅ PDF সেভ হয়েছে (' + (r.filePath || 'Downloads') + ') ও WhatsApp খুলছে — ফাইলটি চ্যাটে ড্র্যাগ/অ্যাটাচ করুন!';
      return;
    }
  }
  sendShareWA();
  printShareModalPdf();
}

let ACTIVE_SHARE_PRINT = null;
function fmtWaPhone(raw) {
  let d = String(raw || '').replace(/[^\d]/g, '');
  if (!d) return '';
  if (d.startsWith('01') && d.length === 11) d = '88' + d;
  return d;
}

function openShareModal({ title, phone = '', email = '', text = '', printFn = null, html = '' }) {
  if (!hasPerm('print_share')) return alert('আপনার লাইসেন্স বা ইউজার অ্যাকাউন্টে Print / Share অপশনটি চালু নেই!');
  ACTIVE_SHARE_PRINT = typeof printFn === 'function' ? printFn : null;
  ACTIVE_SHARE_HTML = html || '';
  if ($('sh-title')) $('sh-title').innerText = '📤 Share: ' + (title || 'Report');
  if ($('sh-phone')) $('sh-phone').value = phone || '';
  if ($('sh-email')) $('sh-email').value = email || '';
  if ($('sh-subj')) $('sh-subj').value = title || 'PharmaCare Report';
  if ($('sh-text')) $('sh-text').value = text || '';
  if ($('sh-msg')) $('sh-msg').innerText = '';
  if ($('sh-web-btn')) $('sh-web-btn').style.display = navigator.share ? 'inline-block' : 'none';
  openM('share-modal');
}

function sendShareWA() {
  const txt = $('sh-text')?.value || '';
  if (!txt.trim()) return alert('পাঠানোর মতো কোনো তথ্য নেই!');
  const ph = fmtWaPhone($('sh-phone')?.value || '');
  const url = 'https://wa.me/' + ph + '?text=' + encodeURIComponent(txt);
  if (window.api && typeof window.api.openExternal === 'function') window.api.openExternal(url);
  else window.open(url, '_blank');
}

function sendShareEmail() {
  const txt = $('sh-text')?.value || '';
  if (!txt.trim()) return alert('পাঠানোর মতো কোনো তথ্য নেই!');
  const to = ($('sh-email')?.value || '').trim();
  const subj = ($('sh-subj')?.value || 'PharmaCare Report').trim();
  const url = 'mailto:' + encodeURIComponent(to) + '?subject=' + encodeURIComponent(subj) + '&body=' + encodeURIComponent(txt);
  if (window.api && typeof window.api.openExternal === 'function') window.api.openExternal(url);
  else location.href = url;
}

function printShareModalPdf() {
  if (ACTIVE_SHARE_PRINT) ACTIVE_SHARE_PRINT();
  else openPrint($('sh-subj')?.value || 'Report', '<pre style="white-space:pre-wrap;font-family:inherit">' + esc($('sh-text')?.value || '') + '</pre>');
}

function copyShareText() {
  copyText($('sh-text')?.value || '', '✅ রিপোর্ট কপি হয়েছে — WhatsApp/Email-এ পেস্ট করতে পারবেন!', 'sh-msg');
}

async function webShareReport() {
  if (!navigator.share) return;
  try { await navigator.share({ title: $('sh-subj')?.value || 'PharmaCare Report', text: $('sh-text')?.value || '' }); } catch {}
}

function shareCLedger() {
  const info = getCLRows(); if (!info.c) return alert('কাস্টমার সিলেক্ট করুন!');
  const shop = getShopDisplay();
  const lines = [
    `*${shop.name}* — CLIENT LEDGER`,
    shop.phone ? `Shop Phone: ${shop.phone}` : '',
    `Client: ${info.c.code || ''} ${info.c.name}`,
    `Phone: ${info.c.phone || '-'} | Address: ${info.c.address || '-'}`,
    `Joining Date: ${info.joinDate !== '-' ? fmtLdDate(info.joinDate) : '-'}`,
    `Period: ${info.periodText}`,
    '----------------------------------',
    ...info.rows.map(r => `${r.ref === 'OPEN' ? '-' : fmtLdDate(r.date)} | ${r.ref} | ${r.mode} | ${r.desc} | By:${r.by || '-'} | Dr:৳${r.dr.toFixed(2)} | Cr:৳${r.cr.toFixed(2)} | Bal:৳${r.bal.toFixed(2)}`),
    '----------------------------------',
    `Total Sales Amount: ৳${info.totalAmount.toFixed(2)}`,
    `Total Debit: ৳${info.totDr.toFixed(2)} | Total Credit: ৳${info.totCr.toFixed(2)}`,
    `Closing Balance: ৳${info.closingBal.toFixed(2)}`
  ].filter(Boolean).join('\n');
  openShareModal({ title: `Client Ledger - ${info.c.name}`, phone: info.c.phone || '', text: lines, printFn: printCLedger });
}

function shareSLedger() {
  const info = getSLRows(); if (!info.s) return alert('সাপ্লায়ার সিলেক্ট করুন!');
  const shop = getShopDisplay();
  const lines = [
    `*${shop.name}* — SUPPLIER LEDGER`,
    shop.phone ? `Shop Phone: ${shop.phone}` : '',
    `Supplier: ${info.s.code || ''} ${info.s.name}${info.s.company ? ' (' + info.s.company + ')' : ''}`,
    `Phone: ${info.s.phone || '-'} | Address: ${info.s.address || '-'}`,
    `Joining Date: ${info.joinDate !== '-' ? fmtLdDate(info.joinDate) : '-'}`,
    `Period: ${info.periodText}`,
    '----------------------------------',
    ...info.rows.map(r => `${r.ref === 'OPEN' ? '-' : fmtLdDate(r.date)} | ${r.ref} | ${r.mode} | ${r.desc} | By:${r.by || '-'} | Dr:৳${r.dr.toFixed(2)} | Cr:৳${r.cr.toFixed(2)} | Bal:৳${r.bal.toFixed(2)}`),
    '----------------------------------',
    `Total Purchase Amount: ৳${info.totalAmount.toFixed(2)}`,
    `Total Debit: ৳${info.totDr.toFixed(2)} | Total Credit: ৳${info.totCr.toFixed(2)}`,
    `Closing Balance: ৳${info.closingBal.toFixed(2)}`
  ].filter(Boolean).join('\n');
  openShareModal({ title: `Supplier Ledger - ${info.s.name}`, phone: info.s.phone || '', text: lines, printFn: printSLedger });
}

function shareInv(id) {
  const s = DB.sales.find(x => x.id === id); if (!s) return;
  const shop = getShopDisplay();
  const b = getInvBreakdown(s);
  const richLines = [
    `*${shop.name}*`,
    shop.address,
    shop.phone ? `Phone: ${shop.phone}` : '',
    `Invoice: *${s.id}* (${new Date(s.date).toLocaleString()}) | By: ${byTextLabel(s)}`,
    `Client: ${s.customerCode ? s.customerCode + ' ' : ''}${s.customerName || 'Walk-in'}${s.customerPhone ? ' (' + s.customerPhone + ')' : ''}`,
    '----------------------------------',
    ...(s.items || []).map((i, idx) => `${idx + 1}. ${i.name} ×${i.qty} @৳${i.price}${Number(i.discPct) > 0 ? ` (-${i.discPct}%)` : ''} = ৳${calcLineTotal(i).toFixed(2)}`),
    Number(s.visit) > 0 ? `${(s.items || []).length + 1}. Visit: ৳${Number(s.visit).toFixed(2)}` : '',
    `Total Amount: ৳${b.totalAmt.toFixed(2)}`,
    `Discount: ৳${b.disc.toFixed(2)}`,
    `Previous Due: ৳${b.prevDue.toFixed(2)}`,
    `Total Due: ৳${b.totalDue.toFixed(2)}`,
    `Cash Amount (${s.method || 'Cash'}): ৳${b.cashAmt.toFixed(2)}`,
    `Current Balance: ৳${b.curBal.toFixed(2)}`,
    `In Words: ${b.inWords}`,
    'MSR IT · 01315789192'
  ].filter(Boolean).join('\n');
  openShareModal({ title: `Invoice_${s.id}`, phone: s.customerPhone || '', text: richLines, html: buildInvHtml(s), printFn: () => printInv(s.id) });
}

function sharePur(vNo) {
  const p = DB.purchases.find(x => x.voucherNo === vNo); if (!p) return;
  const sup = DB.suppliers.find(x => x.id === p.supplierId) || {};
  const shop = getShopDisplay();
  const b = getPurBreakdown(p);
  const lines = [
    `*${shop.name}*`,
    shop.address,
    shop.phone ? `Phone: ${shop.phone}` : '',
    `Purchase Invoice: *${p.voucherNo}*${p.poNo ? ' (' + p.poNo + ')' : ''} (${fmtLdDate(p.date)}) | By: ${byTextLabel(p)}`,
    `Supplier: ${p.supplierName || '-'}${sup.company ? ' [' + sup.company + ']' : ''}${sup.phone ? ' (' + sup.phone + ')' : ''}`,
    '----------------------------------',
    ...(p.items || []).map((i, idx) => `${idx + 1}. ${i.name} ×${i.qty} @৳${i.price}${Number(i.discPct) > 0 ? ` (-${i.discPct}%)` : ''} = ৳${calcLineTotal(i).toFixed(2)}`),
    `Total Amount: ৳${b.totalAmt.toFixed(2)}`,
    `Discount: ৳${b.disc.toFixed(2)}`,
    `Previous Due: ৳${b.prevDue.toFixed(2)}`,
    `Total Payable: ৳${b.totalDue.toFixed(2)}`,
    `Paid Amount (${p.account || 'Cash'}): ৳${b.paidAmt.toFixed(2)}`,
    `Current Balance: ৳${b.curBal.toFixed(2)}`,
    `In Words: ${b.inWords}`,
    'MSR IT · 01315789192'
  ].filter(Boolean).join('\n');
  openShareModal({ title: `Purchase_${p.voucherNo}`, phone: sup.phone || '', text: lines, html: buildPurHtml(p), printFn: () => printPur(p.voucherNo) });
}

function shareRcId(id) {
  const r = DB.dueHistory.find(x => x.id === id); if (!r) return;
  const shop = getShopDisplay();
  const lines = [
    `*${shop.name}* — MONEY RECEIPT ${r.receiptNo}`,
    `Date: ${fmtLdDate(r.date)} | Received By: ${byTextLabel(r)}`,
    `Client: ${r.customerCode || ''} ${r.customerName} (${r.phone || '-'})`,
    `Method: ${r.method || 'Cash'} | Prev Due: ৳${(r.prevDue ?? r.amount).toFixed(2)}`,
    `Paid Amount: ৳${Number(r.amount).toFixed(2)} | Remaining Due: ৳${(r.remainingDue ?? 0).toFixed(2)}`,
    r.note ? `Note: ${r.note}` : ''
  ].filter(Boolean).join('\n');
  openShareModal({ title: `Money Receipt ${r.receiptNo}`, phone: r.phone || '', text: lines, printFn: () => printRcId(r.id) });
}

function printSalesReport() {
  const q = ($('sales-q')?.value || '').trim().toLowerCase();
  const list = DB.sales.filter(s => s.id.toLowerCase().includes(q) || (s.customerName || '').toLowerCase().includes(q) || (s.customerPhone || '').includes(q));
  let tot = 0, pd = 0, du = 0;
  const rows = list.slice(0, 300).map(s => { tot += s.total; pd += (s.paid ?? s.total); du += (s.due || 0); return `<tr><td>${esc(s.id)}</td><td>${fmtLdDate(s.date)}</td><td>${esc(s.customerName || 'Walk-in')}</td><td>${esc(s.method || 'Cash')}</td><td>${esc(byTextLabel(s))}</td><td class="r">${s.total.toFixed(2)}</td><td class="r">${(s.paid ?? s.total).toFixed(2)}</td><td class="r">${(s.due || 0).toFixed(2)}</td></tr>`; }).join('');
  openPrint('Sales Report', `<table><thead><tr><th>Invoice</th><th>Date</th><th>Client</th><th>Method</th><th>By User</th><th class="r">Total</th><th class="r">Paid</th><th class="r">Due</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><th colspan="5" class="r">Total (${list.length}):</th><th class="r">৳${tot.toFixed(2)}</th><th class="r">৳${pd.toFixed(2)}</th><th class="r">৳${du.toFixed(2)}</th></tr></tfoot></table>`);
}
function shareSalesReport() {
  const q = ($('sales-q')?.value || '').trim().toLowerCase();
  const list = DB.sales.filter(s => s.id.toLowerCase().includes(q) || (s.customerName || '').toLowerCase().includes(q) || (s.customerPhone || '').includes(q));
  let tot = 0, pd = 0, du = 0;
  list.forEach(s => { tot += s.total; pd += (s.paid ?? s.total); du += (s.due || 0); });
  const lines = [`*${getShopDisplay().name}* — SALES REPORT (${list.length})`, ...list.slice(0, 40).map(s => `${fmtLdDate(s.date)} | ${s.id} | ${s.customerName || 'Walk-in'} | By:${byTextLabel(s)} | Tot:৳${s.total.toFixed(2)} | Due:৳${(s.due || 0).toFixed(2)}`), '----------------------------------', `Total: ৳${tot.toFixed(2)} | Paid: ৳${pd.toFixed(2)} | Due: ৳${du.toFixed(2)}`].join('\n');
  openShareModal({ title: 'Sales Report', text: lines, printFn: printSalesReport });
}

function printPurReport() {
  const q = ($('pur-q')?.value || '').trim().toLowerCase();
  const list = DB.purchases.filter(p => (p.voucherNo || '').toLowerCase().includes(q) || (p.supplierName || '').toLowerCase().includes(q));
  let tot = 0, pd = 0, du = 0;
  const rows = list.slice(0, 300).map(p => { const t = p.total ?? p.totalCost ?? 0; tot += t; pd += (p.paid || 0); du += (p.due || 0); return `<tr><td>${esc(p.voucherNo || '')}</td><td>${fmtLdDate(p.date)}</td><td>${esc(p.supplierName || '-')}</td><td>${esc(p.account || 'Cash')}</td><td>${esc(byTextLabel(p))}</td><td class="r">${t.toFixed(2)}</td><td class="r">${(p.paid || 0).toFixed(2)}</td><td class="r">${(p.due || 0).toFixed(2)}</td></tr>`; }).join('');
  openPrint('Purchase Report', `<table><thead><tr><th>Voucher</th><th>Date</th><th>Supplier</th><th>Account</th><th>By User</th><th class="r">Total</th><th class="r">Paid</th><th class="r">Due</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><th colspan="5" class="r">Total (${list.length}):</th><th class="r">৳${tot.toFixed(2)}</th><th class="r">৳${pd.toFixed(2)}</th><th class="r">৳${du.toFixed(2)}</th></tr></tfoot></table>`);
}
function sharePurReport() {
  const q = ($('pur-q')?.value || '').trim().toLowerCase();
  const list = DB.purchases.filter(p => (p.voucherNo || '').toLowerCase().includes(q) || (p.supplierName || '').toLowerCase().includes(q));
  let tot = 0, pd = 0, du = 0;
  list.forEach(p => { tot += (p.total ?? p.totalCost ?? 0); pd += (p.paid || 0); du += (p.due || 0); });
  const lines = [`*${getShopDisplay().name}* — PURCHASE REPORT (${list.length})`, ...list.slice(0, 40).map(p => `${fmtLdDate(p.date)} | ${p.voucherNo || '-'} | ${p.supplierName || '-'} | By:${byTextLabel(p)} | Tot:৳${(p.total ?? p.totalCost ?? 0).toFixed(2)} | Due:৳${(p.due || 0).toFixed(2)}`), '----------------------------------', `Total: ৳${tot.toFixed(2)} | Paid: ৳${pd.toFixed(2)} | Due: ৳${du.toFixed(2)}`].join('\n');
  openShareModal({ title: 'Purchase Report', text: lines, printFn: printPurReport });
}

function printRcReport() {
  let rTot = 0, sTot = 0;
  const rRows = DB.dueHistory.slice(0, 200).map(h => { rTot += Number(h.amount) || 0; return `<tr><td>${esc(h.receiptNo)}</td><td>${fmtLdDate(h.date)}</td><td>${esc(h.customerName)}</td><td>${esc(h.method)}</td><td>${esc(byTextLabel(h))}</td><td class="r">${Number(h.amount).toFixed(2)}</td></tr>`; }).join('');
  const sRows = DB.supplierPayments.slice(0, 200).map(p => { sTot += Number(p.amount) || 0; return `<tr><td>${esc(p.voucherNo)}</td><td>${fmtLdDate(p.date)}</td><td>${esc(p.supplierName)}</td><td>${esc(p.account)}</td><td>${esc(byTextLabel(p))}</td><td class="r">${Number(p.amount).toFixed(2)}</td></tr>`; }).join('');
  openPrint('Receipt & Payment Report', `<h3>Customer Receipts</h3><table><thead><tr><th>Receipt</th><th>Date</th><th>Client</th><th>Account</th><th>By User</th><th class="r">Paid (৳)</th></tr></thead><tbody>${rRows || '<tr><td colspan="6">None</td></tr>'}</tbody><tfoot><tr><th colspan="5" class="r">Total Received:</th><th class="r">৳${rTot.toFixed(2)}</th></tr></tfoot></table><h3 style="margin-top:12px">Supplier Payments</h3><table><thead><tr><th>Voucher</th><th>Date</th><th>Supplier</th><th>Account</th><th>By User</th><th class="r">Paid (৳)</th></tr></thead><tbody>${sRows || '<tr><td colspan="6">None</td></tr>'}</tbody><tfoot><tr><th colspan="5" class="r">Total Paid:</th><th class="r">৳${sTot.toFixed(2)}</th></tr></tfoot></table>`);
}
function shareRcReport() {
  const rTot = DB.dueHistory.reduce((a, h) => a + (Number(h.amount) || 0), 0);
  const sTot = DB.supplierPayments.reduce((a, p) => a + (Number(p.amount) || 0), 0);
  const lines = [`*${getShopDisplay().name}* — RECEIPT & PAYMENT REPORT`, `Total Client Receipts (${DB.dueHistory.length}): ৳${rTot.toFixed(2)}`, `Total Supplier Payments (${DB.supplierPayments.length}): ৳${sTot.toFixed(2)}`, '--- Recent Receipts ---', ...DB.dueHistory.slice(0, 15).map(h => `${fmtLdDate(h.date)} | ${h.receiptNo} | ${h.customerName} | By:${byTextLabel(h)} | ৳${h.amount}`), '--- Recent Payments ---', ...DB.supplierPayments.slice(0, 15).map(p => `${fmtLdDate(p.date)} | ${p.voucherNo} | ${p.supplierName} | By:${byTextLabel(p)} | ৳${p.amount}`)].join('\n');
  openShareModal({ title: 'Receipt & Payment Report', text: lines, printFn: printRcReport });
}

function printIeReport() {
  let inc = 0, exp = 0;
  const all = [...DB.incomes.map(x => ({ ...x, tp: 'Income(+)' })), ...DB.expenses.map(x => ({ ...x, tp: 'Expense(-)' }))].sort((a, b) => new Date(b.date) - new Date(a.date));
  const rows = all.map(x => { if (x.tp === 'Income(+)') inc += Number(x.amount) || 0; else exp += Number(x.amount) || 0; return `<tr><td>${esc(x.voucherNo)}</td><td>${fmtLdDate(x.date)}</td><td>${x.tp}</td><td>${esc(x.title)}</td><td>${esc(x.account)}</td><td>${esc(byTextLabel(x))}</td><td class="r">${Number(x.amount).toFixed(2)}</td></tr>`; }).join('');
  openPrint('Income & Expense Report', `<table><thead><tr><th>Voucher</th><th>Date</th><th>Type</th><th>Title</th><th>Account</th><th>By User</th><th class="r">Amount</th></tr></thead><tbody>${rows || '<tr><td colspan="7">None</td></tr>'}</tbody><tfoot><tr><th colspan="7" class="r">Income: ৳${inc.toFixed(2)} | Expense: ৳${exp.toFixed(2)} | Net: ৳${(inc - exp).toFixed(2)}</th></tr></tfoot></table>`);
}
function shareIeReport() {
  const inc = DB.incomes.reduce((a, x) => a + (Number(x.amount) || 0), 0);
  const exp = DB.expenses.reduce((a, x) => a + (Number(x.amount) || 0), 0);
  const all = [...DB.incomes.map(x => ({ ...x, tp: '+' })), ...DB.expenses.map(x => ({ ...x, tp: '-' }))].sort((a, b) => new Date(b.date) - new Date(a.date));
  const lines = [`*${getShopDisplay().name}* — INCOME & EXPENSE REPORT`, ...all.slice(0, 35).map(x => `${fmtLdDate(x.date)} | ${x.voucherNo} | ${x.tp}৳${x.amount} | ${x.title} (${x.account}) | By:${byTextLabel(x)}`), '----------------------------------', `Income: ৳${inc.toFixed(2)} | Expense: ৳${exp.toFixed(2)} | Net: ৳${(inc - exp).toFixed(2)}`].join('\n');
  openShareModal({ title: 'Income & Expense Report', text: lines, printFn: printIeReport });
}

function shareStock() {
  const list = getStkList();
  let qty = 0, bval = 0;
  list.forEach(m => { qty += m.stockPcs; bval += (m.buyPrice || 0) * m.stockPcs; });
  const lines = [`*${getShopDisplay().name}* — STOCK REPORT (${list.length} items)`, ...list.slice(0, 40).map(m => `${m.name} (${m.brand || '-'}) | Stk:${m.stockPcs} | Exp:${m.expiry || '-'} | By:${byTextLabel(m)} | Val:৳${((m.buyPrice || 0) * m.stockPcs).toFixed(2)}`), '----------------------------------', `Total Pcs: ${qty} | Total Buy Value: ৳${bval.toFixed(2)}`].join('\n');
  openShareModal({ title: 'Stock Report', text: lines, printFn: printStock });
}

function shareDue() {
  const cDue = DB.customers.filter(c => c.due > 0), sDue = DB.suppliers.filter(s => s.due > 0);
  const ct = cDue.reduce((a, c) => a + c.due, 0), st = sDue.reduce((a, s) => a + s.due, 0);
  const lines = [`*${getShopDisplay().name}* — RECEIVABLE & PAYABLE DUE LIST`, `Total Client Receivable: ৳${ct.toFixed(2)}`, ...cDue.slice(0, 25).map(c => `• ${c.code} ${c.name} (${c.phone || '-'}) [By:${byTextLabel(c)}]: ৳${c.due.toFixed(2)}`), `Total Supplier Payable: ৳${st.toFixed(2)}`, ...sDue.slice(0, 25).map(s => `• ${s.code} ${s.name} (${s.phone || '-'}) [By:${byTextLabel(s)}]: ৳${s.due.toFixed(2)}`)].join('\n');
  openShareModal({ title: 'Due List (Receivable & Payable)', text: lines, printFn: printDue });
}

function shareAccLedger() {
  const acc = $('al-acc').value, f = $('al-from').value, t = $('al-to').value;
  let bal = 0;
  const rows = getAccTx(acc).map(x => { bal += x.inA - x.outA; return { ...x, bal }; }).filter(x => inRng(x.date, f, t));
  const totIn = rows.reduce((a, r) => a + r.inA, 0), totOut = rows.reduce((a, r) => a + r.outA, 0);
  const lines = [`*${getShopDisplay().name}* — ${acc.toUpperCase()} LEDGER (${fmtPeriodLabel(f, t)})`, ...rows.slice(-35).map(r => `${fmtLdDate(r.date)} | ${r.ref} | ${r.desc} | By:${r.by || '-'} | In:৳${r.inA} | Out:৳${r.outA} | Bal:৳${r.bal.toFixed(2)}`), '----------------------------------', `Total In: ৳${totIn.toFixed(2)} | Total Out: ৳${totOut.toFixed(2)} | Bal: ৳${(rows.length ? rows[rows.length - 1].bal : 0).toFixed(2)}`].join('\n');
  openShareModal({ title: `${acc} Ledger`, text: lines, printFn: printAccLedger });
}

function sharePLedger() {
  const rows = getPLRows();
  let inn = 0, out = 0;
  rows.forEach(o => { if (o.type === 'in') inn += o.amount; else out += o.amount; });
  const lines = [`*${getShopDisplay().name}* — PERSONAL LEDGER`, ...rows.slice(0, 35).map(o => `${fmtLdDate(o.date)} | ${o.voucherNo} | ${o.type === 'in' ? 'Cash In' : 'Withdraw'} | ${o.title} (${o.account}) [By:${byTextLabel(o)}]: ৳${o.amount.toFixed(2)} | Bal: ৳${o.bal.toFixed(2)}`), '----------------------------------', `Total In: ৳${inn.toFixed(2)} | Withdraw: ৳${out.toFixed(2)} | Net: ৳${(inn - out).toFixed(2)}`].join('\n');
  openShareModal({ title: 'Personal Ledger', text: lines, printFn: printPLedger });
}

function shareDayCash() {
  const day = $('dc-date').value || today(), d = getDayCash(day);
  const lines = [`*${getShopDisplay().name}* — DAY CASH STATEMENT (${fmtLdDate(day)})`, `Opening Cash: ৳${d.op.toFixed(2)}`, `Cash In (+): ৳${d.inn.toFixed(2)}`, `Cash Out (-): ৳${d.out.toFixed(2)}`, `Closing Cash: ৳${d.cl.toFixed(2)}`, '----------------------------------', ...d.items.slice(0, 30).map(t => `${t.ref} | ${t.desc} | By:${t.by || '-'} | In:৳${t.inA} | Out:৳${t.outA}`)].join('\n');
  openShareModal({ title: `Day Cash Statement (${day})`, text: lines, printFn: printDayCash });
}

function getAllAccBalances() {
  const b = { Cash: 0, bKash: 0, Nagad: 0, Rocket: 0, Bank: 0 };
  const add = (acc, delta) => { const k = acc || 'Cash'; b[k] = (b[k] || 0) + (Number(delta) || 0); };
  (DB.sales || []).forEach(s => { const a = s.paid ?? s.total; if (a > 0) add(s.method || 'Cash', a); });
  (DB.dueHistory || []).forEach(h => add(h.method || 'Cash', h.amount));
  (DB.incomes || []).forEach(i => add(i.account || 'Cash', i.amount));
  (DB.expenses || []).forEach(e => add(e.account || 'Cash', -(Number(e.amount) || 0)));
  (DB.purchases || []).forEach(p => { if ((p.paid || 0) > 0) add(p.account || 'Cash', -p.paid); });
  (DB.supplierPayments || []).forEach(sp => add(sp.account || 'Cash', -(Number(sp.amount) || 0)));
  (DB.salesReturns || []).forEach(r => { if (r.refundMode === 'CashRefund') add(r.account || 'Cash', -(Number(r.amount) || 0)); });
  (DB.purchaseReturns || []).forEach(r => { if (r.refundMode === 'CashRefund') add(r.account || 'Cash', r.amount); });
  (DB.transfers || []).forEach(t => { add(t.fromAccount, -(Number(t.amount) || 0)); add(t.toAccount, t.amount); });
  (DB.ownerLedger || []).forEach(o => add(o.account || 'Cash', o.type === 'in' ? o.amount : -(Number(o.amount) || 0)));
  return b;
}

function getAccTx(acc) {
  const tx = [];
  DB.sales.forEach(s => { const a = s.paid ?? s.total; if ((s.method || 'Cash') === acc && a > 0) tx.push({ date: s.date, ref: s.id, desc: 'POS Sale', inA: a, outA: 0, by: byTextLabel(s) }); });
  DB.dueHistory.forEach(h => { if ((h.method || 'Cash') === acc) tx.push({ date: h.date, ref: h.receiptNo, desc: `Receipt: ${h.customerName}`, inA: h.amount, outA: 0, by: byTextLabel(h) }); });
  DB.incomes.forEach(i => { if ((i.account || 'Cash') === acc) tx.push({ date: i.date, ref: i.voucherNo, desc: i.title, inA: i.amount, outA: 0, by: byTextLabel(i) }); });
  DB.expenses.forEach(e => { if ((e.account || 'Cash') === acc) tx.push({ date: e.date, ref: e.voucherNo, desc: e.title, inA: 0, outA: e.amount, by: byTextLabel(e) }); });
  DB.purchases.forEach(p => { if ((p.account || 'Cash') === acc && p.paid > 0) tx.push({ date: p.date, ref: p.voucherNo, desc: `Purchase: ${p.supplierName}`, inA: 0, outA: p.paid, by: byTextLabel(p) }); });
  DB.supplierPayments.forEach(sp => { if ((sp.account || 'Cash') === acc) tx.push({ date: sp.date, ref: sp.voucherNo, desc: `Sup Pay: ${sp.supplierName}`, inA: 0, outA: sp.amount, by: byTextLabel(sp) }); });
  DB.salesReturns.forEach(r => { if (r.refundMode === 'CashRefund' && (r.account || 'Cash') === acc) tx.push({ date: r.date, ref: r.voucherNo, desc: `SR: ${r.medName}`, inA: 0, outA: r.amount, by: byTextLabel(r) }); });
  DB.purchaseReturns.forEach(r => { if (r.refundMode === 'CashRefund' && (r.account || 'Cash') === acc) tx.push({ date: r.date, ref: r.voucherNo, desc: `PR: ${r.medName}`, inA: r.amount, outA: 0, by: byTextLabel(r) }); });
  DB.transfers.forEach(t => { if (t.fromAccount === acc) tx.push({ date: t.date, ref: t.voucherNo, desc: `To ${t.toAccount}`, inA: 0, outA: t.amount, by: byTextLabel(t) }); if (t.toAccount === acc) tx.push({ date: t.date, ref: t.voucherNo, desc: `From ${t.fromAccount}`, inA: t.amount, outA: 0, by: byTextLabel(t) }); });
  (DB.ownerLedger || []).forEach(o => { if ((o.account || 'Cash') === acc) tx.push({ date: o.date, ref: o.voucherNo, desc: `${o.type === 'in' ? 'Owner In' : 'Owner Withdraw'}: ${o.title}`, inA: o.type === 'in' ? o.amount : 0, outA: o.type === 'out' ? o.amount : 0, by: byTextLabel(o) }); });
  return tx.sort((a, b) => isoMs(a.date) - isoMs(b.date));
}
function rAccounts() {
  const bals = getAllAccBalances();
  ['Cash','bKash','Nagad','Rocket','Bank'].forEach(a => {
    if ($('bal-' + a)) $('bal-' + a).innerText = '৳ ' + (bals[a] || 0).toFixed(2);
  });
  const trVis = (DB.transfers || []).slice(0, 200);
  $('tr-tb').innerHTML = trVis.map(t => `<tr><td>${vNoHtml(t.voucherNo)}</td><td>${new Date(t.date).toLocaleDateString()}</td><td>${esc(t.fromAccount)} → ${esc(t.toAccount)}</td><td>৳${t.amount}</td><td>${esc(t.note || '-')}</td><td>${byCellHtml(t)}</td><td>${lBtn('transfers', t)}</td><td>${!t.locked ? `<button class="btn-sm" onclick="openTrModal(${t.id})">Edit</button>` : ''} ${!t.locked && isAdm() ? `<button class="btn-d btn-sm" onclick="delTx('transfers',${t.id})">Del</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="8">নেই</td></tr>';
  rAccLedger();
}
function openTrModal(editId = null) {
  $('tr-id').value = editId || ''; $('tr-date').value = today();
  if (editId) { const t = DB.transfers.find(x => x.id === editId); if (!t || t.locked) return alert('লক করা!'); $('tr-from').value = t.fromAccount; $('tr-to').value = t.toAccount; $('tr-amt').value = t.amount; $('tr-note').value = t.note || ''; $('tr-date').value = t.date.split('T')[0]; }
  else { $('tr-amt').value = ''; $('tr-note').value = ''; }
  openM('tr-modal');
}
async function saveTr() {
  const id = $('tr-id').value ? Number($('tr-id').value) : null, f = $('tr-from').value, t = $('tr-to').value, amt = parseFloat($('tr-amt').value);
  if (f === t || !amt || amt <= 0) return alert('সঠিক তথ্য দিন!');
  const r = await window.api.saveTx({ col: 'transfers', id, fromAccount: f, toAccount: t, amount: amt, note: $('tr-note').value, date: $('tr-date').value });
  if (r.ok === false) return alert(r.msg); DB = r.db || r; closeM('tr-modal'); renderAll();
}
function rAccLedger() { const acc = $('al-acc').value, f = $('al-from').value, t = $('al-to').value; let bal = 0; const rows = getAccTx(acc).map(x => { bal += x.inA - x.outA; return { ...x, bal }; }).filter(x => inRng(x.date, f, t)); const vis = rows.slice(-200); $('al-tb').innerHTML = vis.map(r => `<tr><td>${new Date(r.date).toLocaleDateString()}</td><td>${vNoHtml(r.ref)}</td><td>${esc(r.desc)}</td><td><small>${esc(r.by || '-')}</small></td><td>${r.inA || '-'}</td><td>${r.outA || '-'}</td><td><b>৳${r.bal.toFixed(2)}</b></td></tr>`).join('') + (rows.length > 200 ? `<tr><td colspan="7" style="text-align:center;color:#64748b;font-size:11.5px">Showing latest 200 of ${rows.length} entries — use Date filter to view older range.</td></tr>` : ''); }
function printAccLedger() { const acc = $('al-acc').value, f = $('al-from').value, t = $('al-to').value; let bal = 0; const rows = getAccTx(acc).map(x => { bal += x.inA - x.outA; return { ...x, bal }; }).filter(x => inRng(x.date, f, t)); openPrint(`${acc} Ledger`, `<table><thead><tr><th>Date</th><th>Voucher</th><th>Details</th><th>By User</th><th class="r">In</th><th class="r">Out</th><th class="r">Bal</th></tr></thead><tbody>${rows.map(r => `<tr><td>${new Date(r.date).toLocaleDateString()}</td><td>${esc(r.ref)}</td><td>${esc(r.desc)}</td><td>${esc(r.by || '-')}</td><td class="r">${r.inA || '-'}</td><td class="r">${r.outA || '-'}</td><td class="r"><b>${r.bal.toFixed(2)}</b></td></tr>`).join('')}</tbody></table>`); }

// PERSONAL LEDGER (READ-ONLY STATEMENT) & DASHBOARD PERSONAL ACCOUNT (ENTRY/MANAGEMENT)
function getPLRows() {
  const tp = $('pl-type')?.value || 'all', acc = $('pl-acc')?.value || 'all', f = $('pl-from')?.value || '', t = $('pl-to')?.value || '';
  const asc = (DB.ownerLedger || [])
    .filter(o => (tp === 'all' || o.type === tp) && (acc === 'all' || (o.account || 'Cash') === acc))
    .slice()
    .sort((a, b) => isoMs(a.date) - isoMs(b.date));
  let bal = 0;
  const withBal = asc.map(o => {
    bal += o.type === 'in' ? (Number(o.amount) || 0) : -(Number(o.amount) || 0);
    return { ...o, bal };
  }).filter(o => inRng(o.date, f, t));
  return withBal.reverse();
}
function rPLedger() {
  const all = DB.ownerLedger || [];
  const totIn = all.filter(o => o.type === 'in').reduce((a, b) => a + b.amount, 0);
  const totOut = all.filter(o => o.type === 'out').reduce((a, b) => a + b.amount, 0);
  $('pl-in').innerText = '৳ ' + totIn.toFixed(2);
  $('pl-out').innerText = '৳ ' + totOut.toFixed(2);
  $('pl-net').innerText = '৳ ' + (totIn - totOut).toFixed(2);
  const rows = getPLRows();
  $('pl-tb').innerHTML = rows.slice(0, 200).map(o => `
    <tr>
      <td>${fmtLdDate(o.date)}</td>
      <td>${vNoHtml(o.voucherNo)}</td>
      <td><span class="badge ${o.type === 'in' ? 'b-ok' : 'b-r'}">${o.type === 'in' ? 'Cash In (+)' : 'Withdraw (-)'}</span></td>
      <td>${esc(o.title)}${o.note ? ` <small style="color:#64748b">(${esc(o.note)})</small>` : ''}</td>
      <td>${esc(o.account || 'Cash')}</td>
      <td>${byCellHtml(o)}</td>
      <td style="text-align:right;color:var(--ok)">${o.type === 'in' ? '৳' + Number(o.amount).toFixed(2) : '-'}</td>
      <td style="text-align:right;color:var(--d)">${o.type === 'out' ? '৳' + Number(o.amount).toFixed(2) : '-'}</td>
      <td style="text-align:right"><b>৳${o.bal.toFixed(2)}</b></td>
    </tr>`).join('') || '<tr><td colspan="9" style="text-align:center;color:#64748b">লেনদেন নেই</td></tr>';
}
function rPersonalAccountDash() {
  const all = (DB.ownerLedger || []).slice().sort((a, b) => isoMs(b.date) - isoMs(a.date));
  const totIn = all.filter(o => o.type === 'in').reduce((a, b) => a + (Number(b.amount) || 0), 0);
  const totOut = all.filter(o => o.type === 'out').reduce((a, b) => a + (Number(b.amount) || 0), 0);
  if ($('dash-pa-in')) $('dash-pa-in').innerText = '৳ ' + totIn.toFixed(2);
  if ($('dash-pa-out')) $('dash-pa-out').innerText = '৳ ' + totOut.toFixed(2);
  if ($('dash-pa-net')) $('dash-pa-net').innerText = '৳ ' + (totIn - totOut).toFixed(2);
  const tb = $('dash-pa-tb');
  if (!tb) return;
  tb.innerHTML = all.slice(0, 12).map(o => `
    <tr>
      <td>${fmtLdDate(o.date)}</td>
      <td>${vNoHtml(o.voucherNo)}</td>
      <td><span class="badge ${o.type === 'in' ? 'b-ok' : 'b-r'}">${o.type === 'in' ? 'Cash In (+)' : 'Withdraw (-)'}</span></td>
      <td>${esc(o.title)}${o.note ? ` <small style="color:#64748b">(${esc(o.note)})</small>` : ''}</td>
      <td>${esc(o.account || 'Cash')}</td>
      <td style="color:${o.type === 'in' ? 'var(--ok)' : 'var(--d)'};font-weight:700">${o.type === 'in' ? '+' : '-'}৳${Number(o.amount).toFixed(2)}</td>
      <td>${byCellHtml(o)}</td>
      <td>${lBtn('ownerLedger', o)}</td>
      <td style="white-space:nowrap">${!o.locked ? `<button class="btn-sm" onclick="openPersonalAccModal(${o.id})">Edit</button>` : ''} ${!o.locked && isAdm() ? `<button class="btn-d btn-sm" onclick="delPl(${o.id})">Del</button>` : ''}</td>
    </tr>`).join('') || '<tr><td colspan="9" style="text-align:center;color:#64748b">Personal Account-এ এখনো কোনো এন্ট্রি নেই — + Cash In / Withdraw চাপুন</td></tr>';
}
function rPersonalAccountPage() {
  const all = (DB.ownerLedger || []).slice().sort((a, b) => isoMs(b.date) - isoMs(a.date));
  const totIn = all.filter(o => o.type === 'in').reduce((a, b) => a + (Number(b.amount) || 0), 0);
  const totOut = all.filter(o => o.type === 'out').reduce((a, b) => a + (Number(b.amount) || 0), 0);
  if ($('pa-tot-in')) $('pa-tot-in').innerText = '৳ ' + totIn.toFixed(2);
  if ($('pa-tot-out')) $('pa-tot-out').innerText = '৳ ' + totOut.toFixed(2);
  if ($('pa-tot-net')) $('pa-tot-net').innerText = '৳ ' + (totIn - totOut).toFixed(2);
  const tb = $('pa-tb');
  if (!tb) return;
  const q = ($('pa-q')?.value || '').trim().toLowerCase();
  const tf = $('pa-type-f')?.value || '';
  const af = $('pa-acc-f')?.value || '';
  const rows = all.filter(o => {
    if (tf && o.type !== tf) return false;
    if (af && (o.account || 'Cash') !== af) return false;
    if (!q) return true;
    return (o.title || '').toLowerCase().includes(q) || (o.voucherNo || '').toLowerCase().includes(q) || (o.note || '').toLowerCase().includes(q);
  });
  tb.innerHTML = rows.map(o => `
    <tr>
      <td>${fmtLdDate(o.date)}</td>
      <td>${vNoHtml(o.voucherNo)}</td>
      <td><span class="badge ${o.type === 'in' ? 'b-ok' : 'b-r'}">${o.type === 'in' ? 'Cash In (+)' : 'Withdraw (-)'}</span></td>
      <td>${esc(o.title)}${o.note ? ` <small style="color:#64748b">(${esc(o.note)})</small>` : ''}</td>
      <td>${esc(o.account || 'Cash')}</td>
      <td style="color:${o.type === 'in' ? 'var(--ok)' : 'var(--d)'};font-weight:700">${o.type === 'in' ? '+' : '-'}৳${Number(o.amount).toFixed(2)}</td>
      <td>${byCellHtml(o)}</td>
      <td>${lBtn('ownerLedger', o)}</td>
      <td style="white-space:nowrap">${!o.locked ? `<button class="btn-sm" onclick="openPersonalAccModal(${o.id})">Edit</button>` : ''} ${!o.locked && isAdm() ? `<button class="btn-d btn-sm" onclick="delPl(${o.id})">Del</button>` : ''}</td>
    </tr>`).join('') || '<tr><td colspan="9" style="text-align:center;color:#64748b">Personal Account-এ কোনো এন্ট্রি পাওয়া যায়নি</td></tr>';
}
function openPersonalAccModal(editId = null) {
  openPlModal(editId);
}
function openPlModal(editId = null) {
  $('pl-id').value = editId || ''; $('pl-m-date').value = today();
  if (editId) {
    const o = (DB.ownerLedger || []).find(x => x.id === editId); if (!o || o.locked) return alert('লক করা!');
    $('pl-m-type').value = o.type; $('pl-m-title').value = o.title; $('pl-m-amt').value = o.amount; $('pl-m-acc').value = o.account || 'Cash'; $('pl-m-note').value = o.note || ''; $('pl-m-date').value = o.date.split('T')[0];
  } else {
    $('pl-m-type').value = 'in'; $('pl-m-title').value = ''; $('pl-m-amt').value = ''; $('pl-m-acc').value = 'Cash'; $('pl-m-note').value = '';
  }
  openM('pl-modal');
}
async function savePl() {
  const id = $('pl-id').value ? Number($('pl-id').value) : null, title = $('pl-m-title').value.trim(), amount = parseFloat($('pl-m-amt').value);
  if (!title || !amount || amount <= 0) return alert('Title ও সঠিক Amount দিন!');
  const r = await window.api.saveOwnerTx({ id, type: $('pl-m-type').value, title, amount, account: $('pl-m-acc').value, note: $('pl-m-note').value, date: $('pl-m-date').value });
  if (!r.ok) return alert(r.msg); DB = r.db; closeM('pl-modal'); renderAll();
}
async function delPl(id) { if (await appConfirm('ডিলিট করবেন?')) { const r = await window.api.delOwnerTx(id); if (!r.ok) return alert(r.msg); DB = r.db; renderAll(); } }
function printPLedger() {
  const rows = getPLRows(); let inn = 0, out = 0;
  const trs = rows.map(o => { if (o.type === 'in') inn += o.amount; else out += o.amount; return `<tr><td>${fmtLdDate(o.date)}</td><td>${esc(o.voucherNo)}</td><td>${o.type === 'in' ? 'Cash In' : 'Withdraw'}</td><td>${esc(o.title)}</td><td>${esc(o.account)}</td><td>${esc(byTextLabel(o))}</td><td class="r">${o.type === 'in' ? o.amount.toFixed(2) : '-'}</td><td class="r">${o.type === 'out' ? o.amount.toFixed(2) : '-'}</td><td class="r"><b>${o.bal.toFixed(2)}</b></td></tr>`; }).join('');
  openPrint('Personal Ledger', `<table><thead><tr><th>Date</th><th>Voucher</th><th>Type</th><th>Title</th><th>Acc</th><th>By User</th><th class="r">In (+)</th><th class="r">Withdraw (-)</th><th class="r">Balance</th></tr></thead><tbody>${trs}</tbody><tfoot><tr><th colspan="6" class="r">Total (Net: ৳${(inn - out).toFixed(2)})</th><th class="r">৳${inn.toFixed(2)}</th><th class="r">৳${out.toFixed(2)}</th><th class="r">৳${(rows.length ? rows[0].bal : 0).toFixed(2)}</th></tr></tfoot></table>`);
}

function getDayCash(day) { let op = 0, inn = 0, out = 0, items = []; getAccTx('Cash').forEach(t => { const d = t.date.split('T')[0]; if (d < day) op += t.inA - t.outA; else if (d === day) { inn += t.inA; out += t.outA; items.push(t); } }); return { op, inn, out, cl: op + inn - out, items }; }
function rDayCash() { const d = getDayCash($('dc-date').value || today()); $('dc-tb').innerHTML = `<tr><td>Opening Cash</td><td class="r"><b>৳${d.op.toFixed(2)}</b></td></tr><tr><td>Cash In (+)</td><td style="color:var(--ok)">+৳${d.inn.toFixed(2)}</td></tr><tr><td>Cash Out (-)</td><td style="color:var(--d)">-৳${d.out.toFixed(2)}</td></tr><tr><th>Closing Cash</th><th>৳${d.cl.toFixed(2)}</th></tr>`; $('dc-items-tb').innerHTML = d.items.map(t => `<tr><td><b>${esc(t.ref)}</b></td><td>${esc(t.desc)}</td><td><small>${esc(t.by || '-')}</small></td><td style="color:var(--ok)">${t.inA || '-'}</td><td style="color:var(--d)">${t.outA || '-'}</td></tr>`).join('') || '<tr><td colspan="5">লেনদেন নেই</td></tr>'; }
function printDayCash() { const day = $('dc-date').value || today(), d = getDayCash(day); openPrint(`Day Cash Statement (${day})`, `<table><tr><td>Opening Cash</td><td class="r">৳${d.op.toFixed(2)}</td></tr><tr><td>Cash In (+)</td><td class="r">৳${d.inn.toFixed(2)}</td></tr><tr><td>Cash Out (-)</td><td class="r">৳${d.out.toFixed(2)}</td></tr><tr><th>Closing Cash</th><th class="r">৳${d.cl.toFixed(2)}</th></tr></table><table><thead><tr><th>Ref</th><th>Details</th><th>By User</th><th class="r">In</th><th class="r">Out</th></tr></thead><tbody>${d.items.map(t => `<tr><td>${esc(t.ref)}</td><td>${esc(t.desc)}</td><td>${esc(t.by || '-')}</td><td class="r">${t.inA || '-'}</td><td class="r">${t.outA || '-'}</td></tr>`).join('')}</tbody></table>`); }

// SETTINGS, USERS & PERMISSIONS
async function chgPass() { const r = await window.api.changePassword({ userId: USER.id, oldPass: $('cp-old').value, newPass: $('cp-new').value }); if (!r.ok) return alert(r.msg); $('cp-old').value = ''; $('cp-new').value = ''; alert('আপডেট হয়েছে!'); }

function populateUserEmployeeSelect() {
  const sel = $('u-emp-id');
  if (!sel) return;
  const usedIds = new Set((USERS || []).map(u => Number(u.employeeId)).filter(Boolean));
  const emps = (DB.employees || []).filter(e => e.status !== 'Inactive' && !usedIds.has(Number(e.id)));
  const prev = sel.value;
  sel.innerHTML = `<option value="">-- Select Employee * --</option>` + emps.map(e =>
    `<option value="${e.id}">${esc(e.code || '')} · ${esc(e.name)}${e.designation ? ' (' + esc(e.designation) + ')' : ''}</option>`
  ).join('');
  if (prev && emps.some(e => String(e.id) === String(prev))) sel.value = prev;
  if ($('u-no-emp-warn')) {
    $('u-no-emp-warn').style.display = emps.length === 0 ? 'flex' : 'none';
  }
}

function onUserEmpPick() {
  const empId = Number($('u-emp-id')?.value || 0);
  const emp = (DB.employees || []).find(e => Number(e.id) === empId);
  if (emp && $('u-un') && !$('u-un').value.trim()) {
    $('u-un').value = String(emp.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  }
}

async function addU() {
  const empId = Number($('u-emp-id')?.value || 0);
  if (!empId) return alert('আগে Employees & Salary থেকে একটি Employee সিলেক্ট করুন! Employee ছাড়া কাউকে User বানানো যাবে না।');
  const emp = (DB.employees || []).find(e => Number(e.id) === empId);
  if (!emp) return alert('Employee পাওয়া যায়নি!');
  const permissions = getPermCheckboxes('u-perm-grid');
  const r = await window.api.addUser({
    employeeId: emp.id,
    name: emp.name,
    username: $('u-un').value,
    role: $('u-role').value,
    password: $('u-pw').value,
    permissions
  });
  if (!r.ok) return alert(r.msg);
  USERS = r.users;
  if (r.maxUsers) MAX_USERS = r.maxUsers;
  if ($('u-emp-id')) $('u-emp-id').value = '';
  ['u-un','u-pw'].forEach(i => { if ($(i)) $(i).value = ''; });
  presetAddUserPerms();
  rUsers();
}

async function delU(id) {
  if (!(await appConfirm('এই ইউজার অ্যাকাউন্টটি মুছে ফেলবেন? (Remove user access?)'))) return;
  const r = await window.api.deleteUser(id);
  if (r.ok) { USERS = r.users; rUsers(); }
  else alert(r.msg);
}

function rUsers() {
  populateUserEmployeeSelect();
  const limitText = MAX_USERS === 'UNLIMITED' ? 'Unlimited' : (MAX_USERS || 1);
  const atLimit = MAX_USERS !== 'UNLIMITED' && USERS.length >= Number(limitText);
  if ($('u-limit-badge')) {
    $('u-limit-badge').innerText = `Users: ${USERS.length} / ${limitText}`;
    $('u-limit-badge').className = 'badge ' + (atLimit ? 'b-low' : 'b-ok');
  }
  if ($('u-add-btn')) {
    $('u-add-btn').disabled = atLimit;
    $('u-add-btn').innerText = atLimit
      ? `🔒 User Limit Reached (${USERS.length}/${limitText})`
      : '+ Add Employee as User';
  }
  if (!$('u-tb')) return;
  $('u-tb').innerHTML = USERS.map(u => {
    const cnt = u.id === 1 ? 'All (Owner)' : `${(u.permissions || []).length}/${PERM_DEFS.length} Options`;
    const empTag = u.employeeCode ? `<small style="color:#0f766e;font-weight:700">[${esc(u.employeeCode)}]</small> ` : '';
    return `<tr>
      <td>${empTag}${esc(u.name)}</td>
      <td>${esc(u.username)}</td>
      <td>${esc(u.role)}</td>
      <td><span class="badge b-ok">${cnt}</span></td>
      <td>${u.id !== 1 ? `<button class="btn-sm btn-w" onclick="openPermModal(${u.id})">🔑 Access</button> <button class="btn-d btn-sm" onclick="delU(${u.id})">×</button>` : '<small style="color:#64748b">Full Access (Owner)</small>'}</td>
    </tr>`;
  }).join('');
}

function openPermModal(id) {
  const u = USERS.find(x => x.id === id);
  if (!u || u.id === 1) return;
  $('pmu-id').value = u.id;
  $('pmu-title').innerText = `${u.name} (${u.username})`;
  $('pmu-role').value = u.role || 'Salesman';
  renderPermCheckboxes('pmu-grid', u.permissions || []);
  openM('perm-modal');
}

async function saveUserPerms() {
  const id = Number($('pmu-id').value);
  const role = $('pmu-role').value;
  const permissions = getPermCheckboxes('pmu-grid');
  const r = await window.api.updateUserPerms({ id, role, permissions });
  if (!r.ok) return alert(r.msg);
  USERS = r.users;
  if (USER && USER.id === id) {
    const updated = USERS.find(x => x.id === id);
    if (updated) {
      USER.role = updated.role;
      USER.permissions = updated.permissions;
      $('user-badge').innerText = `${USER.name} (${USER.role})`;
      applyPermissions();
    }
  }
  closeM('perm-modal');
  rUsers();
}

async function doBk() { const r = await window.api.backupDB(); if (r.ok) alert('Saved: ' + r.filePath); }
function getDriveVaultBaseUrl() {
  const saved = (localStorage.getItem('pc_drive_vault_url') || '').trim();
  const fromLic = String((LICENSE_INFO && LICENSE_INFO.monitorUrl) || '').trim();
  const base = (saved || fromLic || 'https://ais-dev-pkkn7lun6i47yoks2naazf-455132936760.asia-southeast1.run.app').replace(/\/+$/, '');
  return base;
}

function getDriveBrowserPref() {
  return localStorage.getItem('pc_drive_browser') || 'chrome';
}

function saveDriveBrowserPref(val) {
  const chosen = val || $('gd-browser-pref')?.value || $('bk-browser-pref')?.value || 'chrome';
  try { localStorage.setItem('pc_drive_browser', chosen); } catch {}
  if ($('gd-browser-pref')) $('gd-browser-pref').value = chosen;
  if ($('bk-browser-pref')) $('bk-browser-pref').value = chosen;
}

function applyAutoBackupConfigToUi(cfg) {
  if (!cfg) return;
  if ($('gd-auto-enabled')) $('gd-auto-enabled').checked = !!cfg.enabled;
  if ($('bk-auto-enabled')) $('bk-auto-enabled').checked = !!cfg.enabled;
  if ($('gd-auto-interval')) $('gd-auto-interval').value = String(cfg.intervalMin ?? 0);
  if ($('gd-auto-folder')) $('gd-auto-folder').value = cfg.folderPath || '';
  if ($('bk-auto-folder')) $('bk-auto-folder').value = cfg.folderPath || '';
  const statusColor = cfg.lastError ? '#dc2626' : (cfg.lastBackupAt ? '#059669' : '#64748b');
  const statusText = cfg.lastError
    ? '⚠️ Auto-Backup Error: ' + cfg.lastError
    : cfg.lastBackupAt
    ? '✅ সর্বশেষ Auto-Backup: ' + new Date(cfg.lastBackupAt).toLocaleString() + (cfg.lastFilePath ? ' (' + cfg.lastFilePath + ')' : '')
    : (cfg.enabled
      ? '✅ Auto-Backup চালু আছে — কোনো পরিবর্তন হলেই অটো সেভ হবে।'
      : 'ℹ️ Auto-Backup চালু করতে উপরের টিক দিন ও ফোল্ডার Create/Select করুন।');
  if ($('gd-auto-status')) {
    $('gd-auto-status').style.color = statusColor;
    $('gd-auto-status').innerText = statusText;
  }
  if ($('bk-auto-status')) {
    $('bk-auto-status').style.color = statusColor;
    $('bk-auto-status').innerText = statusText;
  }
}

async function loadAutoBackupUi() {
  if (!window.api || typeof window.api.openExternal !== 'function') return;
  try {
    const res = await window.api.openExternal({ action: 'get-auto-backup-config' });
    if (res && res.config) applyAutoBackupConfigToUi(res.config);
  } catch {}
}

async function createAutoBackupFolder() {
  if (!window.api || typeof window.api.openExternal !== 'function') {
    return alert('Auto-Backup Folder কেবল মূল Desktop অ্যাপে তৈরি করা যায়।');
  }
  const res = await window.api.openExternal({ action: 'create-auto-backup-folder' });
  if (res && res.config) applyAutoBackupConfigToUi(res.config);
  if (res && res.ok) {
    alert('✅ পিসিতে Auto-Backup ফোল্ডার তৈরি ও চালু হয়েছে!\n\nফোল্ডার: ' + (res.folderPath || res.config?.folderPath || '') + '\nফাইল: pharmacare-latest-backup.json\n\nএখন:\n১) Google Drive for Desktop থাকলে এই ফোল্ডারটি একবার দেখিয়ে দিন, অথবা\n২) Chrome-এ Google Drive Vault খুলে এই ফোল্ডার / pharmacare-latest-backup.json ফাইলটি একবার লিংক করে দিন — এরপর প্রতিবার অটো ব্যাকআপ আপডেট নেবে!');
  }
}

async function openAutoBackupFolder() {
  if (!window.api || typeof window.api.openExternal !== 'function') {
    return alert('কেবল মূল Desktop অ্যাপ থেকে ফোল্ডার ওপেন করা যায়।');
  }
  const res = await window.api.openExternal({ action: 'open-auto-backup-folder' });
  if (res && !res.ok && res.msg) alert(res.msg);
}

async function pickAutoBackupFolder() {
  if (!window.api || typeof window.api.openExternal !== 'function') {
    return alert('Auto-Backup Folder কেবল মূল Desktop অ্যাপে সেট করা যায়।');
  }
  const res = await window.api.openExternal({ action: 'pick-auto-backup-folder' });
  if (res && res.config) applyAutoBackupConfigToUi(res.config);
  if (res && res.ok) {
    alert('✅ Auto-Backup ফোল্ডার সেট হয়েছে ও প্রথম ব্যাকআপ সেভ হয়েছে!\n\nফোল্ডার: ' + (res.config?.folderPath || '') + '\nএখন Google Drive বা Chrome Vault-এ এই ফোল্ডার / pharmacare-latest-backup.json ফাইলটি একবার দেখিয়ে দিন — এরপর থেকে অটো আপডেট নেবে!');
  }
}

async function saveAutoBackupSettings(fromBkBox) {
  if (!window.api || typeof window.api.openExternal !== 'function') return;
  const enabled = fromBkBox ? !!$('bk-auto-enabled')?.checked : !!$('gd-auto-enabled')?.checked;
  const intervalMin = Number($('gd-auto-interval')?.value || 0);
  const res = await window.api.openExternal({
    action: 'save-auto-backup-config',
    enabled,
    intervalMin
  });
  if (res && res.config) applyAutoBackupConfigToUi(res.config);
}

async function runAutoBackupNow() {
  if (!window.api || typeof window.api.openExternal !== 'function') return;
  const res = await window.api.openExternal({ action: 'run-auto-backup-now' });
  if (res && res.config) applyAutoBackupConfigToUi(res.config);
  if (res && !res.ok && res.msg) alert('Auto-Backup Error: ' + res.msg);
}

function initDriveBackupTab() {
  if ($('gd-vault-url') && !$('gd-vault-url').value) {
    $('gd-vault-url').value = getDriveVaultBaseUrl();
  }
  const br = getDriveBrowserPref();
  if ($('gd-browser-pref')) $('gd-browser-pref').value = br;
  if ($('bk-browser-pref')) $('bk-browser-pref').value = br;
  loadAutoBackupUi();
}

async function openGoogleDriveVault() {
  const raw = ($('gd-vault-url')?.value || getDriveVaultBaseUrl()).trim().replace(/\/+$/, '');
  if (!raw || !/^https?:\/\//i.test(raw)) {
    return alert('দয়া করে আপনার Web Dashboard URL দিন (যেমন: https://...run.app বা http://localhost:3000)');
  }
  try { localStorage.setItem('pc_drive_vault_url', raw); } catch {}
  const browser = getDriveBrowserPref();
  const targetUrl = raw + '/?view=drive';
  if (window.api && typeof window.api.openExternal === 'function') {
    const res = await window.api.openExternal({ url: targetUrl, browser });
    if (res) {
      if ($('gd-backup-status') && res && typeof res === 'object') {
        const names = { chrome: 'Google Chrome', edge: 'Microsoft Edge', firefox: 'Mozilla Firefox', brave: 'Brave', default: 'Default Browser' };
        $('gd-backup-status').innerText = res.fallback
          ? 'ℹ️ এই পিসিতে ' + (names[res.requested] || res.requested) + ' পাওয়া যায়নি, তাই System Default Browser-এ খোলা হয়েছে।'
          : '✅ ' + (names[res.launched] || res.launched) + '-এ Google Drive Backup Vault খোলা হয়েছে!';
      }
      return;
    }
  }
  window.open(targetUrl, '_blank');
}

async function doBkDrive(autoOpenVault) {
  try {
    if (window.IS_MOBILE_APK && window.api && typeof window.api.backupDB === 'function') {
      const bkRes = await window.api.backupDB();
      if ($('gd-backup-status') && bkRes && bkRes.ok) {
        $('gd-backup-status').innerText = '✅ ব্যাকআপ ফাইল সেভ ও Share খোলা হয়েছে (' + (bkRes.filePath || 'Documents/PharmaCare_Backups') + ') — এখান থেকে Google Drive বা WhatsApp-এ সেভ করতে পারবেন।';
      }
      if (autoOpenVault) await openGoogleDriveVault();
      return;
    }
    const latestRaw = (window.api && typeof window.api.getDB === 'function') ? await window.api.getDB() : DB;
    const compact = { ...(latestRaw || DB || {}) };
    const usedIds = new Set();
    ['sales', 'purchases', 'purchaseOrders', 'prescriptions'].forEach(k => {
      (Array.isArray(compact[k]) ? compact[k] : []).forEach(doc => {
        (Array.isArray(doc?.items) ? doc.items : []).forEach(it => { if (it?.id != null) usedIds.add(Number(it.id)); });
      });
    });
    ['salesReturns', 'purchaseReturns'].forEach(k => {
      (Array.isArray(compact[k]) ? compact[k] : []).forEach(r => { if (r?.medId != null) usedIds.add(Number(r.medId)); });
    });
    if (Array.isArray(compact.medicines)) {
      compact.medicines = compact.medicines.filter(m => !m.isCatalog || (Number(m.stockPcs) || 0) > 0 || (Number(m.openingStock) || 0) > 0 || usedIds.has(Number(m.id)));
    }
    if (Array.isArray(compact.activityLogs) && compact.activityLogs.length > 200) {
      compact.activityLogs = compact.activityLogs.slice(0, 200);
    }
    const json = JSON.stringify(compact);
    const fname = 'pharmacare-backup-' + today() + '.json';
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fname;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    if ($('gd-backup-status')) {
      $('gd-backup-status').innerText = '✅ ' + fname + ' ডাউনলোড হয়েছে! এখন নিচের "Open Google Drive Backup Vault" বাটনে ক্লিক করে আপলোড করুন।';
    }
    if (autoOpenVault) {
      await openGoogleDriveVault();
    } else {
      alert('✅ ' + fname + ' তৈরি হয়ে ডাউনলোড হয়েছে!\nএখন "Google Drive Backup" মেনু বা ওয়েব ড্যাশবোর্ডে গিয়ে Google Drive-এ সেভ করুন।');
    }
  } catch (err) {
    alert('Backup export error: ' + (err?.message || err));
  }
}
function ensureClientDBShape(rawDb) {
  const db = rawDb && typeof rawDb === 'object' ? rawDb : {};
  const cols = [
    'medicines', 'sales', 'customers', 'suppliers', 'purchases', 'purchaseOrders',
    'expenses', 'incomes', 'dueHistory', 'supplierPayments',
    'salesReturns', 'purchaseReturns', 'transfers', 'ownerLedger', 'prescriptions',
    'employees', 'salaryRecords', 'activityLogs', 'users', 'userSummaries'
  ];
  cols.forEach(k => { if (!Array.isArray(db[k])) db[k] = []; });
  if (!db.shopInfo || typeof db.shopInfo !== 'object') db.shopInfo = { name: '', address: '', phone: '', logo: '', printFormat: 'A4' };
  if (!db.doctorInfo || typeof db.doctorInfo !== 'object') db.doctorInfo = { name: 'Dr. S. Rahman', degree: 'MBBS, BCS (Health)' };
  return db;
}

async function doRs() {
  if (!(await appConfirm('Save File আপলোড করলে বর্তমান ডাটা বদলে ওই ফাইলের ডাটা চলে আসবে। নিশ্চিত?'))) return;
  const r = await window.api.restoreDB();
  if (!r || !r.ok) {
    if (r && r.msg) alert('⚠️ Restore ব্যর্থ: ' + r.msg);
    return;
  }
  DB = ensureClientDBShape(r.db);
  if (isAdm() && hasLicenseFeature('user_manage') && window.api && typeof window.api.getUsers === 'function') {
    try { USERS = await window.api.getUsers(); } catch {}
  }
  applyPermissions();
  rShopInfo();
  if (typeof renderLoginBranding === 'function') renderLoginBranding(getShopDisplay());
  try {
    renderAll();
    if (isAdm() && hasLicenseFeature('user_manage') && typeof rUsers === 'function') rUsers();
  } catch (renderErr) {
    alert('⚠️ ডাটা লোড হয়েছে, কিন্তু স্ক্রিন রিফ্রেশে সমস্যা হয়েছে: ' + (renderErr?.message || renderErr));
  }
  const st = r.stats || {
    sales: DB.sales.length,
    purchases: DB.purchases.length,
    customers: DB.customers.length,
    suppliers: DB.suppliers.length,
    stockMeds: DB.medicines.filter(isActiveMed).length
  };
  const totalBusinessRows = (st.sales || 0) + (st.purchases || 0) + (st.customers || 0) + (st.suppliers || 0) + (st.stockMeds || 0);
  if (totalBusinessRows === 0) {
    const emptyMsg = '⚠️ ফাইলটি লোড হয়েছে, কিন্তু এই ফাইলের ভেতরেই Sales/Purchase/Client/Stock সংখ্যা ০ (ফাঁকা)!\n\nসম্ভাব্য কারণ: Reset করার পর একই Auto-Backup ফাইলের ওপর ফাঁকা ডাটা সেভ হয়ে গিয়েছিল।\nসমাধান: আপনার পিসির "before-reset" / আগের তারিখের ব্যাকআপ ফাইল অথবা Google Drive Vault থেকে আগের ব্যাকআপ ডাউনলোড করে আপলোড করুন।';
    if ($('gd-backup-status')) { $('gd-backup-status').style.color = '#d97706'; $('gd-backup-status').innerText = emptyMsg; }
    return alert(emptyMsg);
  }
  const okMsg = '✅ Save File Restored!\n\n' +
    '• Sales: ' + (st.sales || 0) + '\n' +
    '• Purchase: ' + (st.purchases || 0) + '\n' +
    '• Clients: ' + (st.customers || 0) + '\n' +
    '• Suppliers: ' + (st.suppliers || 0) + '\n' +
    '• Active Stock Items: ' + (st.stockMeds || 0);
  if ($('gd-backup-status')) {
    $('gd-backup-status').style.color = '#059669';
    $('gd-backup-status').innerText = '✅ ব্যাকআপ সফলভাবে রিস্টোর হয়েছে! (Sales: ' + (st.sales || 0) + ', Purchase: ' + (st.purchases || 0) + ', Clients: ' + (st.customers || 0) + ', Stock: ' + (st.stockMeds || 0) + ')';
  }
  alert(okMsg);
}

async function doReset() {
  if (!(await appConfirm('সতর্কতা! সব Sales, Purchase, Stock ও হিসাব মুছে সফটওয়্যার ফ্রেশ হয়ে যাবে। আগে Backup নিতে চাইলে Cancel করুন।'))) return;
  if (!(await appConfirm('আপনি কি ১০০% নিশ্চিত যে সব ডাটা Reset করবেন?'))) return;
  const r = await window.api.resetDB();
  if (r.ok) {
    DB = ensureClientDBShape(r.db);
    applyPermissions();
    rShopInfo();
    renderAll();
    const snapNote = r.preResetBackupPath ? ('\n\n🛡️ নিরাপত্তার জন্য Reset-এর আগের ডাটা অটো সেভ রাখা হয়েছে:\n' + r.preResetBackupPath) : '';
    alert('✅ সফটওয়্যার ফ্রেশ রিসেট সম্পন্ন হয়েছে!' + snapNote);
  }
}

function toggleMobMenu() {
  const sb = document.querySelector('.sidebar');
  if (!sb) return;
  const isOpen = sb.classList.toggle('open');
  $('mob-backdrop')?.classList.toggle('open', isOpen);
}

// DOCTOR PRESCRIPTION (RX PAD) ENGINE
let RX_ITEMS = [];
let RX_SEL_MED = null;

function initRxDefaults() {
  const di = DB.doctorInfo || {};
  if ($('rx-doc-name') && !$('rx-doc-name').value) $('rx-doc-name').value = di.name || 'Dr. S. Rahman';
  if ($('rx-doc-deg') && !$('rx-doc-deg').value) $('rx-doc-deg').value = di.degree || 'MBBS, BCS (Health)';
  if ($('rx-date') && !$('rx-date').value) $('rx-date').value = today();
  renderRxItems();
}

function resetRxForm() {
  if ($('rx-edit-id')) $('rx-edit-id').value = '';
  if ($('rx-date')) $('rx-date').value = today();
  if ($('rx-pt-name')) $('rx-pt-name').value = '';
  if ($('rx-pt-age')) $('rx-pt-age').value = '';
  if ($('rx-pt-gender')) $('rx-pt-gender').value = 'Male';
  if ($('rx-pt-weight')) $('rx-pt-weight').value = '';
  if ($('rx-pt-phone')) $('rx-pt-phone').value = '';
  if ($('rx-pt-addr')) $('rx-pt-addr').value = '';
  if ($('rx-complaints')) $('rx-complaints').value = '';
  if ($('rx-advice')) $('rx-advice').value = '';
  if ($('rx-followup')) $('rx-followup').value = '';
  if ($('rx-med-q')) $('rx-med-q').value = '';
  if ($('rx-med-note')) $('rx-med-note').value = '';
  RX_ITEMS = [];
  RX_SEL_MED = null;
  renderRxItems();
}

function updateRxMedCount() {
  const el = $('rx-med-count');
  if (!el) return;
  const meds = DB.medicines || [];
  const added = meds.filter(isActiveMed).length;
  el.innerText = `${added} Added / ${meds.length} Total`;
}

function searchRxMed() {
  const q = ($('rx-med-q')?.value || '').trim().toLowerCase();
  const drop = $('rx-med-drop');
  if (!drop) return;
  RX_SEL_MED = null;

  const meds = DB.medicines || [];
  const prioritize = arr => arr.sort((a, b) => {
    const pa = isActiveMed(a) ? 1 : 0;
    const pb = isActiveMed(b) ? 1 : 0;
    if (pa !== pb) return pb - pa;
    return (Number(b.id) || 0) - (Number(a.id) || 0);
  });

  let list;
  if (!q) {
    list = prioritize(meds.filter(isActiveMed)).slice(0, 200);
  } else {
    const tokens = q.split(/\s+/).filter(Boolean);
    const matched = [];
    for (let i = 0; i < meds.length; i++) {
      const m = meds[i];
      const hay = ((m.name || '') + ' ' + (m.generic || '') + ' ' + (m.brand || '') + ' ' + (m.code || '') + ' ' + (m.barcode || '')).toLowerCase();
      let ok = true;
      for (let t = 0; t < tokens.length; t++) {
        if (!hay.includes(tokens[t])) { ok = false; break; }
      }
      if (ok) matched.push(m);
    }
    list = prioritize(matched).slice(0, 80);
  }

  if (!list.length) {
    drop.innerHTML = `<div class="sopt" style="display:flex;justify-content:space-between;align-items:center;gap:6px"><span>ওষুধ পাওয়া যায়নি</span><button type="button" class="btn-sm" onmousedown="openMedModal()">+ Add New Medicine</button></div>`;
    drop.style.display = 'block';
    return;
  }
  drop.innerHTML = list.map(m => {
    const addedBadge = (m.stockPcs || 0) > 0
      ? `<span class="badge b-ok">Stk:${m.stockPcs}</span>`
      : !m.isCatalog
        ? `<span class="badge b-ok">Added</span>`
        : `<span class="badge" style="background:#f1f5f9;color:#475569">Catalog</span>`;
    return `
    <div class="sopt" style="display:flex;justify-content:space-between;align-items:center;gap:8px" onmousedown="pickRxMed(${m.id})">
      <div>
        <b>${esc(m.name)}</b> <small style="color:#64748b">${esc(m.brand || '')}</small><br>
        <small style="color:#0f766e">${esc(m.generic || '')}</small>
      </div>
      ${addedBadge}
    </div>`;
  }).join('');
  drop.style.display = 'block';
}

function pickRxMed(id) {
  const m = (DB.medicines || []).find(x => x.id === id);
  if (!m) return;
  RX_SEL_MED = m;
  if ($('rx-med-q')) $('rx-med-q').value = m.name;
  if ($('rx-med-drop')) $('rx-med-drop').style.display = 'none';
}

document.addEventListener('click', e => {
  if (!e.target.closest('#rx-med-q') && !e.target.closest('#rx-med-drop')) {
    if ($('rx-med-drop')) $('rx-med-drop').style.display = 'none';
  }
});

function addRxItem() {
  const name = (RX_SEL_MED?.name || $('rx-med-q')?.value || '').trim();
  if (!name) return alert('আগে ওষুধ সার্চ করে সিলেক্ট করুন বা নাম লিখুন!');
  RX_ITEMS.push({
    medId: RX_SEL_MED?.id || null,
    name,
    generic: RX_SEL_MED?.generic || '',
    brand: RX_SEL_MED?.brand || '',
    doseSchedule: ($('rx-med-dose')?.value || '1+0+1').trim(),
    mealTiming: ($('rx-med-meal')?.value || 'খাবার পর (After Meal)').trim(),
    duration: ($('rx-med-dur')?.value || '7 Days').trim(),
    note: ($('rx-med-note')?.value || '').trim()
  });
  RX_SEL_MED = null;
  if ($('rx-med-q')) $('rx-med-q').value = '';
  if ($('rx-med-note')) $('rx-med-note').value = '';
  renderRxItems();
}

function removeRxItem(idx) {
  RX_ITEMS.splice(idx, 1);
  renderRxItems();
}

function renderRxItems() {
  const tb = $('rx-items-tb');
  if (!tb) return;
  tb.innerHTML = RX_ITEMS.map((it, idx) => `
    <tr>
      <td>${idx + 1}</td>
      <td><b>${esc(it.name)}</b><br><small style="color:#64748b">${esc(it.generic || '')}</small></td>
      <td>${esc(it.doseSchedule)}</td>
      <td>${esc(it.mealTiming)}</td>
      <td>${esc(it.duration)}</td>
      <td>${esc(it.note || '-')}</td>
      <td><button type="button" class="btn-sm btn-d" onclick="removeRxItem(${idx})">✕</button></td>
    </tr>`).join('') || '<tr><td colspan="7" style="color:#64748b;text-align:center">এখনো কোনো ওষুধ যোগ করা হয়নি</td></tr>';
}

async function saveRx(afterAction = true) {
  const ptName = ($('rx-pt-name')?.value || '').trim();
  if (!ptName) return alert('রোগীর নাম (Patient Name) লিখুন!');
  if (!RX_ITEMS.length) return alert('অন্তত একটি ওষুধ Prescription-এ যোগ করুন!');
  const payload = {
    id: ($('rx-edit-id')?.value || '').trim() || undefined,
    date: $('rx-date')?.value || today(),
    doctorName: ($('rx-doc-name')?.value || '').trim() || 'Dr. S. Rahman',
    doctorDegree: ($('rx-doc-deg')?.value || '').trim(),
    patientName: ptName,
    patientAge: ($('rx-pt-age')?.value || '').trim(),
    patientGender: $('rx-pt-gender')?.value || 'Male',
    patientWeight: ($('rx-pt-weight')?.value || '').trim(),
    patientPhone: ($('rx-pt-phone')?.value || '').trim(),
    patientAddress: ($('rx-pt-addr')?.value || '').trim(),
    complaints: ($('rx-complaints')?.value || '').trim(),
    advice: ($('rx-advice')?.value || '').trim(),
    followUpDate: $('rx-followup')?.value || '',
    items: [...RX_ITEMS]
  };
  const r = await window.api.savePrescription(payload);
  if (!r || !r.ok) return alert(r?.msg || 'সেভ করা যায়নি!');
  DB = r.db;
  resetRxForm();
  rPrescriptions();
  if (afterAction === true) previewRx(r.rx.id);
  else if (afterAction === 'wa') shareRxWhatsAppPdf(r.rx.id);
  else alert(`✅ Prescription ${r.rx.id} সেভ হয়েছে!`);
}

function editRx(id) {
  const rx = (DB.prescriptions || []).find(x => x.id === id);
  if (!rx) return;
  if ($('rx-edit-id')) $('rx-edit-id').value = rx.id;
  if ($('rx-doc-name')) $('rx-doc-name').value = rx.doctorName || '';
  if ($('rx-doc-deg')) $('rx-doc-deg').value = rx.doctorDegree || '';
  if ($('rx-date')) $('rx-date').value = (rx.date || '').split('T')[0] || today();
  if ($('rx-pt-name')) $('rx-pt-name').value = rx.patientName || '';
  if ($('rx-pt-age')) $('rx-pt-age').value = rx.patientAge || '';
  if ($('rx-pt-gender')) $('rx-pt-gender').value = rx.patientGender || 'Male';
  if ($('rx-pt-weight')) $('rx-pt-weight').value = rx.patientWeight || '';
  if ($('rx-pt-phone')) $('rx-pt-phone').value = rx.patientPhone || '';
  if ($('rx-pt-addr')) $('rx-pt-addr').value = rx.patientAddress || '';
  if ($('rx-complaints')) $('rx-complaints').value = rx.complaints || '';
  if ($('rx-advice')) $('rx-advice').value = rx.advice || '';
  if ($('rx-followup')) $('rx-followup').value = rx.followUpDate || '';
  RX_ITEMS = (rx.items || []).map(x => ({ ...x }));
  renderRxItems();
  document.querySelector('.main')?.scrollTo({ top: 0, behavior: 'smooth' });
}

async function delRx(id) {
  if (!(await appConfirm(`Prescription ${id} মুছে ফেলবেন?`))) return;
  const r = await window.api.delPrescription(id);
  if (r && r.ok) {
    DB = r.db;
    rPrescriptions();
  }
}

function rPrescriptions() {
  const tb = $('rx-tb');
  if (!tb) return;
  const q = ($('rx-q')?.value || '').trim().toLowerCase();
  const list = (DB.prescriptions || []).filter(rx =>
    !q ||
    (rx.id || '').toLowerCase().includes(q) ||
    (rx.patientName || '').toLowerCase().includes(q) ||
    (rx.patientPhone || '').includes(q) ||
    (rx.patientAddress || '').toLowerCase().includes(q)
  );
  tb.innerHTML = list.slice(0, 200).map(rx => `
    <tr>
      <td><b>${esc(rx.id)}</b></td>
      <td>${new Date(rx.date).toLocaleDateString()}</td>
      <td><b>${esc(rx.patientName)}</b><br><small style="color:#64748b">${esc(rx.patientPhone || '')}</small></td>
      <td>${esc(rx.patientAge || '-')} / ${esc(rx.patientWeight || '-')}</td>
      <td>${esc(rx.patientAddress || '-')}</td>
      <td><small>${(rx.items || []).map(i => esc(i.name)).join(', ')}</small></td>
      <td>${byCellHtml(rx)}</td>
      <td style="white-space:nowrap">
        <button class="btn-sm" onclick="previewRx('${esc(rx.id)}')">🖨️ Preview</button>
        <button class="btn-sm" style="background:#16a34a" onclick="shareRxWhatsAppPdf('${esc(rx.id)}')">💬 WA PDF</button>
        <button class="btn-sm btn-k" onclick="editRx('${esc(rx.id)}')">✏️</button>
        <button class="btn-sm btn-d" onclick="delRx('${esc(rx.id)}')">🗑️</button>
      </td>
    </tr>`).join('') || '<tr><td colspan="8" style="text-align:center;color:#64748b">এখনো কোনো Prescription নেই</td></tr>';
}

function buildRxPrintHtml(rx) {
  const disp = getShopDisplay();
  const rows = (rx.items || []).map((it, idx) => `
    <tr>
      <td>${idx + 1}</td>
      <td>
        <b>${esc(it.name)}</b>
        ${it.generic ? `<br><small style="color:#475569">${esc(it.generic)}</small>` : ''}
        ${it.note ? `<br><small style="color:#0f766e">Note: ${esc(it.note)}</small>` : ''}
      </td>
      <td><b>${esc(it.doseSchedule || '-')}</b></td>
      <td>${esc(it.mealTiming || '-')}</td>
      <td class="r"><b>${esc(it.duration || '-')}</b></td>
    </tr>`).join('');

  return `
    <div style="border-top:4px solid #0f766e;padding-top:10px">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1.5px solid #cbd5e1;padding-bottom:10px;margin-bottom:10px">
        <div style="display:flex;gap:10px;align-items:flex-start">
          ${disp.logo ? `<img src="${disp.logo}" style="max-height:54px;max-width:110px;object-fit:contain">` : ''}
          <div>
            <h2 style="margin:0;color:#0f172a">${esc(disp.name)}</h2>
            ${disp.address ? `<div style="font-size:12px;color:#475569">${esc(disp.address)}</div>` : ''}
            ${disp.phone ? `<div style="font-size:12px;color:#475569">Phone: ${esc(disp.phone)}</div>` : ''}
          </div>
        </div>
        <div style="text-align:right">
          <div style="font-size:15px;font-weight:700;color:#0f766e">${esc(rx.doctorName || 'Doctor')}</div>
          ${rx.doctorDegree ? `<div style="font-size:11.5px;color:#475569">${esc(rx.doctorDegree)}</div>` : ''}
          <div style="font-size:11.5px;color:#64748b;margin-top:3px">${esc(rx.id)} | ${new Date(rx.date).toLocaleDateString()}</div>
        </div>
      </div>

      <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;padding:8px 10px;margin-bottom:10px;font-size:12.5px;line-height:1.6">
        <b>Patient:</b> ${esc(rx.patientName)} &nbsp;|&nbsp;
        <b>Age/Sex:</b> ${esc(rx.patientAge || '-')} (${esc(rx.patientGender || '-')}) &nbsp;|&nbsp;
        <b>Weight:</b> ${esc(rx.patientWeight || '-')}<br>
        <b>Address:</b> ${esc(rx.patientAddress || '-')} &nbsp;|&nbsp;
        <b>Mobile:</b> ${esc(rx.patientPhone || '-')}
      </div>

      ${rx.complaints ? `<div style="border-left:3px solid #0f766e;background:#f0fdfa;padding:6px 10px;margin-bottom:10px;font-size:12.5px"><b>C/C &amp; Diagnosis:</b> ${esc(rx.complaints)}</div>` : ''}

      <div style="font-size:20px;font-weight:700;color:#0f766e;margin-bottom:4px">℞</div>
      <table>
        <thead>
          <tr><th style="width:32px">#</th><th>Medicine Name</th><th>Day &amp; Time</th><th>Meal (আগে / পরে)</th><th class="r">Days</th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>

      ${(rx.advice || rx.followUpDate) ? `
        <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;padding:8px 10px;margin-top:12px;font-size:12.5px">
          ${rx.advice ? `<div><b>Advice / পরামর্শ:</b> ${esc(rx.advice)}</div>` : ''}
          ${rx.followUpDate ? `<div><b>Next Visit:</b> ${esc(rx.followUpDate)}</div>` : ''}
        </div>` : ''}

      <div style="margin-top:38px;display:flex;justify-content:space-between;align-items:flex-end;font-size:12px;color:#475569">
        <span>Prepared by: <b>${esc(byTextLabel(rx))}</b> · Printed by ${esc(disp.name)}</span>
        <div style="text-align:center;border-top:1px solid #64748b;padding:4px 18px 0">
          <b>${esc(rx.doctorName || 'Doctor Signature')}</b>
        </div>
      </div>
    </div>`;
}

function previewRx(id) {
  const rx = (DB.prescriptions || []).find(x => x.id === id);
  if (!rx) return;
  const disp = getShopDisplay();
  const fmt = disp.printFormat === 'A5' ? 'A5' : 'A4';
  window.api.printPreview({
    title: `Prescription_${rx.id}_${rx.patientName}`,
    format: fmt,
    html: buildRxPrintHtml(rx)
  });
}

async function shareRxWhatsAppPdf(id) {
  const rx = (DB.prescriptions || []).find(x => x.id === id);
  if (!rx) return;
  const disp = getShopDisplay();
  const text = `*${disp.name} — Prescription (${rx.id})*\nPrepared By: ${byTextLabel(rx)}\nDoctor: ${rx.doctorName}\nPatient: ${rx.patientName}${rx.patientAge ? ` (${rx.patientAge})` : ''}${rx.patientWeight ? ` | Weight: ${rx.patientWeight}` : ''}\nDate: ${new Date(rx.date).toLocaleDateString()}\n\nMedicines:\n${(rx.items || []).map((m, i) => `${i + 1}. ${m.name} — ${m.doseSchedule} (${m.mealTiming}) — ${m.duration}`).join('\n')}${rx.advice ? `\n\nAdvice: ${rx.advice}` : ''}`;
  const ph = fmtWaPhone(rx.patientPhone || '');
  if (window.api && typeof window.api.exportPdf === 'function') {
    const r = await window.api.exportPdf({
      title: `Prescription_${rx.id}_${rx.patientName}`,
      html: buildRxPrintHtml(rx),
      format: 'A4',
      phone: ph,
      shareText: text,
      openWhatsApp: true
    });
    if (r && r.ok) {
      alert('✅ Prescription PDF সেভ হয়েছে এবং WhatsApp খুলছে! ডাউনলোড ফোল্ডার থেকে PDF ফাইলটি চ্যাটে ড্র্যাগ/অ্যাটাচ করুন।');
      return;
    }
  }
  openShareModal({ title: `Prescription ${rx.id}`, phone: rx.patientPhone || '', text, html: buildRxPrintHtml(rx) });
}

function copyRemoteUrl(url) {
  if (!url) return;
  copyText(url, '✅ লিংক কপি হয়েছে: ' + url, 'rm-status');
}

function shareRemoteLinkWA(url, directMob) {
  if (!url) return;
  const disp = getShopDisplay();
  const note = directMob
    ? '(মোবাইলের যেকোনো ব্রাউজারে ওপেন করুন ও Username/Password দিয়ে Login করুন — Tailscale লাগবে না।)'
    : '(Tailscale চালু করে ব্রাউজারে ওপেন করুন এবং আপনার Username/Password দিয়ে Login করুন।)';
  const msg = `${disp.name} — Software Login Link:\n${url}\n\n${note}`;
  const waUrl = 'https://wa.me/?text=' + encodeURIComponent(msg);
  if (window.api && typeof window.api.openExternal === 'function') window.api.openExternal(waUrl);
  else window.open(waUrl, '_blank');
}

function renderLinkRow(url, isTs, isMob) {
  return `<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px">
    <b>${esc(url)}</b>
    <button type="button" class="btn-sm ${isTs || isMob ? '' : 'btn-k'}" data-url="${esc(url)}" onclick="copyRemoteUrl(this.dataset.url)">📋 Copy</button>
    <button type="button" class="btn-sm" style="background:#16a34a" data-url="${esc(url)}" onclick="shareRemoteLinkWA(this.dataset.url,${isMob ? 'true' : 'false'})">💬 Share WA</button>
  </div>`;
}

async function rRemoteInfo() {
  if (!window.api || typeof window.api.getRemoteInfo !== 'function') return;
  const r = await window.api.getRemoteInfo();
  if (!r) return;
  if ($('rm-pw-warn')) $('rm-pw-warn').style.display = r.hasDefaultAdmin ? 'block' : 'none';
  if ($('rm-auto-chk')) $('rm-auto-chk').checked = !!r.autoStart;
  if ($('rm-mob-auto-chk')) $('rm-mob-auto-chk').checked = !!r.mobileAutoStart;
  if ($('rm-srv-badge')) {
    $('rm-srv-badge').innerText = r.running ? `Active (Port ${r.port || 4545})` : 'Stopped';
    $('rm-srv-badge').className = 'badge ' + (r.running ? 'b-ok' : 'b-low');
  }
  if ($('rm-srv-btn')) {
    $('rm-srv-btn').innerText = r.running ? '⏹ Stop Link' : '🚀 Create / Start Link';
  }
  if ($('rm-ts')) {
    $('rm-ts').innerHTML = r.running
      ? ((r.tailscaleUrls || []).map(u => renderLinkRow(u, true, false)).join('') || '<span style="color:#b45309">Tailscale চালু নেই (পিসিতে Tailscale ওপেন করে ↻ Refresh চাপুন)</span>')
      : '<span style="color:#64748b">সার্ভার বন্ধ আছে — Create / Start Link চাপুন</span>';
  }
  if ($('rm-lan')) {
    $('rm-lan').innerHTML = r.running
      ? ((r.lanUrls || []).map(u => renderLinkRow(u, false, false)).join('') || '<span style="color:#64748b">Wi-Fi পাওয়া যায়নি</span>')
      : '<span style="color:#64748b">সার্ভার বন্ধ আছে</span>';
  }
  if ($('rm-mob-btn')) {
    $('rm-mob-btn').innerText = r.mobileRunning ? '⏹ Stop Mobile Link' : '🌐 Start Mobile Link';
    $('rm-mob-btn').style.background = r.mobileRunning ? '#dc2626' : '#2563eb';
  }
  if ($('rm-mob')) {
    if (r.mobileUrl) {
      $('rm-mob').innerHTML = renderLinkRow(r.mobileUrl, false, true);
    } else if (r.mobileRunning) {
      $('rm-mob').innerHTML = '<span style="color:#1d4ed8">⏳ লিংক তৈরি হচ্ছে... ২-৩ সেকেন্ড পর ↻ Refresh চাপুন</span>';
    } else if (r.mobileErr) {
      $('rm-mob').innerHTML = `<span style="color:#dc2626">⚠️ ${esc(r.mobileErr)}</span>`;
    } else {
      $('rm-mob').innerHTML = '<span style="color:#475569">Tailscale ছাড়া মোবাইলে চালাতে <b>🌐 Start Mobile Link</b> বাটনে চাপুন</span>';
    }
  }
}

async function toggleRemoteShare() {
  if (!window.api || typeof window.api.toggleRemoteServer !== 'function') return;
  const cur = await window.api.getRemoteInfo();
  const nextOn = !(cur && cur.running);
  const r = await window.api.toggleRemoteServer(nextOn);
  if ($('rm-status')) {
    $('rm-status').innerText = r && r.running
      ? '✅ শেয়ার লিংক চালু হয়েছে! এখন উপরের লিংক কপি বা WhatsApp-এ শেয়ার করুন।'
      : '⏸ শেয়ার লিংক বন্ধ করা হয়েছে।';
  }
  rRemoteInfo();
}

async function toggleRemoteAuto(on) {
  if (!window.api || typeof window.api.setRemoteAuto !== 'function') return;
  await window.api.setRemoteAuto(!!on);
  if ($('rm-status')) {
    $('rm-status').innerText = on
      ? '✅ অটো-স্টার্ট চালু হয়েছে — পিসি ও সফটওয়্যার খুললেই এই লিংক অটো অন থাকবে।'
      : 'অটো-স্টার্ট বন্ধ করা হয়েছে।';
  }
  rRemoteInfo();
}

async function toggleMobileTunnel() {
  if (!window.api || typeof window.api.toggleMobileTunnel !== 'function') return;
  const cur = await window.api.getRemoteInfo();
  const nextOn = !(cur && cur.mobileRunning);
  if ($('rm-mob-btn')) {
    $('rm-mob-btn').disabled = true;
    $('rm-mob-btn').innerText = nextOn ? '⏳ Starting...' : '⏳ Stopping...';
  }
  if ($('rm-status')) $('rm-status').innerText = nextOn ? '⏳ মোবাইল লিংক তৈরি হচ্ছে (প্রথমবার ১০-১৫ সেকেন্ড লাগতে পারে)...' : 'বন্ধ হচ্ছে...';
  const r = await window.api.toggleMobileTunnel(nextOn);
  if ($('rm-mob-btn')) $('rm-mob-btn').disabled = false;
  if ($('rm-status')) {
    $('rm-status').innerText = r && r.mobileUrl
      ? '✅ Tailscale-ছাড়া Direct Mobile Link চালু হয়েছে: ' + r.mobileUrl
      : (r && r.msg ? r.msg : '⏸ মোবাইল লিংক বন্ধ হয়েছে।');
  }
  rRemoteInfo();
}

async function toggleMobileAuto(on) {
  if (!window.api || typeof window.api.setMobileAuto !== 'function') return;
  await window.api.setMobileAuto(!!on);
  if ($('rm-status')) {
    $('rm-status').innerText = on
      ? '✅ মোবাইল লিংক অটো-স্টার্ট চালু হয়েছে।'
      : 'মোবাইল লিংক অটো-স্টার্ট বন্ধ করা হয়েছে।';
  }
  setTimeout(rRemoteInfo, 800);
}

// EMPLOYEES, DOCUMENTS & HAZIRA AUTO SALARY ENGINE
let EMP_PHOTO_DRAFT = '';
let EMP_DOCS_DRAFT = [];

function curMonthStr() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

function initSalDefaults() {
  if ($('sal-month') && !$('sal-month').value) $('sal-month').value = curMonthStr();
  if ($('sal-f-month') && !$('sal-f-month').value) $('sal-f-month').value = curMonthStr();
  if ($('sal-date') && !$('sal-date').value) $('sal-date').value = today();
  updSalEmpSelect();
}

function updEmpPhotoPreview() {
  const img = $('emp-photo-prev'), clr = $('emp-photo-clr');
  if (!img) return;
  if (EMP_PHOTO_DRAFT) {
    img.src = EMP_PHOTO_DRAFT;
    img.style.display = 'block';
    if (clr) clr.style.display = 'inline-block';
  } else {
    img.src = '';
    img.style.display = 'none';
    if (clr) clr.style.display = 'none';
  }
}

function onEmpPhotoPick(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const rd = new FileReader();
  rd.onload = ev => {
    const im = new Image();
    im.onload = () => {
      const maxS = 260, ratio = Math.min(1, maxS / im.width, maxS / im.height);
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(im.width * ratio));
      cv.height = Math.max(1, Math.round(im.height * ratio));
      cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
      EMP_PHOTO_DRAFT = cv.toDataURL('image/jpeg', 0.85);
      updEmpPhotoPreview();
    };
    im.src = ev.target.result;
  };
  rd.readAsDataURL(file);
}

function clearEmpPhoto() {
  EMP_PHOTO_DRAFT = '';
  if ($('emp-photo-file')) $('emp-photo-file').value = '';
  updEmpPhotoPreview();
}

function renderEmpDocsDraft() {
  const box = $('emp-docs-list');
  if (!box) return;
  box.innerHTML = EMP_DOCS_DRAFT.map((doc, idx) => `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;background:#fff;border:1px solid #cbd5e1;border-radius:6px;padding:4px 8px;margin-top:4px;font-size:12px">
      <span>📄 <b>${esc(doc.title || doc.fileName)}</b> <small style="color:#64748b">(${esc(doc.fileName)})</small></span>
      <button type="button" class="btn-sm btn-d" onclick="removeEmpDocDraft(${idx})">✕</button>
    </div>`).join('') || '<small style="color:#64748b">এখনো কোনো ডকুমেন্ট আপলোড করা হয়নি</small>';
}

function removeEmpDocDraft(idx) {
  EMP_DOCS_DRAFT.splice(idx, 1);
  renderEmpDocsDraft();
}

function onEmpDocsPick(e) {
  const files = e.target.files;
  if (!files || !files.length) return;
  const titleIn = ($('emp-doc-title')?.value || '').trim();
  Array.from(files).forEach(file => {
    const rd = new FileReader();
    rd.onload = ev => {
      const rawUrl = String(ev.target?.result || '');
      if (!rawUrl) return;
      const pushDoc = (dataUrl, mime) => {
        EMP_DOCS_DRAFT.push({
          id: Date.now() + Math.floor(Math.random() * 1000),
          title: titleIn || file.name.replace(/\.[^.]+$/, ''),
          fileName: file.name,
          mimeType: mime || file.type || 'application/octet-stream',
          dataUrl,
          uploadedAt: today()
        });
        if ($('emp-doc-title')) $('emp-doc-title').value = '';
        renderEmpDocsDraft();
      };
      if (file.type && file.type.startsWith('image/')) {
        const im = new Image();
        im.onload = () => {
          const maxDim = 1000;
          const ratio = Math.min(1, maxDim / im.width, maxDim / im.height);
          const cv = document.createElement('canvas');
          cv.width = Math.max(1, Math.round(im.width * ratio));
          cv.height = Math.max(1, Math.round(im.height * ratio));
          const ctx = cv.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, cv.width, cv.height);
          ctx.drawImage(im, 0, 0, cv.width, cv.height);
          pushDoc(cv.toDataURL('image/jpeg', 0.72), 'image/jpeg');
        };
        im.onerror = () => pushDoc(rawUrl, file.type);
        im.src = rawUrl;
      } else {
        pushDoc(rawUrl, file.type);
      }
    };
    rd.readAsDataURL(file);
  });
  e.target.value = '';
}

function openEmpModal(editId = null) {
  $('emp-id').value = editId || '';
  if (editId) {
    const emp = (DB.employees || []).find(x => x.id === editId);
    if (!emp) return;
    if ($('emp-m-title')) $('emp-m-title').innerText = `✏️ Edit Employee (${emp.code || ''})`;
    $('emp-name').value = emp.name || '';
    $('emp-desig').value = emp.designation || '';
    $('emp-phone').value = emp.phone || '';
    $('emp-join').value = emp.joiningDate || today();
    $('emp-addr').value = emp.address || '';
    $('emp-sal').value = emp.monthlySalary || 0;
    $('emp-wd').value = emp.workingDays || 30;
    $('emp-status').value = emp.status || 'Active';
    $('emp-note').value = emp.note || '';
    EMP_PHOTO_DRAFT = emp.photo || '';
    EMP_DOCS_DRAFT = Array.isArray(emp.documents) ? emp.documents.map(x => ({ ...x })) : [];
  } else {
    if ($('emp-m-title')) $('emp-m-title').innerText = '👤 Add New Employee';
    ['emp-name','emp-phone','emp-addr','emp-sal','emp-note','emp-doc-title'].forEach(i => { if ($(i)) $(i).value = ''; });
    $('emp-desig').value = 'Salesman';
    $('emp-join').value = today();
    $('emp-wd').value = '30';
    $('emp-status').value = 'Active';
    EMP_PHOTO_DRAFT = '';
    EMP_DOCS_DRAFT = [];
  }
  if ($('emp-photo-file')) $('emp-photo-file').value = '';
  updEmpPhotoPreview();
  renderEmpDocsDraft();
  openM('emp-modal');
}

async function saveEmpModal() {
  const id = $('emp-id').value ? Number($('emp-id').value) : null;
  const name = ($('emp-name').value || '').trim();
  if (!name) return alert('কর্মচারীর নাম লিখুন!');
  const r = await window.api.saveEmployee({
    id,
    name,
    designation: ($('emp-desig').value || 'Staff').trim(),
    phone: ($('emp-phone').value || '').trim(),
    address: ($('emp-addr').value || '').trim(),
    joiningDate: $('emp-join').value || today(),
    monthlySalary: Number($('emp-sal').value) || 0,
    workingDays: Math.max(1, Number($('emp-wd').value) || 30),
    status: $('emp-status').value || 'Active',
    photo: EMP_PHOTO_DRAFT,
    documents: EMP_DOCS_DRAFT,
    note: ($('emp-note').value || '').trim()
  });
  if (!r || !r.ok) return alert(r?.msg || 'সেভ করা যায়নি!');
  DB = r.db;
  closeM('emp-modal');
  renderAll();
}

async function delEmployee(id) {
  if (!(await appConfirm('কর্মচারীর তথ্য মুছে ফেলবেন?'))) return;
  const r = await window.api.delEmployee(id);
  if (r && r.ok) { DB = r.db; renderAll(); }
}

function viewEmpDocs(empId) {
  const emp = (DB.employees || []).find(x => x.id === empId);
  if (!emp) return;
  $('emp-dv-title').innerText = `📎 Documents — ${emp.name}`;
  const docs = emp.documents || [];
  $('emp-dv-body').innerHTML = docs.map(doc => `
    <div style="border:1px solid #cbd5e1;border-radius:8px;padding:10px;margin-bottom:8px;background:#f8fafc">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
        <div><b>${esc(doc.title || doc.fileName)}</b><br><small style="color:#64748b">${esc(doc.fileName)} · ${esc(doc.uploadedAt || '')}</small></div>
        <button type="button" class="btn-sm" onclick="downloadEmpDoc(${emp.id},${doc.id})">⬇️ Download</button>
      </div>
      ${(doc.mimeType || '').startsWith('image/') ? `<img src="${doc.dataUrl}" style="max-height:200px;margin-top:8px;border-radius:6px;border:1px solid #cbd5e1;display:block">` : ''}
    </div>`).join('') || '<p style="text-align:center;color:#64748b;padding:16px">কোনো ডকুমেন্ট জমা নেই। Edit চাপিয়ে NID / CV / Certificate আপলোড করুন।</p>';
  openM('emp-docs-modal');
}

function downloadEmpDoc(empId, docId) {
  const emp = (DB.employees || []).find(x => x.id === empId);
  const doc = emp && (emp.documents || []).find(d => d.id === docId);
  if (!doc) return;
  const a = document.createElement('a');
  a.href = doc.dataUrl;
  a.download = doc.fileName || doc.title || 'document';
  a.click();
}

function rEmployees() {
  const emps = DB.employees || [];
  const active = emps.filter(e => e.status !== 'Inactive');
  if ($('emp-cnt')) $('emp-cnt').innerText = active.length;
  if ($('emp-base')) $('emp-base').innerText = '৳ ' + active.reduce((s, e) => s + (Number(e.monthlySalary) || 0), 0).toFixed(0);
  updSalEmpSelect();
  if (isAdm()) populateUserEmployeeSelect();
  const tb = $('emp-tb');
  if (!tb) return;
  const q = ($('emp-q')?.value || '').trim().toLowerCase();
  const list = emps.filter(e => !q || (e.name || '').toLowerCase().includes(q) || (e.phone || '').includes(q) || (e.address || '').toLowerCase().includes(q) || (e.code || '').toLowerCase().includes(q));
  tb.innerHTML = list.map(e => `
    <tr>
      <td>${e.photo ? `<img src="${e.photo}" style="width:38px;height:38px;border-radius:50%;object-fit:cover;border:1px solid #cbd5e1">` : `<div style="width:38px;height:38px;border-radius:50%;background:#f0fdfa;color:#0f766e;display:flex;align-items:center;justify-content:center;font-weight:700;border:1px solid #99f6e4">${esc((e.name || 'E').slice(0, 1).toUpperCase())}</div>`}</td>
      <td><b>${esc(e.code)}</b><br><b>${esc(e.name)}</b> <small class="badge ${e.status === 'Inactive' ? 'b-r' : 'b-ok'}">${esc(e.designation || 'Staff')}</small></td>
      <td>${esc(e.phone || '-')}<br><small style="color:#64748b">${esc(e.address || '-')}</small></td>
      <td>${esc(e.joiningDate || '-')}</td>
      <td><b>৳${(Number(e.monthlySalary) || 0).toLocaleString()}</b><br><small style="color:#64748b">${e.workingDays || 30}d/mo</small></td>
      <td><button type="button" class="btn-sm btn-k" onclick="viewEmpDocs(${e.id})">📎 ${(e.documents || []).length} Docs</button></td>
      <td>${byCellHtml(e)}</td>
      <td style="white-space:nowrap">
        <button type="button" class="btn-sm" onclick="makeSalaryFor(${e.id})">💰 Salary</button>
        <button type="button" class="btn-sm btn-k" onclick="openEmpLedger(${e.id})">📒 Ledger</button>
        <button type="button" class="btn-sm btn-w" onclick="openEmpModal(${e.id})">Edit</button>
        <button type="button" class="btn-sm btn-d" onclick="delEmployee(${e.id})">Del</button>
      </td>
    </tr>`).join('') || '<tr><td colspan="8" style="text-align:center;color:#64748b">কোনো কর্মচারী নেই — + Add Employee চাপুন</td></tr>';
}

function updSalEmpSelect() {
  const sel = $('sal-emp');
  if (!sel) return;
  const prev = sel.value;
  const emps = DB.employees || [];
  sel.innerHTML = emps.map(e => `<option value="${e.id}">${esc(e.name)} (${esc(e.code)}) — ৳${e.monthlySalary}</option>`).join('') || '<option value="">No Employee</option>';
  if (prev && emps.some(e => String(e.id) === String(prev))) sel.value = prev;
  calcSalaryLive(false);
}

function makeSalaryFor(empId) {
  tab('employees', $('nav-employees'));
  setSubTab('employees', 'emp-sal');
  if ($('sal-emp')) $('sal-emp').value = String(empId);
  onSalEmpChange();
}

function onSalEmpChange() {
  const emp = (DB.employees || []).find(e => e.id === Number($('sal-emp')?.value));
  if (emp) {
    if ($('sal-wd')) $('sal-wd').value = emp.workingDays || 30;
    if ($('sal-att')) $('sal-att').value = emp.workingDays || 30;
    if ($('sal-bonus')) $('sal-bonus').value = '0';
    if ($('sal-ded')) $('sal-ded').value = '0';
  }
  calcSalaryLive(true);
}

function calcSalaryLive(updatePay) {
  const emp = (DB.employees || []).find(e => e.id === Number($('sal-emp')?.value));
  const base = Number(emp?.monthlySalary) || 0;
  const wd = Math.max(1, Number($('sal-wd')?.value) || 30);
  const att = Math.max(0, Number($('sal-att')?.value) || 0);
  const bonus = Math.max(0, Number($('sal-bonus')?.value) || 0);
  const ded = Math.max(0, Number($('sal-ded')?.value) || 0);
  const perDay = base / wd;
  const earned = Math.round(perDay * att);
  const net = Math.max(0, earned + bonus - ded);
  if ($('sal-rate-badge')) $('sal-rate-badge').innerText = `Per Day: ৳ ${perDay.toFixed(2)}`;
  if ($('sal-earned')) $('sal-earned').value = `৳ ${earned.toLocaleString()}`;
  if ($('sal-net')) $('sal-net').value = `৳ ${net.toLocaleString()}`;
  if (updatePay && $('sal-pay')) $('sal-pay').value = String(net);
}

async function saveSalaryEntry() {
  const empId = Number($('sal-emp')?.value);
  if (!empId) return alert('আগে + Add Employee দিয়ে কর্মচারী যোগ করুন!');
  const payRaw = ($('sal-pay')?.value || '').trim();
  const netNum = Number(($('sal-net')?.value || '0').replace(/[^\d.]/g, '')) || 0;
  const r = await window.api.saveSalary({
    employeeId: empId,
    month: $('sal-month')?.value || curMonthStr(),
    date: $('sal-date')?.value || today(),
    workingDays: Math.max(1, Number($('sal-wd')?.value) || 30),
    attendanceDays: Math.max(0, Number($('sal-att')?.value) || 0),
    bonus: Math.max(0, Number($('sal-bonus')?.value) || 0),
    deduction: Math.max(0, Number($('sal-ded')?.value) || 0),
    payAmount: payRaw === '' ? netNum : Math.max(0, Number(payRaw) || 0),
    method: $('sal-acc')?.value || 'Cash',
    note: ($('sal-note')?.value || '').trim()
  });
  if (!r || !r.ok) return alert(r?.msg || 'সেভ করা যায়নি!');
  DB = r.db;
  if ($('sal-note')) $('sal-note').value = '';
  renderAll();
  alert('✅ স্যালারি সেভ হয়েছে ও প্রদেয় টাকা অটোমেটিক Expense-এ যোগ হয়েছে!');
}

function openPaySalDue(salId) {
  const s = (DB.salaryRecords || []).find(x => x.id === salId);
  if (!s) return;
  $('spay-id').value = s.id;
  $('spay-emp-id').value = s.employeeId;
  $('spay-info').innerText = `${s.employeeName} (${s.month}) — বকেয়া: ৳${s.dueAmount}`;
  $('spay-amt').value = s.dueAmount;
  $('spay-acc').value = s.method || 'Cash';
  $('spay-date').value = today();
  openM('sal-pay-modal');
}

async function confirmPaySalaryDue() {
  const id = Number($('spay-id').value);
  const employeeId = Number($('spay-emp-id').value);
  const amt = Math.max(0, Number($('spay-amt').value) || 0);
  if (amt <= 0) return alert('সঠিক টাকা লিখুন!');
  const r = await window.api.saveSalary({
    id,
    employeeId,
    payAmount: amt,
    method: $('spay-acc').value || 'Cash',
    date: $('spay-date').value || today(),
    note: 'Due Paid'
  });
  if (!r || !r.ok) return alert(r?.msg || 'পেমেন্ট ব্যর্থ!');
  DB = r.db;
  closeM('sal-pay-modal');
  renderAll();
}

async function delSalaryEntry(id) {
  if (!(await appConfirm('স্যালারি এন্ট্রি ও এর অটো Expense মুছে ফেলবেন?'))) return;
  const r = await window.api.delSalary(id);
  if (!r || !r.ok) return alert(r?.msg || 'মুছা যায়নি!');
  DB = r.db;
  renderAll();
}

function rSalarySheet() {
  const mf = $('sal-f-month')?.value || '';
  const q = ($('sal-q')?.value || '').trim().toLowerCase();
  const list = (DB.salaryRecords || []).filter(s =>
    (!mf || s.month === mf) &&
    (!q || (s.employeeName || '').toLowerCase().includes(q) || (s.voucherNo || '').toLowerCase().includes(q))
  );
  if ($('emp-paid')) $('emp-paid').innerText = '৳ ' + list.reduce((a, s) => a + (Number(s.paidAmount) || 0), 0).toFixed(0);
  if ($('emp-due')) $('emp-due').innerText = '৳ ' + list.reduce((a, s) => a + (Number(s.dueAmount) || 0), 0).toFixed(0);
  const tb = $('sal-tb');
  if (!tb) return;
  tb.innerHTML = list.slice(0, 200).map(s => `
    <tr>
      <td>${vNoHtml(s.voucherNo)}<br><small style="color:#64748b">${esc(s.month)}</small></td>
      <td><b>${esc(s.employeeName)}</b><br><small style="color:#64748b">${esc(s.designation || 'Staff')} · ${esc(s.method)}</small></td>
      <td>৳${(Number(s.monthlySalary) || 0).toLocaleString()}</td>
      <td><span class="badge b-ok">${s.attendanceDays}/${s.workingDays}d</span></td>
      <td><b>৳${(Number(s.netSalary) || 0).toLocaleString()}</b></td>
      <td style="color:var(--ok)"><b>৳${(Number(s.paidAmount) || 0).toLocaleString()}</b>${s.paidAmount > 0 ? '<br><small>Auto-Expensed</small>' : ''}</td>
      <td style="color:${s.dueAmount > 0 ? 'var(--d)' : '#64748b'}"><b>৳${(Number(s.dueAmount) || 0).toLocaleString()}</b></td>
      <td>${byCellHtml(s)}</td>
      <td style="white-space:nowrap">
        ${s.dueAmount > 0 ? `<button type="button" class="btn-sm" style="background:#059669" onclick="openPaySalDue(${s.id})">Pay Due</button>` : ''}
        <button type="button" class="btn-sm btn-k" onclick="printPayslip(${s.id})">🖨️</button>
        ${!s.locked ? `<button type="button" class="btn-sm btn-d" onclick="delSalaryEntry(${s.id})">Del</button>` : '🔒'}
      </td>
    </tr>`).join('') || '<tr><td colspan="9" style="text-align:center;color:#64748b">এই মাসে কোনো স্যালারি শিট নেই</td></tr>';
}

function printSalarySheet() {
  const mf = $('sal-f-month')?.value || 'All Months';
  const list = (DB.salaryRecords || []).filter(s => (!$('sal-f-month')?.value || s.month === $('sal-f-month').value));
  const totPaid = list.reduce((a, s) => a + (Number(s.paidAmount) || 0), 0);
  const totDue = list.reduce((a, s) => a + (Number(s.dueAmount) || 0), 0);
  openPrint(`Salary Sheet (${mf})`, `
    <table>
      <thead><tr><th>Voucher</th><th>Employee</th><th>By User</th><th class="r">Base</th><th class="c">Hazira</th><th class="r">Net Salary</th><th class="r">Paid (Exp)</th><th class="r">Due</th></tr></thead>
      <tbody>${list.map(s => `<tr><td>${esc(s.voucherNo)}</td><td>${esc(s.employeeName)} (${esc(s.designation || 'Staff')})</td><td>${esc(byTextLabel(s))}</td><td class="r">৳${s.monthlySalary}</td><td class="c">${s.attendanceDays}/${s.workingDays}d</td><td class="r">৳${s.netSalary}</td><td class="r">৳${s.paidAmount}</td><td class="r">৳${s.dueAmount}</td></tr>`).join('')}</tbody>
      <tfoot><tr><th colspan="6" class="r">Total</th><th class="r">৳${totPaid.toFixed(2)}</th><th class="r">৳${totDue.toFixed(2)}</th></tr></tfoot>
    </table>`);
}

function printPayslip(id) {
  const s = (DB.salaryRecords || []).find(x => x.id === id);
  if (!s) return;
  openPrint(`Payslip_${s.voucherNo}_${s.employeeName}`, `
    <table>
      <tr><td>Voucher / Month</td><td><b>${esc(s.voucherNo)} (${esc(s.month)})</b></td></tr>
      <tr><td>Employee</td><td><b>${esc(s.employeeName)}</b> (${esc(s.employeeCode || '')}) — ${esc(s.designation || 'Staff')}</td></tr>
      <tr><td>Prepared By</td><td><b>${esc(byTextLabel(s))}</b></td></tr>
      <tr><td>Monthly Base Salary</td><td>৳${s.monthlySalary}</td></tr>
      <tr><td>Hazira (Attendance)</td><td>${s.attendanceDays} / ${s.workingDays} Days</td></tr>
      <tr><td>Auto Earned Salary</td><td>৳${s.earnedSalary}</td></tr>
      <tr><td>Bonus (+) / Deduction (-)</td><td>+৳${s.bonus || 0} / -৳${s.deduction || 0}</td></tr>
      <tr><th>Net Payable Salary</th><th>৳${s.netSalary}</th></tr>
      <tr><td style="color:#059669">Paid (Auto Expense)</td><td style="color:#059669"><b>৳${s.paidAmount}</b> (${esc(s.method)})</td></tr>
      <tr><th>Remaining Due</th><th>৳${s.dueAmount}</th></tr>
    </table>
    <div style="margin-top:8px;background:#f8fafc;border:1px solid #cbd5e1;padding:6px 8px;border-radius:6px;font-size:11.5px"><b>In Words:</b> ${esc(amountInWords(s.paidAmount || s.netSalary))}</div>`);
}

// =========================================================================
// GRANULAR ANALYTICS REPORTS (ITEM, BRAND, CLIENT, SUPPLIER, DATE)
// =========================================================================
let _repDebounceTimers = {};
function debouncedReport(sub) {
  clearTimeout(_repDebounceTimers[sub]);
  _repDebounceTimers[sub] = setTimeout(() => renderReportSubtab(sub), 160);
}

function setReportPreset(prefix, range) {
  const td = today();
  let f = '', t = '';
  if (range === 'today') { f = td; t = td; }
  else if (range === 'month') { f = td.slice(0, 7) + '-01'; t = td; }
  if ($(prefix + '-from')) $(prefix + '-from').value = f;
  if ($(prefix + '-to')) $(prefix + '-to').value = t;
  const map = { rs: rRepSales, rp: rRepPurchase, ri: rRepItem, rb: rRepBrand, rcw: rRepClient, rsw: rRepSupplier, rdw: rRepDate };
  if (map[prefix]) map[prefix]();
}

let SALES_REP_VIEW = 'date';
function setSalesRepView(view) {
  SALES_REP_VIEW = ['date', 'item', 'brand', 'client'].includes(view) ? view : 'date';
  ['date', 'item', 'brand', 'client'].forEach(v => {
    if ($('rs-view-' + v)) $('rs-view-' + v).classList.toggle('active', v === SALES_REP_VIEW);
  });
  rRepSales();
}

function getRepSalesData() {
  const f = $('rs-from')?.value || '', t = $('rs-to')?.value || '';
  const acc = $('rs-acc')?.value || 'all';
  const q = ($('rs-q')?.value || '').trim().toLowerCase();
  const view = SALES_REP_VIEW;
  const filteredSales = (DB.sales || []).filter(s => {
    if (!inRng(s.date, f, t)) return false;
    if (acc !== 'all' && (s.method || 'Cash') !== acc) return false;
    return true;
  });

  let rows = [], totCnt = 0, totQty = 0, totAmt = 0, totPaid = 0, totDue = 0, totProfit = 0;

  if (view === 'date') {
    const map = new Map();
    filteredSales.forEach(s => {
      const day = String(s.date || '').split('T')[0];
      if (!day) return;
      if (q) {
        const hay = `${day} ${s.id || ''} ${s.customerName || ''} ${(s.items || []).map(i => i.name).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return;
      }
      if (!map.has(day)) map.set(day, { date: day, invoices: 0, qty: 0, amt: 0, paid: 0, due: 0, profit: 0 });
      const r = map.get(day);
      r.invoices += 1;
      const qSum = (s.items || []).reduce((a, i) => a + (Number(i.qty) || 0), 0);
      const total = Number(s.total) || 0, paid = Number(s.paid ?? s.total) || 0, due = Number(s.due) || 0, prof = Number(s.profit) || 0;
      r.qty += qSum; r.amt += total; r.paid += paid; r.due += due; r.profit += prof;
      totCnt += 1; totQty += qSum; totAmt += total; totPaid += paid; totDue += due; totProfit += prof;
    });
    rows = Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  } else if (view === 'item') {
    const map = new Map();
    filteredSales.forEach(s => {
      (s.items || []).forEach(i => {
        const m = medOf(i.id);
        const key = i.id ? 'id:' + i.id : 'nm:' + String(i.name || '').toLowerCase();
        if (!map.has(key)) map.set(key, { code: m.code || '', name: i.name || m.name || 'Item', brand: i.brand ?? m.brand ?? '-', generic: i.generic ?? m.generic ?? '-', invs: new Set(), qty: 0, amt: 0 });
        const r = map.get(key);
        r.invs.add(s.id);
        r.qty += Number(i.qty) || 0;
        r.amt += calcLineTotal(i);
      });
    });
    rows = Array.from(map.values()).map(r => ({
      code: r.code, name: r.name, brand: r.brand, generic: r.generic,
      invoices: r.invs.size, qty: r.qty, avgRate: r.qty > 0 ? r.amt / r.qty : 0, amt: r.amt
    })).filter(r => !q || `${r.code} ${r.name} ${r.brand} ${r.generic}`.toLowerCase().includes(q));
    rows.sort((a, b) => b.amt - a.amt);
    totCnt = rows.length;
    rows.forEach(r => { totQty += r.qty; totAmt += r.amt; });
  } else if (view === 'brand') {
    const map = new Map();
    filteredSales.forEach(s => {
      (s.items || []).forEach(i => {
        const m = medOf(i.id);
        const br = String(i.brand ?? m.brand ?? '').trim() || 'Unspecified';
        const key = br.toLowerCase();
        if (!map.has(key)) map.set(key, { brand: br, items: new Set(), invs: new Set(), qty: 0, amt: 0, cost: 0 });
        const r = map.get(key);
        r.items.add(i.id || i.name);
        r.invs.add(s.id);
        const qty = Number(i.qty) || 0, lineAmt = calcLineTotal(i);
        r.qty += qty; r.amt += lineAmt;
        r.cost += qty * (Number(i.buyPrice ?? m.buyPrice) || 0);
      });
    });
    rows = Array.from(map.values()).map(r => ({
      brand: r.brand, itemCount: r.items.size, invoices: r.invs.size,
      qty: r.qty, amt: r.amt, profit: r.amt - r.cost
    })).filter(r => !q || r.brand.toLowerCase().includes(q));
    rows.sort((a, b) => b.amt - a.amt);
    totCnt = rows.length;
    rows.forEach(r => { totQty += r.qty; totAmt += r.amt; totProfit += r.profit; });
  } else {
    const map = new Map();
    const custById = new Map();
    (DB.customers || []).forEach(c => custById.set(c.id, c));
    filteredSales.forEach(s => {
      const c = s.customerId ? custById.get(s.customerId) : null;
      const key = s.customerId ? 'id:' + s.customerId : 'nm:' + String(s.customerName || 'Walk-in Client').toLowerCase();
      if (!map.has(key)) map.set(key, {
        id: c ? c.id : (s.customerId || null),
        code: (c && c.code) || s.customerCode || '',
        name: (c && c.name) || s.customerName || 'Walk-in Client',
        phone: (c && c.phone) || s.customerPhone || '',
        invoices: 0, qty: 0, amt: 0, paid: 0, due: 0,
        currDue: c ? (Number(c.due) || 0) : 0
      });
      const r = map.get(key);
      r.invoices += 1;
      const qSum = (s.items || []).reduce((a, i) => a + (Number(i.qty) || 0), 0);
      r.qty += qSum; r.amt += Number(s.total) || 0; r.paid += Number(s.paid ?? s.total) || 0; r.due += Number(s.due) || 0;
    });
    rows = Array.from(map.values()).filter(r => !q || `${r.code} ${r.name} ${r.phone}`.toLowerCase().includes(q));
    rows.sort((a, b) => b.amt - a.amt);
    totCnt = rows.length;
    rows.forEach(r => { totQty += r.qty; totAmt += r.amt; totPaid += r.paid; totDue += r.due; });
  }
  return { view, rows, totCnt, totQty, totAmt, totPaid, totDue, totProfit, acc, period: fmtPeriodLabel(f, t) };
}

function rRepSales() {
  const th = $('rs-th'), tb = $('rs-tb'), tf = $('rs-tf');
  if (!th || !tb) return;
  const d = getRepSalesData();
  const bn = CUR_LANG === 'bn';
  const showProf = hasPerm('profit_view');

  if ($('rs-kl-1')) $('rs-kl-1').innerText = d.view === 'date' ? (bn ? 'মোট ইনভয়েস' : 'Total Invoices') : d.view === 'item' ? (bn ? 'বিক্রিত আইটেম' : 'Sold Items') : d.view === 'brand' ? (bn ? 'মোট ব্র্যান্ড' : 'Active Brands') : (bn ? 'মোট ক্লায়েন্ট' : 'Total Clients');
  if ($('rs-kl-2')) $('rs-kl-2').innerText = bn ? 'বিক্রয় পরিমাণ (Qty)' : 'Sold Qty';
  if ($('rs-kl-3')) $('rs-kl-3').innerText = bn ? 'মোট বিক্রয় (৳)' : 'Total Sales (৳)';
  if ($('rs-kl-4')) $('rs-kl-4').innerText = d.view === 'item' ? (bn ? 'গড় দর (৳)' : 'Avg Item Rate') : d.view === 'brand' ? (bn ? 'আনুমানিক লাভ (৳)' : 'Est. Profit (৳)') : (bn ? 'জমা / বাকি (৳)' : 'Paid / Due');

  if ($('rs-tot-cnt')) $('rs-tot-cnt').innerText = d.view === 'date' ? `${d.rows.length}d / ${d.totCnt}` : String(d.totCnt);
  if ($('rs-tot-qty')) $('rs-tot-qty').innerText = `${d.totQty} Pcs`;
  if ($('rs-tot-amt')) $('rs-tot-amt').innerText = '৳ ' + d.totAmt.toFixed(2);
  if ($('rs-tot-pd')) {
    if (d.view === 'item') $('rs-tot-pd').innerText = '৳ ' + (d.totQty > 0 ? (d.totAmt / d.totQty).toFixed(2) : '0.00');
    else if (d.view === 'brand') $('rs-tot-pd').innerText = '৳ ' + d.totProfit.toFixed(2);
    else $('rs-tot-pd').innerText = `৳ ${d.totPaid.toFixed(0)} / ৳ ${d.totDue.toFixed(0)}`;
  }

  const vis = d.rows.slice(0, 250);
  if (d.view === 'date') {
    th.innerHTML = `<tr><th>Date</th><th class="r">Invoices</th><th class="r">Sold Qty</th><th class="r">Sales Amt (৳)</th><th class="r">Paid (৳)</th><th class="r">Due (৳)</th>${showProf ? '<th class="r">Profit (৳)</th>' : ''}</tr>`;
    tb.innerHTML = vis.map(r => `<tr><td><b>${fmtLdDate(r.date)}</b></td><td class="r">${r.invoices}</td><td class="r">${r.qty}</td><td class="r" style="color:var(--p);font-weight:700">৳ ${r.amt.toFixed(2)}</td><td class="r" style="color:var(--ok)">৳ ${r.paid.toFixed(2)}</td><td class="r" style="color:var(--d)">৳ ${r.due.toFixed(2)}</td>${showProf ? `<td class="r" style="color:var(--ok);font-weight:700">৳ ${r.profit.toFixed(2)}</td>` : ''}</tr>`).join('') || `<tr><td colspan="${showProf ? 7 : 6}" style="text-align:center;color:#64748b">নির্বাচিত সময়ে কোনো বিক্রয় নেই</td></tr>`;
    if (tf) tf.innerHTML = `<tr style="background:#f1f5f9;font-weight:700"><td>Total (${d.rows.length} days)</td><td class="r">${d.totCnt}</td><td class="r">${d.totQty}</td><td class="r" style="color:var(--p)">৳ ${d.totAmt.toFixed(2)}</td><td class="r" style="color:var(--ok)">৳ ${d.totPaid.toFixed(2)}</td><td class="r" style="color:var(--d)">৳ ${d.totDue.toFixed(2)}</td>${showProf ? `<td class="r" style="color:var(--ok)">৳ ${d.totProfit.toFixed(2)}</td>` : ''}</tr>`;
  } else if (d.view === 'item') {
    th.innerHTML = '<tr><th>Code / Item</th><th>Brand</th><th>Generic</th><th class="r">Invoices</th><th class="r">Sold Qty</th><th class="r">Avg Rate</th><th class="r">Sales Amt (৳)</th></tr>';
    tb.innerHTML = vis.map(r => `<tr><td>${r.code ? `<small style="color:#64748b">${esc(r.code)}</small> ` : ''}<b>${esc(r.name)}</b></td><td>${esc(r.brand || '-')}</td><td><small style="color:#475569">${esc(r.generic || '-')}</small></td><td class="r">${r.invoices}</td><td class="r" style="font-weight:700">${r.qty}</td><td class="r">৳ ${r.avgRate.toFixed(2)}</td><td class="r" style="color:var(--p);font-weight:700">৳ ${r.amt.toFixed(2)}</td></tr>`).join('') || '<tr><td colspan="7" style="text-align:center;color:#64748b">নির্বাচিত সময়ে কোনো আইটেম বিক্রয় নেই</td></tr>';
    if (tf) tf.innerHTML = `<tr style="background:#f1f5f9;font-weight:700"><td colspan="4" class="r">Total (${d.rows.length} items):</td><td class="r">${d.totQty}</td><td class="r">-</td><td class="r" style="color:var(--p)">৳ ${d.totAmt.toFixed(2)}</td></tr>`;
  } else if (d.view === 'brand') {
    th.innerHTML = `<tr><th>Brand / Company</th><th class="r">Items</th><th class="r">Invoices</th><th class="r">Sold Qty</th><th class="r">Sales Amt (৳)</th>${showProf ? '<th class="r">Est. Profit (৳)</th>' : ''}</tr>`;
    tb.innerHTML = vis.map(r => `<tr><td><b>${esc(r.brand)}</b></td><td class="r">${r.itemCount}</td><td class="r">${r.invoices}</td><td class="r" style="font-weight:700">${r.qty}</td><td class="r" style="color:var(--p);font-weight:700">৳ ${r.amt.toFixed(2)}</td>${showProf ? `<td class="r" style="color:var(--ok);font-weight:700">৳ ${r.profit.toFixed(2)}</td>` : ''}</tr>`).join('') || `<tr><td colspan="${showProf ? 6 : 5}" style="text-align:center;color:#64748b">নির্বাচিত সময়ে কোনো ব্র্যান্ড বিক্রয় নেই</td></tr>`;
    if (tf) tf.innerHTML = `<tr style="background:#f1f5f9;font-weight:700"><td colspan="3" class="r">Total (${d.rows.length} brands):</td><td class="r">${d.totQty}</td><td class="r" style="color:var(--p)">৳ ${d.totAmt.toFixed(2)}</td>${showProf ? `<td class="r" style="color:var(--ok)">৳ ${d.totProfit.toFixed(2)}</td>` : ''}</tr>`;
  } else {
    th.innerHTML = '<tr><th>Client</th><th>Mobile</th><th class="r">Invoices</th><th class="r">Qty</th><th class="r">Sales Amt (৳)</th><th class="r">Paid (৳)</th><th class="r">Inv Due</th><th class="r">Curr Due</th><th>Action</th></tr>';
    tb.innerHTML = vis.map(r => `<tr><td>${r.code ? `<small style="color:#64748b">${esc(r.code)}</small> ` : ''}<b>${esc(r.name)}</b></td><td>${esc(r.phone || '-')}</td><td class="r">${r.invoices}</td><td class="r">${r.qty}</td><td class="r" style="color:var(--p);font-weight:700">৳ ${r.amt.toFixed(2)}</td><td class="r" style="color:var(--ok)">৳ ${r.paid.toFixed(2)}</td><td class="r" style="color:var(--w)">৳ ${r.due.toFixed(2)}</td><td class="r" style="color:var(--d);font-weight:700">৳ ${r.currDue.toFixed(2)}</td><td>${r.id ? `<button type="button" class="btn-sm" onclick="openPartyLedger('cl',${r.id})">📒 Ledger</button>` : '-'}</td></tr>`).join('') || '<tr><td colspan="9" style="text-align:center;color:#64748b">নির্বাচিত সময়ে কোনো ক্লায়েন্ট বিক্রয় নেই</td></tr>';
    if (tf) tf.innerHTML = `<tr style="background:#f1f5f9;font-weight:700"><td colspan="3" class="r">Total (${d.rows.length} clients):</td><td class="r">${d.totQty}</td><td class="r" style="color:var(--p)">৳ ${d.totAmt.toFixed(2)}</td><td class="r" style="color:var(--ok)">৳ ${d.totPaid.toFixed(2)}</td><td class="r" style="color:var(--d)">৳ ${d.totDue.toFixed(2)}</td><td colspan="2"></td></tr>`;
  }
}

function buildRepSalesHtml(d) {
  const th = $('rs-th')?.innerHTML || '';
  const tb = d.rows.slice(0, 350).map(r => {
    if (d.view === 'date') return `<tr><td>${fmtLdDate(r.date)}</td><td class="r">${r.invoices}</td><td class="r">${r.qty}</td><td class="r">${r.amt.toFixed(2)}</td><td class="r">${r.paid.toFixed(2)}</td><td class="r">${r.due.toFixed(2)}</td>${hasPerm('profit_view') ? `<td class="r">${r.profit.toFixed(2)}</td>` : ''}</tr>`;
    if (d.view === 'item') return `<tr><td>${esc((r.code ? r.code + ' ' : '') + r.name)}</td><td>${esc(r.brand || '-')}</td><td>${esc(r.generic || '-')}</td><td class="r">${r.invoices}</td><td class="r">${r.qty}</td><td class="r">${r.avgRate.toFixed(2)}</td><td class="r">${r.amt.toFixed(2)}</td></tr>`;
    if (d.view === 'brand') return `<tr><td>${esc(r.brand)}</td><td class="r">${r.itemCount}</td><td class="r">${r.invoices}</td><td class="r">${r.qty}</td><td class="r">${r.amt.toFixed(2)}</td>${hasPerm('profit_view') ? `<td class="r">${r.profit.toFixed(2)}</td>` : ''}</tr>`;
    return `<tr><td>${esc((r.code ? r.code + ' ' : '') + r.name)}</td><td>${esc(r.phone || '-')}</td><td class="r">${r.invoices}</td><td class="r">${r.qty}</td><td class="r">${r.amt.toFixed(2)}</td><td class="r">${r.paid.toFixed(2)}</td><td class="r">${r.due.toFixed(2)}</td><td class="r">${r.currDue.toFixed(2)}</td><td>-</td></tr>`;
  }).join('') || '<tr><td colspan="8">None</td></tr>';
  const tf = $('rs-tf')?.innerHTML || '';
  return `<p><b>Sales View:</b> ${esc(d.view.toUpperCase())} | <b>Period:</b> ${esc(d.period)} | <b>Account:</b> ${esc(d.acc)} | <b>Qty:</b> ${d.totQty} Pcs | <b>Total Sales:</b> ৳${d.totAmt.toFixed(2)}</p>
    <table><thead>${th}</thead><tbody>${tb}</tbody><tfoot>${tf}</tfoot></table>`;
}
function printRepSales() {
  const d = getRepSalesData();
  const labels = { date: 'Date-wise Sales Report', item: 'Item-wise Sales Report', brand: 'Brand-wise Sales Report', client: 'Client-wise Sales Report' };
  openPrint(`${labels[d.view] || 'Sales Report'} (${d.period})`, buildRepSalesHtml(d));
}
function shareRepSales() {
  const d = getRepSalesData();
  const lines = [
    `*${getShopDisplay().name}* — ${d.view.toUpperCase()}-WISE SALES REPORT`,
    `Period: ${d.period} | Acc: ${d.acc}`,
    `Total Qty: ${d.totQty} Pcs | Total Sales: ৳${d.totAmt.toFixed(2)}`,
    '----------------------------------',
    ...d.rows.slice(0, 35).map(r => d.view === 'date'
      ? `• ${fmtLdDate(r.date)}: ${r.invoices} inv | Qty:${r.qty} | ৳${r.amt.toFixed(0)} (Due ৳${r.due.toFixed(0)})`
      : d.view === 'item'
        ? `• ${r.name} (${r.brand}): ${r.qty} Pcs = ৳${r.amt.toFixed(0)}`
        : d.view === 'brand'
          ? `• ${r.brand}: ${r.qty} Pcs = ৳${r.amt.toFixed(0)}`
          : `• ${r.name}: ${r.invoices} inv | Bill ৳${r.amt.toFixed(0)} | Due ৳${r.currDue.toFixed(0)}`)
  ].join('\n');
  openShareModal({ title: `Sales_Report_${d.view}`, text: lines, html: buildRepSalesHtml(d), printFn: printRepSales });
}

let PUR_REP_VIEW = 'date';
function setPurchaseRepView(view) {
  PUR_REP_VIEW = ['date', 'item', 'brand', 'supplier'].includes(view) ? view : 'date';
  ['date', 'item', 'brand', 'supplier'].forEach(v => {
    if ($('rp-view-' + v)) $('rp-view-' + v).classList.toggle('active', v === PUR_REP_VIEW);
  });
  rRepPurchase();
}

function getRepPurchaseData() {
  const f = $('rp-from')?.value || '', t = $('rp-to')?.value || '';
  const acc = $('rp-acc')?.value || 'all';
  const q = ($('rp-q')?.value || '').trim().toLowerCase();
  const view = PUR_REP_VIEW;
  const filteredPur = (DB.purchases || []).filter(p => {
    if (!inRng(p.date, f, t)) return false;
    if (acc !== 'all' && (p.account || 'Cash') !== acc) return false;
    return true;
  });

  let rows = [], totCnt = 0, totQty = 0, totAmt = 0, totPaid = 0, totDue = 0;

  if (view === 'date') {
    const map = new Map();
    filteredPur.forEach(p => {
      const day = String(p.date || '').split('T')[0];
      if (!day) return;
      if (q) {
        const hay = `${day} ${p.voucherNo || ''} ${p.poNo || ''} ${p.supplierName || ''} ${(p.items || []).map(i => i.name).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return;
      }
      if (!map.has(day)) map.set(day, { date: day, vouchers: 0, qty: 0, amt: 0, paid: 0, due: 0 });
      const r = map.get(day);
      r.vouchers += 1;
      const qSum = (p.items || []).reduce((a, i) => a + (Number(i.qty) || 0), 0) || (Number(p.qty) || 0);
      const total = Number(p.total ?? p.totalCost) || 0, paid = Number(p.paid) || 0, due = Number(p.due) || 0;
      r.qty += qSum; r.amt += total; r.paid += paid; r.due += due;
      totCnt += 1; totQty += qSum; totAmt += total; totPaid += paid; totDue += due;
    });
    rows = Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  } else if (view === 'item') {
    const map = new Map();
    filteredPur.forEach(p => {
      (p.items || []).forEach(i => {
        const m = medOf(i.id);
        const key = i.id ? 'id:' + i.id : 'nm:' + String(i.name || '').toLowerCase();
        if (!map.has(key)) map.set(key, { code: m.code || '', name: i.name || m.name || 'Item', brand: i.brand ?? m.brand ?? '-', generic: i.generic ?? m.generic ?? '-', vouchs: new Set(), qty: 0, amt: 0 });
        const r = map.get(key);
        r.vouchs.add(p.voucherNo || p.id);
        r.qty += Number(i.qty) || 0;
        r.amt += calcLineTotal(i);
      });
    });
    rows = Array.from(map.values()).map(r => ({
      code: r.code, name: r.name, brand: r.brand, generic: r.generic,
      vouchers: r.vouchs.size, qty: r.qty, avgRate: r.qty > 0 ? r.amt / r.qty : 0, amt: r.amt
    })).filter(r => !q || `${r.code} ${r.name} ${r.brand} ${r.generic}`.toLowerCase().includes(q));
    rows.sort((a, b) => b.amt - a.amt);
    totCnt = rows.length;
    rows.forEach(r => { totQty += r.qty; totAmt += r.amt; });
  } else if (view === 'brand') {
    const map = new Map();
    filteredPur.forEach(p => {
      (p.items || []).forEach(i => {
        const m = medOf(i.id);
        const br = String(i.brand ?? m.brand ?? '').trim() || 'Unspecified';
        const key = br.toLowerCase();
        if (!map.has(key)) map.set(key, { brand: br, items: new Set(), vouchs: new Set(), qty: 0, amt: 0 });
        const r = map.get(key);
        r.items.add(i.id || i.name);
        r.vouchs.add(p.voucherNo || p.id);
        r.qty += Number(i.qty) || 0;
        r.amt += calcLineTotal(i);
      });
    });
    rows = Array.from(map.values()).map(r => ({
      brand: r.brand, itemCount: r.items.size, vouchers: r.vouchs.size, qty: r.qty, amt: r.amt
    })).filter(r => !q || r.brand.toLowerCase().includes(q));
    rows.sort((a, b) => b.amt - a.amt);
    totCnt = rows.length;
    rows.forEach(r => { totQty += r.qty; totAmt += r.amt; });
  } else {
    const map = new Map();
    const supById = new Map();
    (DB.suppliers || []).forEach(s => supById.set(s.id, s));
    filteredPur.forEach(p => {
      const sup = p.supplierId ? supById.get(p.supplierId) : null;
      const key = p.supplierId ? 'id:' + p.supplierId : 'nm:' + String(p.supplierName || 'Supplier').toLowerCase();
      if (!map.has(key)) map.set(key, {
        id: sup ? sup.id : (p.supplierId || null),
        code: (sup && sup.code) || p.supplierCode || '',
        name: (sup && sup.name) || p.supplierName || '-',
        company: (sup && sup.company) || '',
        phone: (sup && sup.phone) || '',
        vouchers: 0, qty: 0, amt: 0, paid: 0, due: 0,
        currDue: sup ? (Number(sup.due) || 0) : 0
      });
      const r = map.get(key);
      r.vouchers += 1;
      const qSum = (p.items || []).reduce((a, i) => a + (Number(i.qty) || 0), 0) || (Number(p.qty) || 0);
      r.qty += qSum; r.amt += Number(p.total ?? p.totalCost) || 0; r.paid += Number(p.paid) || 0; r.due += Number(p.due) || 0;
    });
    rows = Array.from(map.values()).filter(r => !q || `${r.code} ${r.name} ${r.company} ${r.phone}`.toLowerCase().includes(q));
    rows.sort((a, b) => b.amt - a.amt);
    totCnt = rows.length;
    rows.forEach(r => { totQty += r.qty; totAmt += r.amt; totPaid += r.paid; totDue += r.due; });
  }
  return { view, rows, totCnt, totQty, totAmt, totPaid, totDue, acc, period: fmtPeriodLabel(f, t) };
}

function rRepPurchase() {
  const th = $('rp-th'), tb = $('rp-tb'), tf = $('rp-tf');
  if (!th || !tb) return;
  const d = getRepPurchaseData();
  const bn = CUR_LANG === 'bn';

  if ($('rp-kl-1')) $('rp-kl-1').innerText = d.view === 'date' ? (bn ? 'মোট ভাউচার' : 'Total Vouchers') : d.view === 'item' ? (bn ? 'ক্রয়কৃত আইটেম' : 'Purchased Items') : d.view === 'brand' ? (bn ? 'মোট ব্র্যান্ড' : 'Active Brands') : (bn ? 'মোট সাপ্লায়ার' : 'Total Suppliers');
  if ($('rp-kl-2')) $('rp-kl-2').innerText = bn ? 'ক্রয় পরিমাণ (Qty)' : 'Purchased Qty';
  if ($('rp-kl-3')) $('rp-kl-3').innerText = bn ? 'মোট ক্রয় (৳)' : 'Total Purchase (৳)';
  if ($('rp-kl-4')) $('rp-kl-4').innerText = (d.view === 'item' || d.view === 'brand') ? (bn ? 'গড় ক্রয় দর (৳)' : 'Avg Buy Rate') : (bn ? 'পরিশোধ / বাকি (৳)' : 'Paid / Due');

  if ($('rp-tot-cnt')) $('rp-tot-cnt').innerText = d.view === 'date' ? `${d.rows.length}d / ${d.totCnt}` : String(d.totCnt);
  if ($('rp-tot-qty')) $('rp-tot-qty').innerText = `${d.totQty} Pcs`;
  if ($('rp-tot-amt')) $('rp-tot-amt').innerText = '৳ ' + d.totAmt.toFixed(2);
  if ($('rp-tot-pd')) {
    if (d.view === 'item' || d.view === 'brand') $('rp-tot-pd').innerText = '৳ ' + (d.totQty > 0 ? (d.totAmt / d.totQty).toFixed(2) : '0.00');
    else $('rp-tot-pd').innerText = `৳ ${d.totPaid.toFixed(0)} / ৳ ${d.totDue.toFixed(0)}`;
  }

  const vis = d.rows.slice(0, 250);
  if (d.view === 'date') {
    th.innerHTML = '<tr><th>Date</th><th class="r">Vouchers</th><th class="r">Buy Qty</th><th class="r">Purchase Amt (৳)</th><th class="r">Paid (৳)</th><th class="r">Due (৳)</th></tr>';
    tb.innerHTML = vis.map(r => `<tr><td><b>${fmtLdDate(r.date)}</b></td><td class="r">${r.vouchers}</td><td class="r">${r.qty}</td><td class="r" style="color:#0284c7;font-weight:700">৳ ${r.amt.toFixed(2)}</td><td class="r" style="color:var(--ok)">৳ ${r.paid.toFixed(2)}</td><td class="r" style="color:var(--d)">৳ ${r.due.toFixed(2)}</td></tr>`).join('') || '<tr><td colspan="6" style="text-align:center;color:#64748b">নির্বাচিত সময়ে কোনো ক্রয় নেই</td></tr>';
    if (tf) tf.innerHTML = `<tr style="background:#f1f5f9;font-weight:700"><td>Total (${d.rows.length} days)</td><td class="r">${d.totCnt}</td><td class="r">${d.totQty}</td><td class="r" style="color:#0284c7">৳ ${d.totAmt.toFixed(2)}</td><td class="r" style="color:var(--ok)">৳ ${d.totPaid.toFixed(2)}</td><td class="r" style="color:var(--d)">৳ ${d.totDue.toFixed(2)}</td></tr>`;
  } else if (d.view === 'item') {
    th.innerHTML = '<tr><th>Code / Item</th><th>Brand</th><th>Generic</th><th class="r">Vouchers</th><th class="r">Buy Qty</th><th class="r">Avg Rate</th><th class="r">Purchase Amt (৳)</th></tr>';
    tb.innerHTML = vis.map(r => `<tr><td>${r.code ? `<small style="color:#64748b">${esc(r.code)}</small> ` : ''}<b>${esc(r.name)}</b></td><td>${esc(r.brand || '-')}</td><td><small style="color:#475569">${esc(r.generic || '-')}</small></td><td class="r">${r.vouchers}</td><td class="r" style="font-weight:700">${r.qty}</td><td class="r">৳ ${r.avgRate.toFixed(2)}</td><td class="r" style="color:#0284c7;font-weight:700">৳ ${r.amt.toFixed(2)}</td></tr>`).join('') || '<tr><td colspan="7" style="text-align:center;color:#64748b">নির্বাচিত সময়ে কোনো আইটেম ক্রয় নেই</td></tr>';
    if (tf) tf.innerHTML = `<tr style="background:#f1f5f9;font-weight:700"><td colspan="4" class="r">Total (${d.rows.length} items):</td><td class="r">${d.totQty}</td><td class="r">-</td><td class="r" style="color:#0284c7">৳ ${d.totAmt.toFixed(2)}</td></tr>`;
  } else if (d.view === 'brand') {
    th.innerHTML = '<tr><th>Brand / Company</th><th class="r">Items</th><th class="r">Vouchers</th><th class="r">Buy Qty</th><th class="r">Avg Rate</th><th class="r">Purchase Amt (৳)</th></tr>';
    tb.innerHTML = vis.map(r => `<tr><td><b>${esc(r.brand)}</b></td><td class="r">${r.itemCount}</td><td class="r">${r.vouchers}</td><td class="r" style="font-weight:700">${r.qty}</td><td class="r">৳ ${(r.qty > 0 ? r.amt / r.qty : 0).toFixed(2)}</td><td class="r" style="color:#0284c7;font-weight:700">৳ ${r.amt.toFixed(2)}</td></tr>`).join('') || '<tr><td colspan="6" style="text-align:center;color:#64748b">নির্বাচিত সময়ে কোনো ব্র্যান্ড ক্রয় নেই</td></tr>';
    if (tf) tf.innerHTML = `<tr style="background:#f1f5f9;font-weight:700"><td colspan="3" class="r">Total (${d.rows.length} brands):</td><td class="r">${d.totQty}</td><td class="r">-</td><td class="r" style="color:#0284c7">৳ ${d.totAmt.toFixed(2)}</td></tr>`;
  } else {
    th.innerHTML = '<tr><th>Supplier</th><th>Company / Phone</th><th class="r">Vouchers</th><th class="r">Buy Qty</th><th class="r">Purchased (৳)</th><th class="r">Paid (৳)</th><th class="r">Bill Due</th><th class="r">Payable Due</th><th>Action</th></tr>';
    tb.innerHTML = vis.map(r => `<tr><td>${r.code ? `<small style="color:#64748b">${esc(r.code)}</small> ` : ''}<b>${esc(r.name)}</b></td><td>${esc(r.company || '-')}<br><small style="color:#64748b">${esc(r.phone || '')}</small></td><td class="r">${r.vouchers}</td><td class="r">${r.qty}</td><td class="r" style="color:#0284c7;font-weight:700">৳ ${r.amt.toFixed(2)}</td><td class="r" style="color:var(--ok)">৳ ${r.paid.toFixed(2)}</td><td class="r" style="color:var(--w)">৳ ${r.due.toFixed(2)}</td><td class="r" style="color:var(--d);font-weight:700">৳ ${r.currDue.toFixed(2)}</td><td>${r.id ? `<button type="button" class="btn-sm" onclick="openPartyLedger('sl',${r.id})">📙 Ledger</button>` : '-'}</td></tr>`).join('') || '<tr><td colspan="9" style="text-align:center;color:#64748b">নির্বাচিত সময়ে কোনো সাপ্লায়ার ক্রয় নেই</td></tr>';
    if (tf) tf.innerHTML = `<tr style="background:#f1f5f9;font-weight:700"><td colspan="3" class="r">Total (${d.rows.length} suppliers):</td><td class="r">${d.totQty}</td><td class="r" style="color:#0284c7">৳ ${d.totAmt.toFixed(2)}</td><td class="r" style="color:var(--ok)">৳ ${d.totPaid.toFixed(2)}</td><td class="r" style="color:var(--d)">৳ ${d.totDue.toFixed(2)}</td><td colspan="2"></td></tr>`;
  }
}

function buildRepPurchaseHtml(d) {
  const th = $('rp-th')?.innerHTML || '';
  const tb = d.rows.slice(0, 350).map(r => {
    if (d.view === 'date') return `<tr><td>${fmtLdDate(r.date)}</td><td class="r">${r.vouchers}</td><td class="r">${r.qty}</td><td class="r">${r.amt.toFixed(2)}</td><td class="r">${r.paid.toFixed(2)}</td><td class="r">${r.due.toFixed(2)}</td></tr>`;
    if (d.view === 'item') return `<tr><td>${esc((r.code ? r.code + ' ' : '') + r.name)}</td><td>${esc(r.brand || '-')}</td><td>${esc(r.generic || '-')}</td><td class="r">${r.vouchers}</td><td class="r">${r.qty}</td><td class="r">${r.avgRate.toFixed(2)}</td><td class="r">${r.amt.toFixed(2)}</td></tr>`;
    if (d.view === 'brand') return `<tr><td>${esc(r.brand)}</td><td class="r">${r.itemCount}</td><td class="r">${r.vouchers}</td><td class="r">${r.qty}</td><td class="r">${(r.qty > 0 ? r.amt / r.qty : 0).toFixed(2)}</td><td class="r">${r.amt.toFixed(2)}</td></tr>`;
    return `<tr><td>${esc((r.code ? r.code + ' ' : '') + r.name)}</td><td>${esc(r.company || '-')} ${r.phone ? '(' + esc(r.phone) + ')' : ''}</td><td class="r">${r.vouchers}</td><td class="r">${r.qty}</td><td class="r">${r.amt.toFixed(2)}</td><td class="r">${r.paid.toFixed(2)}</td><td class="r">${r.due.toFixed(2)}</td><td class="r">${r.currDue.toFixed(2)}</td><td>-</td></tr>`;
  }).join('') || '<tr><td colspan="8">None</td></tr>';
  const tf = $('rp-tf')?.innerHTML || '';
  return `<p><b>Purchase View:</b> ${esc(d.view.toUpperCase())} | <b>Period:</b> ${esc(d.period)} | <b>Account:</b> ${esc(d.acc)} | <b>Qty:</b> ${d.totQty} Pcs | <b>Total Purchase:</b> ৳${d.totAmt.toFixed(2)}</p>
    <table><thead>${th}</thead><tbody>${tb}</tbody><tfoot>${tf}</tfoot></table>`;
}
function printRepPurchase() {
  const d = getRepPurchaseData();
  const labels = { date: 'Date-wise Purchase Report', item: 'Item-wise Purchase Report', brand: 'Brand-wise Purchase Report', supplier: 'Supplier-wise Purchase Report' };
  openPrint(`${labels[d.view] || 'Purchase Report'} (${d.period})`, buildRepPurchaseHtml(d));
}
function shareRepPurchase() {
  const d = getRepPurchaseData();
  const lines = [
    `*${getShopDisplay().name}* — ${d.view.toUpperCase()}-WISE PURCHASE REPORT`,
    `Period: ${d.period} | Acc: ${d.acc}`,
    `Total Qty: ${d.totQty} Pcs | Total Purchase: ৳${d.totAmt.toFixed(2)}`,
    '----------------------------------',
    ...d.rows.slice(0, 35).map(r => d.view === 'date'
      ? `• ${fmtLdDate(r.date)}: ${r.vouchers} pur | Qty:${r.qty} | ৳${r.amt.toFixed(0)} (Due ৳${r.due.toFixed(0)})`
      : d.view === 'item'
        ? `• ${r.name} (${r.brand}): ${r.qty} Pcs = ৳${r.amt.toFixed(0)}`
        : d.view === 'brand'
          ? `• ${r.brand}: ${r.qty} Pcs = ৳${r.amt.toFixed(0)}`
          : `• ${r.name}: ${r.vouchers} pur | Amt ৳${r.amt.toFixed(0)} | Payable ৳${r.currDue.toFixed(0)}`)
  ].join('\n');
  openShareModal({ title: `Purchase_Report_${d.view}`, text: lines, html: buildRepPurchaseHtml(d), printFn: printRepPurchase });
}

function getRepItemData() {
  const f = $('ri-from')?.value || '', t = $('ri-to')?.value || '';
  const q = ($('ri-q')?.value || '').trim().toLowerCase();
  const mode = $('ri-mode')?.value || 'all';
  const map = new Map();
  const ensure = (item) => {
    const m = medOf(item.id);
    const key = item.id ? 'id:' + item.id : 'nm:' + String(item.name || '').toLowerCase();
    if (!map.has(key)) {
      map.set(key, {
        id: item.id || null,
        code: m.code || '',
        name: item.name || m.name || 'Item',
        brand: item.brand ?? m.brand ?? '-',
        generic: item.generic ?? m.generic ?? '-',
        buyPrice: Number(m.buyPrice) || 0,
        stockPcs: Number(m.stockPcs) || 0,
        soldQty: 0, soldAmt: 0, estCost: 0,
        buyQty: 0, buyAmt: 0
      });
    }
    return map.get(key);
  };

  (DB.sales || []).forEach(s => {
    if (!inRng(s.date, f, t)) return;
    (s.items || []).forEach(i => {
      const r = ensure(i);
      const qty = Number(i.qty) || 0;
      const amt = calcLineTotal(i);
      r.soldQty += qty;
      r.soldAmt += amt;
      r.estCost += qty * (Number(i.buyPrice ?? r.buyPrice) || 0);
    });
  });

  (DB.purchases || []).forEach(p => {
    if (!inRng(p.date, f, t)) return;
    (p.items || []).forEach(i => {
      const r = ensure(i);
      const qty = Number(i.qty) || 0;
      const amt = calcLineTotal(i);
      r.buyQty += qty;
      r.buyAmt += amt;
    });
  });

  let rows = Array.from(map.values()).filter(r => {
    if (mode === 'sales' && r.soldQty <= 0) return false;
    if (mode === 'purchase' && r.buyQty <= 0) return false;
    if (q && !`${r.code} ${r.name} ${r.brand} ${r.generic}`.toLowerCase().includes(q)) return false;
    return true;
  });

  rows.sort((a, b) => (b.soldAmt + b.buyAmt) - (a.soldAmt + a.buyAmt));
  const totSoldQty = rows.reduce((a, r) => a + r.soldQty, 0);
  const totSoldAmt = rows.reduce((a, r) => a + r.soldAmt, 0);
  const totBuyQty = rows.reduce((a, r) => a + r.buyQty, 0);
  const totBuyAmt = rows.reduce((a, r) => a + r.buyAmt, 0);
  const totProf = rows.reduce((a, r) => a + (r.soldAmt - r.estCost), 0);
  return { rows, totSoldQty, totSoldAmt, totBuyQty, totBuyAmt, totProf, period: fmtPeriodLabel(f, t) };
}

function rRepItem() {
  const tb = $('ri-tb');
  if (!tb) return;
  const d = getRepItemData();
  if ($('ri-tot-sale')) $('ri-tot-sale').innerText = `${d.totSoldQty} / ৳ ${d.totSoldAmt.toFixed(0)}`;
  if ($('ri-tot-pur')) $('ri-tot-pur').innerText = `${d.totBuyQty} / ৳ ${d.totBuyAmt.toFixed(0)}`;
  if ($('ri-tot-prof')) $('ri-tot-prof').innerText = '৳ ' + d.totProf.toFixed(2);
  if ($('ri-tot-cnt')) $('ri-tot-cnt').innerText = String(d.rows.length);

  tb.innerHTML = d.rows.slice(0, 300).map(r => `<tr>
    <td>${r.code ? `<small style="color:#64748b">${esc(r.code)}</small> ` : ''}<b>${esc(r.name)}</b></td>
    <td>${esc(r.brand || '-')}</td>
    <td><small style="color:#475569">${esc(r.generic || '-')}</small></td>
    <td style="text-align:right;font-weight:700">${r.soldQty}</td>
    <td style="text-align:right;color:var(--p);font-weight:700">৳ ${r.soldAmt.toFixed(2)}</td>
    <td style="text-align:right;font-weight:700">${r.buyQty}</td>
    <td style="text-align:right;color:#0284c7;font-weight:700">৳ ${r.buyAmt.toFixed(2)}</td>
    <td style="text-align:right"><span class="badge ${r.stockPcs < 20 ? 'b-w' : 'b-ok'}">${r.stockPcs}</span></td>
  </tr>`).join('') || '<tr><td colspan="8" style="text-align:center;color:#64748b">নির্বাচিত সময়ে কোনো আইটেম লেনদেন পাওয়া যায়নি</td></tr>';

  if ($('ri-tf')) $('ri-tf').innerHTML = `<tr style="background:#f1f5f9;font-weight:700">
    <td colspan="3" style="text-align:right">Total (${d.rows.length} items):</td>
    <td style="text-align:right">${d.totSoldQty}</td>
    <td style="text-align:right;color:var(--p)">৳ ${d.totSoldAmt.toFixed(2)}</td>
    <td style="text-align:right">${d.totBuyQty}</td>
    <td style="text-align:right;color:#0284c7">৳ ${d.totBuyAmt.toFixed(2)}</td>
    <td style="text-align:right">-</td>
  </tr>`;
}

function buildRepItemHtml(d) {
  return `<p><b>Period:</b> ${esc(d.period)} | <b>Items:</b> ${d.rows.length} | <b>Sales:</b> ৳${d.totSoldAmt.toFixed(2)} | <b>Purchase:</b> ৳${d.totBuyAmt.toFixed(2)} | <b>Est. Profit:</b> ৳${d.totProf.toFixed(2)}</p>
    <table><thead><tr><th>Item</th><th>Brand</th><th>Generic</th><th class="r">Sold Qty</th><th class="r">Sales (৳)</th><th class="r">Buy Qty</th><th class="r">Purchase (৳)</th><th class="r">Curr Stk</th></tr></thead>
    <tbody>${d.rows.slice(0, 350).map(r => `<tr><td>${esc(r.name)}</td><td>${esc(r.brand || '-')}</td><td>${esc(r.generic || '-')}</td><td class="r">${r.soldQty}</td><td class="r">${r.soldAmt.toFixed(2)}</td><td class="r">${r.buyQty}</td><td class="r">${r.buyAmt.toFixed(2)}</td><td class="r">${r.stockPcs}</td></tr>`).join('') || '<tr><td colspan="8">None</td></tr>'}</tbody>
    <tfoot><tr><th colspan="3" class="r">Totals:</th><th class="r">${d.totSoldQty}</th><th class="r">৳${d.totSoldAmt.toFixed(2)}</th><th class="r">${d.totBuyQty}</th><th class="r">৳${d.totBuyAmt.toFixed(2)}</th><th class="r">-</th></tr></tfoot></table>`;
}
function printRepItem() {
  const d = getRepItemData();
  openPrint(`Item-wise Sales & Purchase (${d.period})`, buildRepItemHtml(d));
}
function shareRepItem() {
  const d = getRepItemData();
  const lines = [
    `*${getShopDisplay().name}* — ITEM-WISE SALES & PURCHASE`,
    `Period: ${d.period}`,
    `Total Sold: ${d.totSoldQty} Pcs (৳${d.totSoldAmt.toFixed(2)}) | Total Purchase: ${d.totBuyQty} Pcs (৳${d.totBuyAmt.toFixed(2)})`,
    '----------------------------------',
    ...d.rows.slice(0, 35).map(r => `• ${r.name} (${r.brand}): Sell ${r.soldQty} (৳${r.soldAmt.toFixed(0)}) | Buy ${r.buyQty} (৳${r.buyAmt.toFixed(0)}) | Stk:${r.stockPcs}`)
  ].join('\n');
  openShareModal({ title: 'Item_Wise_Report', text: lines, html: buildRepItemHtml(d), printFn: printRepItem });
}

function getRepBrandData() {
  const f = $('rb-from')?.value || '', t = $('rb-to')?.value || '';
  const q = ($('rb-q')?.value || '').trim().toLowerCase();
  const sortBy = $('rb-sort')?.value || 'sales';
  const map = new Map();
  const ensure = (brandName) => {
    const clean = String(brandName || '').trim() || 'Unspecified';
    const key = clean.toLowerCase();
    if (!map.has(key)) map.set(key, { brand: clean, items: new Set(), soldQty: 0, soldAmt: 0, estCost: 0, buyQty: 0, buyAmt: 0 });
    return map.get(key);
  };

  (DB.medicines || []).forEach(m => {
    if (!isActiveMed(m)) return;
    if (m.brand) ensure(m.brand).items.add(m.id);
  });

  (DB.sales || []).forEach(s => {
    if (!inRng(s.date, f, t)) return;
    (s.items || []).forEach(i => {
      const m = medOf(i.id);
      const r = ensure(i.brand ?? m.brand);
      if (i.id) r.items.add(i.id);
      const qty = Number(i.qty) || 0;
      r.soldQty += qty;
      r.soldAmt += calcLineTotal(i);
      r.estCost += qty * (Number(i.buyPrice ?? m.buyPrice) || 0);
    });
  });

  (DB.purchases || []).forEach(p => {
    if (!inRng(p.date, f, t)) return;
    (p.items || []).forEach(i => {
      const m = medOf(i.id);
      const r = ensure(i.brand ?? m.brand);
      if (i.id) r.items.add(i.id);
      r.buyQty += Number(i.qty) || 0;
      r.buyAmt += calcLineTotal(i);
    });
  });

  let rows = Array.from(map.values()).map(r => ({
    brand: r.brand,
    itemCount: r.items.size,
    soldQty: r.soldQty,
    soldAmt: r.soldAmt,
    estProfit: r.soldAmt - r.estCost,
    buyQty: r.buyQty,
    buyAmt: r.buyAmt
  })).filter(r => {
    if ((f || t) && r.soldQty === 0 && r.buyQty === 0) return false;
    if (q && !r.brand.toLowerCase().includes(q)) return false;
    return true;
  });

  if (sortBy === 'purchase') rows.sort((a, b) => b.buyAmt - a.buyAmt);
  else if (sortBy === 'name') rows.sort((a, b) => a.brand.localeCompare(b.brand));
  else rows.sort((a, b) => b.soldAmt - a.soldAmt);

  const totSale = rows.reduce((a, r) => a + r.soldAmt, 0);
  const totPur = rows.reduce((a, r) => a + r.buyAmt, 0);
  const totProf = rows.reduce((a, r) => a + r.estProfit, 0);
  return { rows, totSale, totPur, totProf, period: fmtPeriodLabel(f, t) };
}

function rRepBrand() {
  const tb = $('rb-tb');
  if (!tb) return;
  const d = getRepBrandData();
  if ($('rb-tot-cnt')) $('rb-tot-cnt').innerText = String(d.rows.length);
  if ($('rb-tot-sale')) $('rb-tot-sale').innerText = '৳ ' + d.totSale.toFixed(2);
  if ($('rb-tot-pur')) $('rb-tot-pur').innerText = '৳ ' + d.totPur.toFixed(2);
  if ($('rb-tot-net')) $('rb-tot-net').innerText = '৳ ' + (d.totSale - d.totPur).toFixed(2);

  tb.innerHTML = d.rows.slice(0, 250).map(r => `<tr>
    <td><b>${esc(r.brand)}</b></td>
    <td style="text-align:right">${r.itemCount}</td>
    <td style="text-align:right">${r.soldQty}</td>
    <td style="text-align:right;color:var(--p);font-weight:700">৳ ${r.soldAmt.toFixed(2)}</td>
    <td style="text-align:right;color:var(--ok);font-weight:700">৳ ${r.estProfit.toFixed(2)}</td>
    <td style="text-align:right">${r.buyQty}</td>
    <td style="text-align:right;color:#0284c7;font-weight:700">৳ ${r.buyAmt.toFixed(2)}</td>
  </tr>`).join('') || '<tr><td colspan="7" style="text-align:center;color:#64748b">কোনো ব্র্যান্ড ডাটা পাওয়া যায়নি</td></tr>';

  if ($('rb-tf')) $('rb-tf').innerHTML = `<tr style="background:#f1f5f9;font-weight:700">
    <td colspan="3" style="text-align:right">Total (${d.rows.length} brands):</td>
    <td style="text-align:right;color:var(--p)">৳ ${d.totSale.toFixed(2)}</td>
    <td style="text-align:right;color:var(--ok)">৳ ${d.totProf.toFixed(2)}</td>
    <td></td>
    <td style="text-align:right;color:#0284c7">৳ ${d.totPur.toFixed(2)}</td>
  </tr>`;
}

function buildRepBrandHtml(d) {
  return `<p><b>Period:</b> ${esc(d.period)} | <b>Brands:</b> ${d.rows.length} | <b>Total Sales:</b> ৳${d.totSale.toFixed(2)} | <b>Total Purchase:</b> ৳${d.totPur.toFixed(2)}</p>
    <table><thead><tr><th>Brand / Company</th><th class="r">Items</th><th class="r">Sold Qty</th><th class="r">Sales (৳)</th><th class="r">Est. Profit</th><th class="r">Buy Qty</th><th class="r">Purchase (৳)</th></tr></thead>
    <tbody>${d.rows.map(r => `<tr><td>${esc(r.brand)}</td><td class="r">${r.itemCount}</td><td class="r">${r.soldQty}</td><td class="r">${r.soldAmt.toFixed(2)}</td><td class="r">${r.estProfit.toFixed(2)}</td><td class="r">${r.buyQty}</td><td class="r">${r.buyAmt.toFixed(2)}</td></tr>`).join('') || '<tr><td colspan="7">None</td></tr>'}</tbody>
    <tfoot><tr><th colspan="3" class="r">Totals:</th><th class="r">৳${d.totSale.toFixed(2)}</th><th class="r">৳${d.totProf.toFixed(2)}</th><th></th><th class="r">৳${d.totPur.toFixed(2)}</th></tr></tfoot></table>`;
}
function printRepBrand() {
  const d = getRepBrandData();
  openPrint(`Brand-wise Sales & Purchase (${d.period})`, buildRepBrandHtml(d));
}
function shareRepBrand() {
  const d = getRepBrandData();
  const lines = [
    `*${getShopDisplay().name}* — BRAND-WISE SALES & PURCHASE`,
    `Period: ${d.period}`,
    `Total Sales: ৳${d.totSale.toFixed(2)} | Total Purchase: ৳${d.totPur.toFixed(2)}`,
    '----------------------------------',
    ...d.rows.slice(0, 35).map(r => `• ${r.brand}: Sales ৳${r.soldAmt.toFixed(0)} (${r.soldQty}) | Buy ৳${r.buyAmt.toFixed(0)} (${r.buyQty})`)
  ].join('\n');
  openShareModal({ title: 'Brand_Wise_Report', text: lines, html: buildRepBrandHtml(d), printFn: printRepBrand });
}

function getRepClientData() {
  const f = $('rcw-from')?.value || '', t = $('rcw-to')?.value || '';
  const q = ($('rcw-q')?.value || '').trim().toLowerCase();
  const fDue = $('rcw-f')?.value || 'all';
  const map = new Map();
  const custById = new Map();
  (DB.customers || []).forEach(c => custById.set(c.id, c));

  (DB.sales || []).forEach(s => {
    if (!inRng(s.date, f, t)) return;
    const c = s.customerId ? custById.get(s.customerId) : null;
    const key = s.customerId ? 'id:' + s.customerId : 'nm:' + String(s.customerName || 'Walk-in Client').toLowerCase();
    if (!map.has(key)) {
      map.set(key, {
        id: c ? c.id : (s.customerId || null),
        code: (c && c.code) || s.customerCode || '',
        name: (c && c.name) || s.customerName || 'Walk-in Client',
        phone: (c && c.phone) || s.customerPhone || '',
        invoices: 0, billed: 0, paid: 0, invDue: 0,
        currDue: c ? (Number(c.due) || 0) : 0
      });
    }
    const r = map.get(key);
    r.invoices += 1;
    r.billed += Number(s.total) || 0;
    r.paid += Number(s.paid ?? s.total) || 0;
    r.invDue += Number(s.due) || 0;
  });

  if (!f && !t) {
    (DB.customers || []).forEach(c => {
      const key = 'id:' + c.id;
      if (!map.has(key) && c.due > 0) {
        map.set(key, { id: c.id, code: c.code || '', name: c.name, phone: c.phone || '', invoices: 0, billed: 0, paid: 0, invDue: 0, currDue: Number(c.due) || 0 });
      }
    });
  }

  let rows = Array.from(map.values()).filter(r => {
    if (fDue === 'due' && r.currDue <= 0 && r.invDue <= 0) return false;
    if (q && !`${r.code} ${r.name} ${r.phone}`.toLowerCase().includes(q)) return false;
    return true;
  });
  rows.sort((a, b) => b.billed - a.billed || b.currDue - a.currDue);
  const totInv = rows.reduce((a, r) => a + r.invoices, 0);
  const totBill = rows.reduce((a, r) => a + r.billed, 0);
  const totPaid = rows.reduce((a, r) => a + r.paid, 0);
  const totCurrDue = rows.reduce((a, r) => a + r.currDue, 0);
  return { rows, totInv, totBill, totPaid, totCurrDue, period: fmtPeriodLabel(f, t) };
}

function rRepClient() {
  const tb = $('rcw-tb');
  if (!tb) return;
  const d = getRepClientData();
  if ($('rcw-tot-cnt')) $('rcw-tot-cnt').innerText = `${d.rows.length} / ${d.totInv}`;
  if ($('rcw-tot-bill')) $('rcw-tot-bill').innerText = '৳ ' + d.totBill.toFixed(2);
  if ($('rcw-tot-paid')) $('rcw-tot-paid').innerText = '৳ ' + d.totPaid.toFixed(2);
  if ($('rcw-tot-due')) $('rcw-tot-due').innerText = '৳ ' + d.totCurrDue.toFixed(2);

  tb.innerHTML = d.rows.slice(0, 250).map(r => `<tr>
    <td>${r.code ? `<small style="color:#64748b">${esc(r.code)}</small> ` : ''}<b>${esc(r.name)}</b></td>
    <td>${esc(r.phone || '-')}</td>
    <td style="text-align:right">${r.invoices}</td>
    <td style="text-align:right;color:var(--p);font-weight:700">৳ ${r.billed.toFixed(2)}</td>
    <td style="text-align:right;color:var(--ok)">৳ ${r.paid.toFixed(2)}</td>
    <td style="text-align:right;color:var(--w)">৳ ${r.invDue.toFixed(2)}</td>
    <td style="text-align:right;color:var(--d);font-weight:700">৳ ${r.currDue.toFixed(2)}</td>
    <td>${r.id ? `<button type="button" class="btn-sm" onclick="openPartyLedger('cl',${r.id})">📒 Ledger</button>` : '-'}</td>
  </tr>`).join('') || '<tr><td colspan="8" style="text-align:center;color:#64748b">কোনো ক্লায়েন্ট সেলস ডাটা নেই</td></tr>';

  if ($('rcw-tf')) $('rcw-tf').innerHTML = `<tr style="background:#f1f5f9;font-weight:700">
    <td colspan="2" style="text-align:right">Total (${d.rows.length} clients):</td>
    <td style="text-align:right">${d.totInv}</td>
    <td style="text-align:right;color:var(--p)">৳ ${d.totBill.toFixed(2)}</td>
    <td style="text-align:right;color:var(--ok)">৳ ${d.totPaid.toFixed(2)}</td>
    <td style="text-align:right">-</td>
    <td style="text-align:right;color:var(--d)">৳ ${d.totCurrDue.toFixed(2)}</td>
    <td></td>
  </tr>`;
}

function buildRepClientHtml(d) {
  return `<p><b>Period:</b> ${esc(d.period)} | <b>Clients:</b> ${d.rows.length} | <b>Invoices:</b> ${d.totInv} | <b>Total Sales:</b> ৳${d.totBill.toFixed(2)}</p>
    <table><thead><tr><th>Client</th><th>Phone</th><th class="r">Invoices</th><th class="r">Billed (৳)</th><th class="r">Paid (৳)</th><th class="r">Period Due</th><th class="r">Total Due</th></tr></thead>
    <tbody>${d.rows.map(r => `<tr><td>${esc((r.code ? r.code + ' ' : '') + r.name)}</td><td>${esc(r.phone || '-')}</td><td class="r">${r.invoices}</td><td class="r">${r.billed.toFixed(2)}</td><td class="r">${r.paid.toFixed(2)}</td><td class="r">${r.invDue.toFixed(2)}</td><td class="r">${r.currDue.toFixed(2)}</td></tr>`).join('') || '<tr><td colspan="7">None</td></tr>'}</tbody>
    <tfoot><tr><th colspan="2" class="r">Totals:</th><th class="r">${d.totInv}</th><th class="r">৳${d.totBill.toFixed(2)}</th><th class="r">৳${d.totPaid.toFixed(2)}</th><th></th><th class="r">৳${d.totCurrDue.toFixed(2)}</th></tr></tfoot></table>`;
}
function printRepClient() {
  const d = getRepClientData();
  openPrint(`Client-wise Sales Report (${d.period})`, buildRepClientHtml(d));
}
function shareRepClient() {
  const d = getRepClientData();
  const lines = [
    `*${getShopDisplay().name}* — CLIENT-WISE SALES REPORT`,
    `Period: ${d.period}`,
    `Total Billed: ৳${d.totBill.toFixed(2)} | Paid: ৳${d.totPaid.toFixed(2)} | Curr Due: ৳${d.totCurrDue.toFixed(2)}`,
    '----------------------------------',
    ...d.rows.slice(0, 35).map(r => `• ${r.name}: ${r.invoices} inv | Bill ৳${r.billed.toFixed(0)} | Due ৳${r.currDue.toFixed(0)}`)
  ].join('\n');
  openShareModal({ title: 'Client_Wise_Sales', text: lines, html: buildRepClientHtml(d), printFn: printRepClient });
}

function getRepSupplierData() {
  const f = $('rsw-from')?.value || '', t = $('rsw-to')?.value || '';
  const q = ($('rsw-q')?.value || '').trim().toLowerCase();
  const fDue = $('rsw-f')?.value || 'all';
  const map = new Map();
  const supById = new Map();
  (DB.suppliers || []).forEach(s => supById.set(s.id, s));

  (DB.purchases || []).forEach(p => {
    if (!inRng(p.date, f, t)) return;
    const sup = p.supplierId ? supById.get(p.supplierId) : null;
    const key = p.supplierId ? 'id:' + p.supplierId : 'nm:' + String(p.supplierName || 'Supplier').toLowerCase();
    if (!map.has(key)) {
      map.set(key, {
        id: sup ? sup.id : (p.supplierId || null),
        code: (sup && sup.code) || p.supplierCode || '',
        name: (sup && sup.name) || p.supplierName || '-',
        company: (sup && sup.company) || '',
        phone: (sup && sup.phone) || '',
        vouchers: 0, purchased: 0, paid: 0, billDue: 0,
        currDue: sup ? (Number(sup.due) || 0) : 0
      });
    }
    const r = map.get(key);
    r.vouchers += 1;
    r.purchased += Number(p.total ?? p.totalCost) || 0;
    r.paid += Number(p.paid) || 0;
    r.billDue += Number(p.due) || 0;
  });

  if (!f && !t) {
    (DB.suppliers || []).forEach(s => {
      const key = 'id:' + s.id;
      if (!map.has(key) && s.due > 0) {
        map.set(key, { id: s.id, code: s.code || '', name: s.name, company: s.company || '', phone: s.phone || '', vouchers: 0, purchased: 0, paid: 0, billDue: 0, currDue: Number(s.due) || 0 });
      }
    });
  }

  let rows = Array.from(map.values()).filter(r => {
    if (fDue === 'due' && r.currDue <= 0 && r.billDue <= 0) return false;
    if (q && !`${r.code} ${r.name} ${r.company} ${r.phone}`.toLowerCase().includes(q)) return false;
    return true;
  });
  rows.sort((a, b) => b.purchased - a.purchased || b.currDue - a.currDue);
  const totVouch = rows.reduce((a, r) => a + r.vouchers, 0);
  const totPur = rows.reduce((a, r) => a + r.purchased, 0);
  const totPaid = rows.reduce((a, r) => a + r.paid, 0);
  const totCurrDue = rows.reduce((a, r) => a + r.currDue, 0);
  return { rows, totVouch, totPur, totPaid, totCurrDue, period: fmtPeriodLabel(f, t) };
}

function rRepSupplier() {
  const tb = $('rsw-tb');
  if (!tb) return;
  const d = getRepSupplierData();
  if ($('rsw-tot-cnt')) $('rsw-tot-cnt').innerText = `${d.rows.length} / ${d.totVouch}`;
  if ($('rsw-tot-pur')) $('rsw-tot-pur').innerText = '৳ ' + d.totPur.toFixed(2);
  if ($('rsw-tot-paid')) $('rsw-tot-paid').innerText = '৳ ' + d.totPaid.toFixed(2);
  if ($('rsw-tot-due')) $('rsw-tot-due').innerText = '৳ ' + d.totCurrDue.toFixed(2);

  tb.innerHTML = d.rows.slice(0, 250).map(r => `<tr>
    <td>${r.code ? `<small style="color:#64748b">${esc(r.code)}</small> ` : ''}<b>${esc(r.name)}</b></td>
    <td>${esc(r.company || '-')}<br><small style="color:#64748b">${esc(r.phone || '')}</small></td>
    <td style="text-align:right">${r.vouchers}</td>
    <td style="text-align:right;color:#0284c7;font-weight:700">৳ ${r.purchased.toFixed(2)}</td>
    <td style="text-align:right;color:var(--ok)">৳ ${r.paid.toFixed(2)}</td>
    <td style="text-align:right;color:var(--w)">৳ ${r.billDue.toFixed(2)}</td>
    <td style="text-align:right;color:var(--d);font-weight:700">৳ ${r.currDue.toFixed(2)}</td>
    <td>${r.id ? `<button type="button" class="btn-sm" onclick="openPartyLedger('sl',${r.id})">📙 Ledger</button>` : '-'}</td>
  </tr>`).join('') || '<tr><td colspan="8" style="text-align:center;color:#64748b">কোনো সাপ্লায়ার পারচেজ ডাটা নেই</td></tr>';

  if ($('rsw-tf')) $('rsw-tf').innerHTML = `<tr style="background:#f1f5f9;font-weight:700">
    <td colspan="2" style="text-align:right">Total (${d.rows.length} suppliers):</td>
    <td style="text-align:right">${d.totVouch}</td>
    <td style="text-align:right;color:#0284c7">৳ ${d.totPur.toFixed(2)}</td>
    <td style="text-align:right;color:var(--ok)">৳ ${d.totPaid.toFixed(2)}</td>
    <td style="text-align:right">-</td>
    <td style="text-align:right;color:var(--d)">৳ ${d.totCurrDue.toFixed(2)}</td>
    <td></td>
  </tr>`;
}

function buildRepSupplierHtml(d) {
  return `<p><b>Period:</b> ${esc(d.period)} | <b>Suppliers:</b> ${d.rows.length} | <b>Vouchers:</b> ${d.totVouch} | <b>Purchased:</b> ৳${d.totPur.toFixed(2)}</p>
    <table><thead><tr><th>Supplier</th><th>Company / Phone</th><th class="r">Vouchers</th><th class="r">Purchased (৳)</th><th class="r">Paid (৳)</th><th class="r">Bill Due</th><th class="r">Payable Due</th></tr></thead>
    <tbody>${d.rows.map(r => `<tr><td>${esc((r.code ? r.code + ' ' : '') + r.name)}</td><td>${esc(r.company || '-')} ${r.phone ? '(' + esc(r.phone) + ')' : ''}</td><td class="r">${r.vouchers}</td><td class="r">${r.purchased.toFixed(2)}</td><td class="r">${r.paid.toFixed(2)}</td><td class="r">${r.billDue.toFixed(2)}</td><td class="r">${r.currDue.toFixed(2)}</td></tr>`).join('') || '<tr><td colspan="7">None</td></tr>'}</tbody>
    <tfoot><tr><th colspan="2" class="r">Totals:</th><th class="r">${d.totVouch}</th><th class="r">৳${d.totPur.toFixed(2)}</th><th class="r">৳${d.totPaid.toFixed(2)}</th><th></th><th class="r">৳${d.totCurrDue.toFixed(2)}</th></tr></tfoot></table>`;
}
function printRepSupplier() {
  const d = getRepSupplierData();
  openPrint(`Supplier-wise Purchase Report (${d.period})`, buildRepSupplierHtml(d));
}
function shareRepSupplier() {
  const d = getRepSupplierData();
  const lines = [
    `*${getShopDisplay().name}* — SUPPLIER-WISE PURCHASE REPORT`,
    `Period: ${d.period}`,
    `Total Purchased: ৳${d.totPur.toFixed(2)} | Paid: ৳${d.totPaid.toFixed(2)} | Payable Due: ৳${d.totCurrDue.toFixed(2)}`,
    '----------------------------------',
    ...d.rows.slice(0, 35).map(r => `• ${r.name}: ${r.vouchers} pur | Amt ৳${r.purchased.toFixed(0)} | Payable ৳${r.currDue.toFixed(0)}`)
  ].join('\n');
  openShareModal({ title: 'Supplier_Wise_Purchase', text: lines, html: buildRepSupplierHtml(d), printFn: printRepSupplier });
}

function getRepDateData() {
  const f = $('rdw-from')?.value || '', t = $('rdw-to')?.value || '';
  const sortOrd = $('rdw-sort')?.value || 'desc';
  const map = new Map();
  const slot = (iso) => {
    const day = String(iso || '').split('T')[0];
    if (!day) return null;
    if (!map.has(day)) map.set(day, { date: day, saleCnt: 0, sales: 0, purCnt: 0, purchase: 0, income: 0, expense: 0 });
    return map.get(day);
  };

  (DB.sales || []).forEach(s => { if (inRng(s.date, f, t)) { const d = slot(s.date); if (d) { d.saleCnt++; d.sales += Number(s.total) || 0; } } });
  (DB.purchases || []).forEach(p => { if (inRng(p.date, f, t)) { const d = slot(p.date); if (d) { d.purCnt++; d.purchase += Number(p.total ?? p.totalCost) || 0; } } });
  (DB.incomes || []).forEach(i => { if (inRng(i.date, f, t)) { const d = slot(i.date); if (d) { d.income += Number(i.amount) || 0; } } });
  (DB.expenses || []).forEach(e => { if (inRng(e.date, f, t)) { const d = slot(e.date); if (d) { d.expense += Number(e.amount) || 0; } } });

  const rows = Array.from(map.values()).map(d => ({ ...d, net: d.sales + d.income - d.purchase - d.expense }));
  rows.sort((a, b) => sortOrd === 'asc' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date));

  const totSale = rows.reduce((a, r) => a + r.sales, 0);
  const totPur = rows.reduce((a, r) => a + r.purchase, 0);
  const totInc = rows.reduce((a, r) => a + r.income, 0);
  const totExp = rows.reduce((a, r) => a + r.expense, 0);
  const totNet = totSale + totInc - totPur - totExp;
  return { rows, totSale, totPur, totInc, totExp, totNet, period: fmtPeriodLabel(f, t) };
}

function rRepDate() {
  const tb = $('rdw-tb');
  if (!tb) return;
  const d = getRepDateData();
  if ($('rdw-tot-sale')) $('rdw-tot-sale').innerText = '৳ ' + d.totSale.toFixed(2);
  if ($('rdw-tot-pur')) $('rdw-tot-pur').innerText = '৳ ' + d.totPur.toFixed(2);
  if ($('rdw-tot-inc')) $('rdw-tot-inc').innerText = '৳ ' + d.totInc.toFixed(2);
  if ($('rdw-tot-exp')) $('rdw-tot-exp').innerText = '৳ ' + d.totExp.toFixed(2);
  if ($('rdw-tot-net')) $('rdw-tot-net').innerText = '৳ ' + d.totNet.toFixed(2);

  tb.innerHTML = d.rows.slice(0, 250).map(r => `<tr>
    <td><b>${fmtLdDate(r.date)}</b></td>
    <td style="text-align:right">${r.saleCnt}</td>
    <td style="text-align:right;color:var(--p);font-weight:700">৳ ${r.sales.toFixed(2)}</td>
    <td style="text-align:right">${r.purCnt}</td>
    <td style="text-align:right;color:#0284c7;font-weight:700">৳ ${r.purchase.toFixed(2)}</td>
    <td style="text-align:right;color:var(--ok)">৳ ${r.income.toFixed(2)}</td>
    <td style="text-align:right;color:var(--w)">৳ ${r.expense.toFixed(2)}</td>
    <td style="text-align:right;font-weight:700;color:${r.net >= 0 ? 'var(--ok)' : 'var(--d)'}">৳ ${r.net.toFixed(2)}</td>
  </tr>`).join('') || '<tr><td colspan="8" style="text-align:center;color:#64748b">নির্বাচিত সময়ে কোনো লেনদেন পাওয়া যায়নি</td></tr>';

  if ($('rdw-tf')) $('rdw-tf').innerHTML = `<tr style="background:#f1f5f9;font-weight:700">
    <td>Total (${d.rows.length} days)</td>
    <td style="text-align:right">${d.rows.reduce((a, r) => a + r.saleCnt, 0)}</td>
    <td style="text-align:right;color:var(--p)">৳ ${d.totSale.toFixed(2)}</td>
    <td style="text-align:right">${d.rows.reduce((a, r) => a + r.purCnt, 0)}</td>
    <td style="text-align:right;color:#0284c7">৳ ${d.totPur.toFixed(2)}</td>
    <td style="text-align:right;color:var(--ok)">৳ ${d.totInc.toFixed(2)}</td>
    <td style="text-align:right;color:var(--w)">৳ ${d.totExp.toFixed(2)}</td>
    <td style="text-align:right;color:${d.totNet >= 0 ? 'var(--ok)' : 'var(--d)'}">৳ ${d.totNet.toFixed(2)}</td>
  </tr>`;
}

function buildRepDateHtml(d) {
  return `<p><b>Period:</b> ${esc(d.period)} | <b>Days:</b> ${d.rows.length} | <b>Sales:</b> ৳${d.totSale.toFixed(2)} | <b>Purchase:</b> ৳${d.totPur.toFixed(2)} | <b>Net Cash Flow:</b> ৳${d.totNet.toFixed(2)}</p>
    <table><thead><tr><th>Date</th><th class="r">Sale Inv</th><th class="r">Sales (৳)</th><th class="r">Pur Vouch</th><th class="r">Purchase (৳)</th><th class="r">Income (+)</th><th class="r">Expense (-)</th><th class="r">Net Flow</th></tr></thead>
    <tbody>${d.rows.map(r => `<tr><td>${fmtLdDate(r.date)}</td><td class="r">${r.saleCnt}</td><td class="r">${r.sales.toFixed(2)}</td><td class="r">${r.purCnt}</td><td class="r">${r.purchase.toFixed(2)}</td><td class="r">${r.income.toFixed(2)}</td><td class="r">${r.expense.toFixed(2)}</td><td class="r"><b>${r.net.toFixed(2)}</b></td></tr>`).join('') || '<tr><td colspan="8">None</td></tr>'}</tbody>
    <tfoot><tr><th>Totals</th><th class="r">${d.rows.reduce((a, r) => a + r.saleCnt, 0)}</th><th class="r">৳${d.totSale.toFixed(2)}</th><th class="r">${d.rows.reduce((a, r) => a + r.purCnt, 0)}</th><th class="r">৳${d.totPur.toFixed(2)}</th><th class="r">৳${d.totInc.toFixed(2)}</th><th class="r">৳${d.totExp.toFixed(2)}</th><th class="r">৳${d.totNet.toFixed(2)}</th></tr></tfoot></table>`;
}
function printRepDate() {
  const d = getRepDateData();
  openPrint(`Date-wise Sales & Purchase Summary (${d.period})`, buildRepDateHtml(d));
}
function shareRepDate() {
  const d = getRepDateData();
  const lines = [
    `*${getShopDisplay().name}* — DATE-WISE SUMMARY`,
    `Period: ${d.period}`,
    `Sales: ৳${d.totSale.toFixed(2)} | Pur: ৳${d.totPur.toFixed(2)} | Inc: ৳${d.totInc.toFixed(2)} | Exp: ৳${d.totExp.toFixed(2)} | Net: ৳${d.totNet.toFixed(2)}`,
    '----------------------------------',
    ...d.rows.slice(0, 35).map(r => `• ${fmtLdDate(r.date)}: Sale ৳${r.sales.toFixed(0)} | Pur ৳${r.purchase.toFixed(0)} | Exp ৳${r.expense.toFixed(0)} | Net ৳${r.net.toFixed(0)}`)
  ].join('\n');
  openShareModal({ title: 'Date_Wise_Summary', text: lines, html: buildRepDateHtml(d), printFn: printRepDate });
}

// =========================================================================
// BANGLA / ENGLISH BILINGUAL ENGINE (PERSISTED IN localStorage 'pc_lang')
// =========================================================================
let CUR_LANG = (() => {
  try { return localStorage.getItem('pc_lang') === 'bn' ? 'bn' : 'en'; } catch { return 'en'; }
})();

const LANG_MAP = {
  en: {
    toggleBtn: '🌐 বাংলা',
    navDashboard: '📊 Dashboard',
    navRx: '🩺 Prescription (Rx)',
    navSales: '🛒 Sales & Return',
    navPurchase: '🚚 Purchase & Return',
    navPo: '📋 Purchase Order',
    navReceipt: '🧾 Receipt & Payment',
    navIe: '💰 Income & Expense',
    navStock: '📦 Stock & Medicines',
    navEmployees: '👥 Employees & Salary',
    navParties: '🤝 Client / Supplier',
    navPersonalAcc: '👤 Personal Account',
    navReports: '📊 Reports',
    navUserWork: '👥 User Work Results',
    navSettings: '⚙️ Settings & Users',
    navDrive: '☁️ Google Drive Backup',
    navLicense: '🔑 License & Renew',
    sepVouchers: 'Transactions',
    sepMaster: 'Stock & Accounts',
    sepSystem: 'System',
    actTitle: '🔑 Software License Activation',
    actSub: 'সফটওয়্যার চালু করতে অনুমোদিত User Limit Permission সহ License Key বসান।',
    actMidLbl: 'Your Machine ID (Vendor-কে এই ID দিন):',
    actCopyBtn: '📋 Copy ID',
    actKeyLbl: 'Paste License Key (with User Access Limit):',
    actKeyPh: 'Paste License Key generated from Keygen...',
    actSubmitBtn: '✅ Activate Software',
    loginUserPh: 'Username',
    loginPassPh: 'Password',
    loginBtn: '🔐 Login',
    logoutBtn: '🔒 Logout',
    renewBtn: '🔄 Renew / Key',
    dashTitle: 'Business Dashboard',
    dashRefresh: '↻ Refresh',
    dashSale: '+ New Sale',
    dashRx: '🩺 New Prescription',
    dashPur: '+ New Purchase',
    dashPo: '📋 Purchase Order',
    dashRc: '+ Receipt',
    dashSp: '+ Payment',
    repMainTitle: '📊 Reports & All Ledgers',
    subRepSales: '🛒 Sales Report',
    subRepPurchase: '🚚 Purchase Report',
    subRepItem: '📦 Item-wise S&P',
    subRepBrand: '🏷️ Brand-wise S&P',
    subRepClient: '👥 Client-wise Sales',
    subRepSupplier: '🏭 Supplier Purchase',
    subRepDate: '📆 Date-wise S&P',
    subCl: '📒 Client Ledger',
    subSl: '📙 Supplier Ledger',
    subEl: '👷 Employee Ledger',
    subAl: '🏦 Account Ledgers',
    subPl: '👤 Personal Ledger',
    subDc: '📅 Day Cash Statement',
    repSalesTitle: '🛒 Sales Report (Date / Item / Brand / Client)',
    repPurchaseTitle: '🚚 Purchase Report (Date / Item / Brand / Supplier)',
    rsViews: { date: '📆 Date-wise Sales', item: '📦 Item-wise Sales', brand: '🏷️ Brand-wise Sales', client: '👥 Client-wise Sales' },
    rpViews: { date: '📆 Date-wise Purchase', item: '📦 Item-wise Purchase', brand: '🏷️ Brand-wise Purchase', supplier: '🏭 Supplier-wise Purchase' },
    repItemTitle: '📦 Item-wise Sales & Purchase Report',
    repBrandTitle: '🏷️ Brand-wise Sales & Purchase Report',
    repClientTitle: '👥 Client-wise Sales Report',
    repSupplierTitle: '🏭 Supplier-wise Purchase Report',
    repDateTitle: '📆 Date-wise Sales, Purchase & Cash Summary',
    clTitle: '📒 Client Ledger',
    slTitle: '📙 Supplier Ledger',
    elTitle: '👷 Employee Ledger (Salary & Due History)',
    alTitle: '🏦 Cash / bKash / Nagad / Rocket / Bank Ledgers',
    plTitle: '👤 Personal Ledger (Read-Only Statement)',
    dcTitle: '📅 Day Cash Statement',
    tabTitles: {
      'tab-sales': '🛒 Sales & Returns',
      'tab-purchase': '🚚 Purchase & Returns',
      'tab-po': '📋 Purchase Orders (PO)',
      'tab-receipt': '🧾 Client Receipts & Supplier Payments',
      'tab-ie': '💰 Extra Income & Daily Expenses',
      'tab-stock': '📦 Stock & Medicine List',
      'tab-employees': '👥 Employees, Documents & Auto Salary',
      'tab-parties': '🤝 Clients & Suppliers',
      'tab-personal-account': '👤 Owner Personal Account',
      'tab-settings': '⚙️ Shop Info, Users, Password & Backup'
    },
    mobMenu: '☰ Menu',
    dashCards: [
      "Today's Sales", "Today's Net Profit", "Today's Expense", "Today's Purchase",
      'Cash in Hand', 'bKash', 'Nagad', 'Rocket', 'Bank',
      'Total Stock Amount', 'Total Client Due', 'Supplier Due',
      'Low Stock Qty (<20)', 'Expiring Qty (<30d)'
    ]
  },
  bn: {
    toggleBtn: '🌐 EN',
    navDashboard: '📊 ড্যাশবোর্ড',
    navRx: '🩺 প্রেসক্রিপশন (Rx)',
    navSales: '🛒 বিক্রয় ও রিটার্ন',
    navPurchase: '🚚 ক্রয় ও রিটার্ন',
    navPo: '📋 ক্রয় অর্ডার (PO)',
    navReceipt: '🧾 রিসিপ্ট ও পেমেন্ট',
    navIe: '💰 আয় ও ব্যয়',
    navStock: '📦 স্টক ও ওষুধ',
    navEmployees: '👥 কর্মচারী ও বেতন',
    navParties: '🤝 ক্লায়েন্ট / সাপ্লায়ার',
    navPersonalAcc: '👤 ব্যক্তিগত হিসাব',
    navReports: '📊 রিপোর্টস',
    navUserWork: '👥 ইউজার কাজের রিপোর্ট',
    navSettings: '⚙️ সেটিংস ও ইউজার',
    navDrive: '☁️ গুগল ড্রাইভ ব্যাকআপ',
    navLicense: '🔑 লাইসেন্স ও রিনিউ',
    sepVouchers: 'লেনদেন',
    sepMaster: 'স্টক ও হিসাব',
    sepSystem: 'সিস্টেম',
    actTitle: '🔑 সফটওয়্যার লাইসেন্স অ্যাক্টিভেশন',
    actSub: 'সফটওয়্যার চালু করতে অনুমোদিত User Limit সহ License Key দিন।',
    actMidLbl: 'আপনার Machine ID (ভেন্ডরকে এই ID দিন):',
    actCopyBtn: '📋 ID কপি',
    actKeyLbl: 'License Key পেস্ট করুন:',
    actKeyPh: 'Keygen থেকে পাওয়া License Key এখানে দিন...',
    actSubmitBtn: '✅ সফটওয়্যার চালু করুন',
    loginUserPh: 'ইউজারনেম',
    loginPassPh: 'পাসওয়ার্ড',
    loginBtn: '🔐 লগইন করুন',
    logoutBtn: '🔒 লগআউট',
    renewBtn: '🔄 রিনিউ / কী',
    dashTitle: 'ব্যবসায়িক ড্যাশবোর্ড',
    dashRefresh: '↻ রিফ্রেশ',
    dashSale: '+ নতুন বিক্রয়',
    dashRx: '🩺 নতুন প্রেসক্রিপশন',
    dashPur: '+ নতুন ক্রয়',
    dashPo: '📋 ক্রয় অর্ডার',
    dashRc: '+ জমা (রিসিপ্ট)',
    dashSp: '+ পেমেন্ট',
    repMainTitle: '📊 সকল রিপোর্ট ও লেজার',
    subRepSales: '🛒 বিক্রয় রিপোর্ট',
    subRepPurchase: '🚚 ক্রয় রিপোর্ট',
    subRepItem: '📦 আইটেম অনুযায়ী ক্রয়/বিক্রয়',
    subRepBrand: '🏷️ ব্র্যান্ড অনুযায়ী ক্রয়/বিক্রয়',
    subRepClient: '👥 ক্লায়েন্ট অনুযায়ী বিক্রয়',
    subRepSupplier: '🏭 সাপ্লায়ার অনুযায়ী ক্রয়',
    subRepDate: '📆 তারিখ অনুযায়ী সারসংক্ষেপ',
    subCl: '📒 ক্লায়েন্ট লেজার',
    subSl: '📙 সাপ্লায়ার লেজার',
    subEl: '👷 কর্মচারী লেজার',
    subAl: '🏦 অ্যাকাউন্ট লেজার',
    subPl: '👤 ব্যক্তিগত লেজার',
    subDc: '📅 দৈনিক ক্যাশ স্টেটমেন্ট',
    repSalesTitle: '🛒 বিক্রয় রিপোর্ট (তারিখ / আইটেম / ব্র্যান্ড / ক্লায়েন্ট)',
    repPurchaseTitle: '🚚 ক্রয় রিপোর্ট (তারিখ / আইটেম / ব্র্যান্ড / সাপ্লায়ার)',
    rsViews: { date: '📆 তারিখ অনুযায়ী বিক্রয়', item: '📦 আইটেম অনুযায়ী বিক্রয়', brand: '🏷️ ব্র্যান্ড অনুযায়ী বিক্রয়', client: '👥 ক্লায়েন্ট অনুযায়ী বিক্রয়' },
    rpViews: { date: '📆 তারিখ অনুযায়ী ক্রয়', item: '📦 আইটেম অনুযায়ী ক্রয়', brand: '🏷️ ব্র্যান্ড অনুযায়ী ক্রয়', supplier: '🏭 সাপ্লায়ার অনুযায়ী ক্রয়' },
    repItemTitle: '📦 আইটেম অনুযায়ী বিক্রয় ও ক্রয় রিপোর্ট',
    repBrandTitle: '🏷️ ব্র্যান্ড অনুযায়ী বিক্রয় ও ক্রয় রিপোর্ট',
    repClientTitle: '👥 ক্লায়েন্ট অনুযায়ী বিক্রয় রিপোর্ট',
    repSupplierTitle: '🏭 সাপ্লায়ার অনুযায়ী ক্রয় রিপোর্ট',
    repDateTitle: '📆 তারিখ অনুযায়ী বিক্রয়, ক্রয় ও ক্যাশ বিবরণী',
    clTitle: '📒 ক্লায়েন্ট লেজার',
    slTitle: '📙 সাপ্লায়ার লেজার',
    elTitle: '👷 কর্মচারী লেজার (বেতন ও বকেয়া)',
    alTitle: '🏦 ক্যাশ / বিকাশ / নগদ / রকেট / ব্যাংক লেজার',
    plTitle: '👤 ব্যক্তিগত লেজার (বিবরণী)',
    dcTitle: '📅 দৈনিক ক্যাশ স্টেটমেন্ট',
    tabTitles: {
      'tab-sales': '🛒 বিক্রয় ও বিক্রয় রিটার্ন',
      'tab-purchase': '🚚 ক্রয় ও ক্রয় রিটার্ন',
      'tab-po': '📋 ক্রয় অর্ডার (PO)',
      'tab-receipt': '🧾 ক্লায়েন্ট রিসিপ্ট ও সাপ্লায়ার পেমেন্ট',
      'tab-ie': '💰 অতিরিক্ত আয় ও দৈনিক ব্যয়',
      'tab-stock': '📦 স্টক ও ওষুধের তালিকা',
      'tab-employees': '👥 কর্মচারী, ডকুমেন্ট ও অটো বেতন',
      'tab-parties': '🤝 ক্লায়েন্ট ও সাপ্লায়ার তালিকা',
      'tab-personal-account': '👤 মালিকের ব্যক্তিগত হিসাব',
      'tab-settings': '⚙️ শপ তথ্য, ইউজার, পাসওয়ার্ড ও ব্যাকআপ'
    },
    mobMenu: '☰ মেনু',
    dashCards: [
      'আজকের বিক্রয়', 'আজকের নিট লাভ', 'আজকের খরচ', 'আজকের ক্রয়',
      'নগদ ক্যাশ', 'বিকাশ', 'নগদ (Nagad)', 'রকেট', 'ব্যাংক',
      'মোট স্টক মূল্য', 'মোট ক্লায়েন্ট বাকি', 'সাপ্লায়ার বাকি',
      'কম স্টক (<২০)', 'মেয়াদ শেষ (<৩০ দিন)'
    ]
  }
};

function toggleLang() {
  CUR_LANG = CUR_LANG === 'en' ? 'bn' : 'en';
  try { localStorage.setItem('pc_lang', CUR_LANG); } catch {}
  applyLang();
}

function applyLang() {
  const L = LANG_MAP[CUR_LANG] || LANG_MAP.en;
  document.documentElement.lang = CUR_LANG === 'bn' ? 'bn' : 'en';
  document.querySelectorAll('.lang-toggle-btn').forEach(b => { b.innerText = L.toggleBtn; });

  const setTxt = (id, txt) => { if ($(id)) $(id).innerText = txt; };
  setTxt('act-title', L.actTitle);
  setTxt('act-sub', L.actSub);
  setTxt('act-mid-lbl', L.actMidLbl);
  setTxt('act-copy-btn', L.actCopyBtn);
  setTxt('act-key-lbl', L.actKeyLbl);
  if ($('license-input')) $('license-input').placeholder = L.actKeyPh;
  setTxt('act-submit-btn', L.actSubmitBtn);
  if ($('login-user')) $('login-user').placeholder = L.loginUserPh;
  if ($('login-pass')) $('login-pass').placeholder = L.loginPassPh;
  setTxt('login-submit-btn', L.loginBtn);

  setTxt('nav-dashboard', L.navDashboard);
  setTxt('nav-prescription', L.navRx);
  setTxt('nav-sales', L.navSales);
  setTxt('nav-purchase', L.navPurchase);
  setTxt('nav-po', L.navPo);
  setTxt('nav-receipt', L.navReceipt);
  setTxt('nav-ie', L.navIe);
  setTxt('nav-stock', L.navStock);
  setTxt('nav-employees', L.navEmployees);
  setTxt('nav-parties', L.navParties);
  setTxt('nav-personal-account', L.navPersonalAcc);
  setTxt('nav-reports', L.navReports);
  setTxt('nav-userwork', L.navUserWork);
  setTxt('nav-settings', L.navSettings);
  setTxt('nav-drive-backup', L.navDrive);
  setTxt('nav-license', L.navLicense);
  setTxt('sep-vouchers', L.sepVouchers);
  setTxt('sep-master', L.sepMaster);
  setTxt('sep-system', L.sepSystem);
  setTxt('sidebar-renew-btn', L.renewBtn);

  const dashH2 = document.querySelector('#tab-dashboard .hdr h2');
  if (dashH2) dashH2.innerText = L.dashTitle;
  setTxt('dash-refresh-btn', L.dashRefresh);
  setTxt('dash-sale-btn', L.dashSale);
  setTxt('dash-rx-btn', L.dashRx);
  setTxt('dash-pur-btn', L.dashPur);
  setTxt('dash-po-btn', L.dashPo);
  setTxt('dash-rc-btn', L.dashRc);
  setTxt('dash-sp-btn', L.dashSp);

  const dashCards = document.querySelectorAll('#tab-dashboard .scard h4');
  dashCards.forEach((h4, idx) => { if (L.dashCards[idx]) h4.innerText = L.dashCards[idx]; });

  setTxt('rep-main-title', L.repMainTitle);
  setTxt('sub-rep-sales-btn', L.subRepSales);
  setTxt('sub-rep-purchase-btn', L.subRepPurchase);
  setTxt('btn-go-rep-sales', L.subRepSales);
  setTxt('btn-go-rep-purchase', L.subRepPurchase);
  setTxt('sub-rep-item-btn', L.subRepItem);
  setTxt('sub-rep-brand-btn', L.subRepBrand);
  setTxt('sub-rep-client-btn', L.subRepClient);
  setTxt('sub-rep-supplier-btn', L.subRepSupplier);
  setTxt('sub-rep-date-btn', L.subRepDate);
  setTxt('sub-cl-btn', L.subCl);
  setTxt('sub-sl-btn', L.subSl);
  setTxt('sub-el-btn', L.subEl);
  setTxt('sub-al-btn', L.subAl);
  setTxt('sub-pl-btn', L.subPl);
  setTxt('sub-dc-btn', L.subDc);
  setTxt('rep-sales-title', L.repSalesTitle);
  setTxt('rep-purchase-title', L.repPurchaseTitle);
  Object.keys(L.rsViews || {}).forEach(k => setTxt('rs-view-' + k, L.rsViews[k]));
  Object.keys(L.rpViews || {}).forEach(k => setTxt('rp-view-' + k, L.rpViews[k]));
  setTxt('rep-item-title', L.repItemTitle);
  setTxt('rep-brand-title', L.repBrandTitle);
  setTxt('rep-client-title', L.repClientTitle);
  setTxt('rep-supplier-title', L.repSupplierTitle);
  setTxt('rep-date-title', L.repDateTitle);

  const setSelTxt = (sel, txt) => { const el = document.querySelector(sel); if (el) el.innerText = txt; };
  setSelTxt('#panel-cl .hdr h3', L.clTitle);
  setSelTxt('#panel-sl .hdr h3', L.slTitle);
  setSelTxt('#panel-el .hdr h3', L.elTitle);
  setSelTxt('#panel-al .hdr h3', L.alTitle);
  setSelTxt('#panel-pl .hdr h3', L.plTitle);
  setSelTxt('#panel-dc .hdr h3', L.dcTitle);
  Object.keys(L.tabTitles).forEach(tid => {
    setSelTxt('#' + tid + ' .hdr h2', L.tabTitles[tid]);
  });

  if (ACTIVE_TAB === 'reports') {
    if (ACTIVE_SUBTAB.reports === 'rep-sales') rRepSales();
    else if (ACTIVE_SUBTAB.reports === 'rep-purchase') rRepPurchase();
  }

  const mobMenuBtn = document.querySelector('#mob-topbar button');
  if (mobMenuBtn) mobMenuBtn.innerText = L.mobMenu;
  const sideLogoutBtn = document.querySelector('.sidebar .lic button.btn-d');
  if (sideLogoutBtn) sideLogoutBtn.innerText = L.logoutBtn;
}

init();