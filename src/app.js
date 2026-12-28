// Personal Dashboard - COMPLETE SOLUTION: Premium UI + Working Family Tree + Self Management
window.dashboardAuth = window.dashboardAuth || { isLoggedIn: false, currentUser: null, token: null };
// ─── View helpers ───────────────────────────────────────────────────────
// Formatting is part of the product: en-IN grouping, "13 Nov 2026" dates,
// masked numbers, signed ₹ with a true minus. Every list, sheet and tile uses these.
const DEBUG = (() => { try { return localStorage.getItem('debug') === '1'; } catch (e) { return false; } })();
const log = (...a) => { if (DEBUG) console.log(...a); };

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MINUS = '−';
const isBlank = (v) => v === null || v === undefined || v === '';
const toNum = (v) => (isBlank(v) || isNaN(Number(v))) ? null : Number(v);
const capital = (s) => isBlank(s) ? '' : String(s).charAt(0).toUpperCase() + String(s).slice(1);
const icon = (name, cls = '') => `<i data-lucide="${name}"${cls ? ` class="${cls}"` : ''}></i>`;
const initials = (name) => String(name || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase();
const sum = (rows, fn) => (rows || []).reduce((a, r) => a + (toNum(fn(r)) || 0), 0);
const safeJSON = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };

/** ₹ as HTML: digits lead, ₹ and paise recede. data-value carries the raw number for tests and agents. */
function money(v, { dec = 0, signed = false, compact = false } = {}) {
    const n = toNum(v);
    if (n === null) return '<span class="muted">—</span>';
    const abs = Math.abs(n);
    const sign = n < 0 ? MINUS : (signed && n > 0 ? '+' : '');
    const cls = signed ? (n > 0 ? ' money--pos' : n < 0 ? ' money--neg' : '') : '';
    let body;
    if (compact && abs >= 1e5) {
        const [div, unit] = abs >= 1e7 ? [1e7, ' Cr'] : [1e5, ' L'];
        const fd = abs / div >= 100 ? 0 : 2;
        body = (abs / div).toLocaleString('en-IN', { minimumFractionDigits: fd, maximumFractionDigits: fd }) + `<span class="money__dec">${unit}</span>`;
    } else {
        const [i, d] = abs.toLocaleString('en-IN', { minimumFractionDigits: dec, maximumFractionDigits: dec }).split('.');
        body = i + (d ? `<span class="money__dec">.${d}</span>` : '');
    }
    return `<span class="money${cls}" data-value="${n}"><span class="money__sym">${sign}₹</span>${body}</span>`;
}
const moneyText = (v, opts) => { const d = document.createElement('div'); d.innerHTML = money(v, opts); return d.textContent; };

function pct(v, { signed = false, dec = 2 } = {}) {
    const n = toNum(v);
    if (n === null) return '<span class="muted">—</span>';
    const s = (n < 0 ? MINUS : signed && n > 0 ? '+' : '') + Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + '%';
    return signed ? `<span class="${n > 0 ? 'pos' : n < 0 ? 'neg' : ''}">${s}</span>` : s;
}

const parseDate = (v) => {
    if (isBlank(v)) return null;
    const d = v instanceof Date ? v : new Date(/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? `${v}T00:00:00` : v);
    return isNaN(d) ? null : d;
};
function fmtDate(v, { time = false, year = 'auto' } = {}) {
    const d = parseDate(v);
    if (!d) return '';
    const opts = { day: 'numeric', month: 'short' };
    if (year === 'always' || (year === 'auto' && d.getFullYear() !== new Date().getFullYear())) opts.year = 'numeric';
    let s = d.toLocaleDateString('en-IN', opts);
    if (time) s += ', ' + d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }).toLowerCase();
    return s;
}
function daysFromToday(v) {
    const d = parseDate(v);
    if (!d) return null;
    const a = new Date(); a.setHours(0, 0, 0, 0);
    const b = new Date(d); b.setHours(0, 0, 0, 0);
    return Math.round((b - a) / 864e5);
}
function relDay(v) {
    const n = daysFromToday(v);
    if (n === null) return '';
    if (n === 0) return 'Today';
    if (n === 1) return 'Tomorrow';
    if (n === -1) return 'Yesterday';
    if (n < 0) return `${-n}d late`;
    if (n < 7) return parseDate(v).toLocaleDateString('en-IN', { weekday: 'short' });
    return fmtDate(v);
}
function timeAgo(v) {
    const d = parseDate(v);
    if (!d) return '';
    const s = (Date.now() - d) / 1000;
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)}m ago`;
    if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
    if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
    return fmtDate(v);
}
const monthsBetween = (a, b) => (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
function nextDayOfMonth(day) {
    const t = new Date(); t.setHours(0, 0, 0, 0);
    const d = new Date(t.getFullYear(), t.getMonth(), Math.min(Number(day), 28));
    if (d < t) d.setMonth(d.getMonth() + 1);
    return d;
}
const last4 = (v) => String(v ?? '').replace(/[^0-9A-Za-z]/g, '').slice(-4);
const masked = (v) => isBlank(v) ? '' : `<span aria-hidden="true">••••</span><span class="sr-only">ending</span> ${esc(last4(v))}`;
function ageOf(dob) {
    const d = parseDate(dob);
    if (!d) return null;
    const t = new Date();
    let a = t.getFullYear() - d.getFullYear();
    if (t < new Date(t.getFullYear(), d.getMonth(), d.getDate())) a--;
    return a;
}
const kpi = (label, value, delta = '', go = '', ico = '') =>
    `<${go ? `button type="button" data-go="${go}"` : 'div'} class="kpi"><div class="kpi-head">${ico}<span class="kpi-label">${label}</span></div><div class="kpi-value">${value}</div>${delta ? `<div class="kpi-delta">${delta}</div>` : ''}</${go ? 'button' : 'div'}>`;

// How a field renders, inferred from its name and type.
const SECRET_FIELDS = new Set(['password', 'cvv', 'pin', 'secret_notes']);
const MASKED_FIELDS = new Set(['card_number', 'card_no', 'account_number', 'aadhar', 'pan_number', 'bank_account']);
const ID_FIELDS = new Set(['ifsc_code', 'gst_number', 'policy_number', 'registration_number', 'branch_code', 'serial_no', 'login_id', 'user_id_bank', 'customer_id']);
const PERSON_FIELDS = new Set(['family_member_id', 'father_id', 'mother_id']);
const INT_FIELDS = new Set(['rooms_count', 'equity_shares', 'quantity', 'employee_count', 'loan_term_years', 'loan_term_months', 'premium_paying_term', 'loan_tenure_years', 'repeat_interval', 'related_record_id', 'bill_generation_date', 'payment_due_date']);
const STATUS_BAD = new Set(['lapsed', 'overdue', 'expired', 'blocked', 'lost', 'stolen', 'high']);
const STATUS_DONE = new Set(['closed', 'matured', 'surrendered', 'sold', 'completed', 'cancelled', 'low', 'not applicable']);

function fieldFormat(field) {
    const n = field.name;
    if (SECRET_FIELDS.has(n)) return 'secret';
    if (MASKED_FIELDS.has(n)) return 'masked';
    if (PERSON_FIELDS.has(n)) return 'person';
    if (ID_FIELDS.has(n)) return 'id';
    if (field.type === 'date') return 'date';
    if (field.type === 'datetime-local') return 'datetime';
    if (field.type === 'file') return 'file';
    if (n === 'total_area') return 'area';
    if (/percent|rate/.test(n)) return 'pct';
    if (INT_FIELDS.has(n)) return 'int';
    if (field.type === 'number') return 'money';
    if (/status$|^priority$|^condition$/.test(n)) return 'status';
    if (/^(is_|has_)|^loan_on_property$/.test(n)) return 'bool';
    if (field.type === 'textarea') return 'text-block';
    return 'text';
}
const STATUS_GOOD = new Set(['active', 'paid', 'registered', 'done', 'excellent', 'good']);
const STATUS_WAIT = new Set(['pending', 'medium', 'fair', 'hold', 'not registered']);
function statusHtml(v) {
    if (isBlank(v)) return '<span class="muted">—</span>';
    const k = String(v).toLowerCase();
    const c = STATUS_BAD.has(k) ? 'rose' : STATUS_GOOD.has(k) ? 'green' : STATUS_WAIT.has(k) ? 'amber' : 'slate';
    return `<span class="tag c-${c}">${esc(capital(v))}</span>`;
}

const GLOBAL_LABELS = {
    family_member_id: 'Who', email: 'Email', phone: 'Phone', notes: 'Notes', status: 'Status', category: 'Category',
    remarks: 'Remarks', other_documents: 'Documents', occupation: 'Occupation', address: 'Address', gender: 'Gender',
    relationship: 'Relationship', date_of_birth: 'Born', ifsc_code: 'IFSC', blood_group: 'Blood group', designation: 'Designation',
    state: 'State', brand: 'Brand', model: 'Model', location: 'Location', condition: 'Condition', industry: 'Industry',
    website: 'Website', branch: 'Branch', branch_code: 'Branch code', description: 'Description', narration: 'Narration',
};

// Identity colours: small tinted icon chips give each section a face without colouring text.
const chip = (inner, color = 'slate', { round = false, text = false } = {}) =>
    `<span class="chip c-${color}${round ? ' chip-round' : ''}${text ? ' chip-text' : ''}" aria-hidden="true">${inner}</span>`;
const chipIcon = (name, color) => chip(icon(name), color);
/** A saved link as a safe web address (http/https only, "hdfcbank.com" becomes https://hdfcbank.com), and its host for display. */
const safeLink = (v) => {
    const s = String(v ?? '').trim();
    if (!s) return '';
    try { const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch (e) { return ''; }
};
const linkHost = (v) => { const h = safeLink(v); return h ? new URL(h).host.replace(/^www\./, '') : ''; };
const LOGIN_ICON = { Bank: 'landmark', Card: 'credit-card', 'Demat / Broker': 'trending-up', Insurance: 'shield', Email: 'mail', Government: 'building-2', 'Tax / GST': 'receipt', Utility: 'plug', Shopping: 'shopping-bag', Work: 'briefcase' };
const chipText = (t, color, round = false) => chip(esc(String(t || '?').replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || '?'), color, { round, text: true });
const genHue = (rel) => {
    const k = String(rel || '').toLowerCase();
    if (['grandfather', 'grandmother'].includes(k)) return 'slate';
    if (['father', 'mother'].includes(k)) return 'violet';
    if (['self', 'spouse', 'brother', 'sister'].includes(k)) return 'blue';
    if (['son', 'daughter'].includes(k)) return 'green';
    return 'amber';
};

/* Leading chip for each row (and the sheet header) per table. */
const LEAD = {
    properties: (r) => chipIcon({ Residential: 'house', Commercial: 'building-2', Agricultural: 'sprout', Industrial: 'factory' }[r.property_type] || 'building', 'green'),
    assets: (r) => chipIcon({ Vehicle: 'car', Jewelry: 'gem', Electronics: 'laptop', Furniture: 'sofa', Appliance: 'refrigerator' }[r.asset_type] || 'package', 'amber'),
    banking_details: (r) => chipText(initials(r.bank_name || r.name), 'teal'),
    cards: (r) => chipIcon('credit-card', r.card_type === 'Credit' ? 'violet' : 'teal'),
    logins: (r) => chipIcon(LOGIN_ICON[r.category] || 'key-round', 'violet'),
    stocks: (r) => chipText(r.stock_name || r.name, 'blue'),
    shareholdings: (r) => chipText(initials(r.company_name), 'orange'),
    loans: (r) => chipIcon({ Home: 'house', Vehicle: 'car', Education: 'graduation-cap', Property: 'building' }[r.loan_type] || 'hand-coins', 'rose'),
    policies: (r) => chipIcon({ Life: 'heart-pulse', Health: 'stethoscope', Medical: 'stethoscope', 'Critical Illness': 'stethoscope', Car: 'car', Bike: 'bike', Home: 'house', Travel: 'plane' }[r.insurance_type] || 'shield', 'violet'),
    income_sheet: (r) => r.transaction_type === 'Debit' ? chipIcon('arrow-up-right', 'slate') : chipIcon('arrow-down-left', 'green'),
    reminders: (r) => {
        const done = ['Completed', 'Cancelled'].includes(r.status);
        return chipIcon(done ? 'check' : 'bell', done ? 'slate' : daysFromToday(r.reminder_date) < 0 ? 'rose' : 'amber');
    },
    family_members: (r) => chip(esc(initials(r.name)), genHue(r.relationship), { round: true, text: true }),
    personal_info: (r) => chip(esc(initials(r.name)), 'blue', { round: true, text: true }),
};

/* ─── Cashflow rules ───────────────────────────────────────────────────
   Most bank movement is neither income nor spending (company loans, family, own accounts), so every figure goes through
   these groups. `review` is whatever has no usable category yet; it is shown on its own and never counted. */
const CASH_GROUPS = {
    income: ['Income', ['Salary', 'Business Income', 'Rental Income', 'Investment Returns', 'Commission', 'Other Income']],
    spending: ['Spending', ['Housing', 'Food', 'Transportation', 'Travel', 'Utilities', 'Healthcare', 'Education', 'Entertainment', 'Shopping', 'Personal Care', 'Insurance', 'Loan EMI', 'Loan Interest', 'Card Bills', 'Taxes', 'Cash', 'Other Expense']],
    moved: ['Money moved', ['Companies', 'People', 'Family', 'Own Accounts', 'Investments', 'Property', 'Fixed Deposits', 'Bank Loans', 'Business Expense', 'Savings']],
    review: ['Review', ['Unclassified']],
};
const CASH_GROUP_OF = new Map(Object.entries(CASH_GROUPS).flatMap(([g, [, cats]]) => cats.map(c => [c.toLowerCase(), g])));
const NOTE_KEYS = new Set(['Account', 'Card', 'Ledger', 'For', 'Statement', 'Balance', 'Ref']);

/** An entry's origin, read from its `Key: value` note lines; lines without a known key stay as plain notes. */
function parseNotes(notes) {
    const keys = {}, rest = [];
    for (const line of String(notes ?? '').split(/\r?\n/)) {
        const m = /^([A-Z][a-z]+): (.*)$/.exec(line);
        if (m && NOTE_KEYS.has(m[1]) && !(m[1] in keys)) keys[m[1]] = m[2].trim(); else rest.push(line);
    }
    return { keys, rest: rest.join('\n').trim() };
}

/** A line imported from a bank or card statement. What the bank printed can't be changed or deleted, only the category, which is ours. */
const isStatement = (table, r) => table === 'income_sheet' && /^Ref: cf-/m.test(r?.notes || '');

/** Everything the cashflow needs to know about a row, worked out once per row. */
const _cash = new WeakMap();
function cashOf(r) {
    let c = _cash.get(r);
    if (c) return c;
    const { keys } = parseNotes(r.notes);
    const day = String(r.entry_date ?? '').slice(0, 10);
    const [y, m] = /^\d{4}-\d{2}/.test(day) ? day.split('-').map(Number) : [0, 0];
    const amount = Math.abs(toNum(r.amount) || 0);
    const credit = r.transaction_type === 'Credit';
    const category = String(r.category ?? '').trim();
    const group = CASH_GROUP_OF.get(category.toLowerCase()) || 'review';
    c = {
        card: !!keys.Card, where: keys.Card || keys.Account || '', owner: keys.For || '', balance: toNum(keys.Balance), after: null,
        name: String(r.narration ?? '').trim() || 'No name',
        day, month: y * 12 + m - 1, fy: m >= 4 ? y : y - 1, dated: y > 0,
        amount, inn: credit ? amount : 0, out: credit ? 0 : amount, group, category: group === 'review' ? 'Unclassified' : category,
        income: group === 'income' ? (credit ? amount : -amount) : 0,
        spending: group === 'spending' ? (credit ? -amount : amount) : 0,
    };
    _cash.set(r, c);
    return c;
}
const NO_ACCOUNT = 'No account';
const NO_CASH_FILTER = { bucket: null, cat: null, flow: null, owner: null };
/** Entries above this get their own box over the list. */
const CASH_BIG = 50000;
/** Short bank names, the way the statement accounts are named ("SBI 1234", "Amex 56789"). */
const BANK_SHORT = [[/state bank/i, 'SBI'], [/american express|^amex/i, 'Amex'], [/^indus ?(ind|bank)/i, 'IndusInd'], [/indian overseas/i, 'IOB'], [/^kotak/i, 'Kotak'], [/^yes\b/i, 'Yes Bank'], [/punjab national/i, 'PNB'], [/bank of baroda/i, 'BoB']];
const bankShort = (v) => { const s = String(v ?? '').trim(); const hit = BANK_SHORT.find(([re]) => re.test(s)); return hit ? hit[1] : s.replace(/\s+bank(\s+(ltd\.?|limited))?$/i, '') || s; };
const cashOwner = (c) => ['Personal', 'Company', 'Common'].includes(c.owner) ? c.owner : 'Others';
const cashHue = (name) => ['teal', 'blue', 'violet', 'amber', 'rose', 'green', 'orange'][[...name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 0) % 7];
/** A flow filter is `inn|` or `out|` for everything one way, or `out|some name` for one name. */
const cashFlowKey = (flow) => { const at = String(flow || '').indexOf('|'); return at < 0 ? {} : { side: flow.slice(0, at), id: flow.slice(at + 1) }; };
const monthName = (i, opts = { month: 'short', year: 'numeric' }) => new Date(Math.floor(i / 12), i % 12, 1).toLocaleDateString('en-IN', opts);
const fyName = (y) => `FY ${y}–${String((y + 1) % 100).padStart(2, '0')}`;

/* Income and spending of the latest month with bank entries. */
const latestMonth = (rows) => {
    const bank = rows.map(cashOf).filter(c => c.dated && !c.card);
    if (!bank.length) return null;
    const last = bank.reduce((a, c) => Math.max(a, c.month), 0);
    const m = bank.filter(c => c.month === last);
    return { label: monthName(last, { month: 'long' }), income: sum(m, c => c.income), spending: sum(m, c => c.spending) };
};
/* The money headline above each table: [label, value, delta?][]. Cashflow has its own page (renderCashflow). */
const isYes = (v) => v === true || /^(yes|true)$/i.test(String(v ?? ''));
const SUMMARY = {
    properties: (rows) => [['Total value', money(sum(rows, r => r.property_value), { compact: true })], ['On loan', money(sum(rows.filter(r => isYes(r.loan_on_property)), r => r.loan_amount), { compact: true })], ['Rent / mo', money(sum(rows, r => r.monthly_rent))]],
    assets: (rows) => [['Value', money(sum(rows, r => toNum(r.current_value) ?? toNum(r.purchase_price)), { compact: true })], ['Bought for', money(sum(rows, r => r.purchase_price), { compact: true })], ['Under warranty', rows.filter(r => (daysFromToday(r.warranty_expiry_date) ?? -1) >= 0).length]],
    banking_details: (rows) => [['Savings', rows.filter(r => r.account_type === 'Savings').length], ['Current', rows.filter(r => r.account_type === 'Current').length], ['Deposits', rows.filter(r => /deposit/i.test(r.account_type || '')).length]],
    cards: (rows) => [['Credit', rows.filter(r => r.card_type === 'Credit').length], ['Debit', rows.filter(r => r.card_type === 'Debit').length], ['Expiring in 90 days', rows.filter(r => { const n = daysFromToday(r.expiry_date); return n !== null && n >= 0 && n <= 90; }).length]],
    logins: (rows) => [['Saved', rows.length], ['Banks', rows.filter(r => r.category === 'Bank').length], ['No password yet', rows.filter(r => !r._secret?.includes('password')).length]],
    loans: (rows, a) => {
        const act = rows.filter(r => ['Active', 'Overdue'].includes(r.loan_status));
        return [['Outstanding', money(act.reduce((t, l) => t + a.loanOutstanding(l), 0), { compact: true })], ['EMIs / mo', money(sum(act, l => l.emi_amount))], ['Active', act.length]];
    },
    policies: (rows) => {
        const act = rows.filter(p => (p.policy_status || 'Active') === 'Active');
        const perYear = { Monthly: 12, Quarterly: 4, 'Half-yearly': 2, Annual: 1 };
        return [['Life cover', money(sum(act, p => p.death_sum_assured), { compact: true })], ['Health cover', money(sum(act.filter(p => ['Health', 'Medical', 'Critical Illness'].includes(p.insurance_type)), p => p.sum_insured), { compact: true })], ['Premiums / yr', money(sum(act, p => (toNum(p.premium_amount) || 0) * (perYear[p.premium_mode] || 1)))]];
    },
    shareholdings: (rows, a) => {
        const cos = a.groupCompanies(rows);
        const top = [...cos].sort((x, y) => y.stake - x.stake)[0];
        const selfIds = new Set((a._familyMembers || []).filter(m => (m.relationship || '').toLowerCase() === 'self').map(m => String(m.id)));
        return [['Unlisted holdings', money(sum(rows, r => r.current_value), { compact: true })], ['Companies', cos.length],
            ['Largest stake', top ? pct(top.stake, { dec: top.stake % 1 ? 1 : 0 }) : '—', top ? esc(top.name) : ''],
            ['Yours', money(sum(rows.filter(r => selfIds.has(String(r.family_member_id))), r => r.current_value), { compact: true })]];
    },
    reminders: (rows) => {
        const pend = rows.filter(r => ['Pending', 'Active'].includes(r.status));
        const n = (r) => daysFromToday(r.reminder_date);
        return [['Overdue', pend.filter(r => n(r) < 0).length], ['This week', pend.filter(r => n(r) >= 0 && n(r) <= 7).length], ['Done', rows.filter(r => r.status === 'Completed').length]];
    },
};

/* How each table looks — list columns (`f` field, `label`, `p` priority: 3 hides ≤1100px, 2 hides ≤640px,
   `rel` relative date, or computed `value`/`render`), detail/form `groups` ([title, fields, { when: [field, value] }]),
   sheet `facts` and labels. Fields not named in `groups` still appear under "More". One place to change a table's UI. */
const VIEW = {
    personal_info: {
        noun: 'profile',
        labels: { name: 'Name', is_self: 'This is me', aadhar: 'Aadhaar', father_name: 'Father', mother_name: 'Mother', current_address: 'Current address', permanent_address: 'Permanent address' },
        list: ['name', 'phone', { f: 'email', p: 3 }, { f: 'blood_group', p: 2 }, { f: 'date_of_birth', p: 2 }],
        groups: [['Identity', ['name', 'gender', 'date_of_birth', 'blood_group', 'designation', 'is_self']], ['Parents', ['father_name', 'mother_name']], ['Contact', ['phone', 'email', 'current_address', 'permanent_address']], ['IDs', ['aadhar']]],
    },
    family_members: {
        noun: 'member',
        labels: { name: 'Name', is_alive: 'Alive', father_id: 'Father', mother_id: 'Mother' },
        list: ['name', 'relationship', { f: 'date_of_birth', p: 2 }, { f: 'phone', p: 3 }, { f: 'occupation', p: 3 }],
        groups: [['Basics', ['name', 'relationship', 'gender', 'date_of_birth', 'is_alive', 'occupation']], ['Parents', ['father_id', 'mother_id']], ['Contact', ['phone', 'email', 'address']]],
    },
    properties: {
        noun: 'property',
        labels: { name: 'Name', property_type: 'Type', property_address: 'Address', property_value: 'Value', owner_user: 'Owner', property_holder_name: 'Holder', total_area: 'Area', rooms_count: 'Rooms', registration_fees: 'Registration fees', payment_type: 'Paid by', amount: 'Amount paid', loan_on_property: 'Loan on it', income_from_property: 'Rental income', loan_from_bank: 'Lender', loan_amount: 'Loan', loan_tenure_years: 'Tenure (years)', emi_amount: 'EMI', loan_start_date: 'Loan start', loan_end_date: 'Loan end', loan_status: 'Loan status', tenant_name: 'Tenant', rent_agreement_start_date: 'Lease start', rent_agreement_end_date: 'Lease end', monthly_rent: 'Rent / mo', monthly_maintenance: 'Maintenance / mo', remark: 'Remarks', registration_status: 'Registration' },
        list: ['name', 'property_type', { f: 'state', p: 3 }, { f: 'family_member_id', p: 3 }, 'property_value'],
        facts: ['property_value', 'loan_amount', 'monthly_rent'],
        groups: [
            ['Basics', ['name', 'family_member_id', 'property_type', 'state', 'property_address', 'total_area', 'rooms_count']],
            ['Ownership', ['owner_user', 'property_holder_name', 'registration_status', 'mutation']],
            ['Purchase', ['property_value', 'registration_fees', 'payment_type', 'amount', 'loan_on_property']],
            ['Loan', ['loan_from_bank', 'loan_amount', 'loan_tenure_years', 'emi_amount', 'total_emi', 'total_emi_payment', 'loan_start_date', 'loan_end_date', 'loan_status'], { when: ['loan_on_property', 'Yes'] }],
            ['Rental', ['tenant_name', 'monthly_rent', 'rent_agreement_start_date', 'rent_agreement_end_date', 'monthly_maintenance', 'income_from_property', 'total_income'], { collapsed: true }],
            ['Notes', ['remark', 'other_documents']],
        ],
    },
    assets: {
        noun: 'asset',
        labels: { name: 'Name', asset_type: 'Type', asset_category: 'Category', current_value: 'Value', purchase_price: 'Price', purchase_date: 'Bought', serial_no: 'Serial no.', owner_user: 'Owner', has_insurance: 'Insured', has_warranty: 'Under warranty', warranty_expiry_date: 'Warranty until', insurance_expiry_date: 'Insured until', insurance_provider: 'Insurer' },
        list: ['name', 'asset_type', { f: 'brand', p: 3 }, { f: 'family_member_id', p: 3 }, 'current_value', { f: 'warranty_expiry_date', label: 'Warranty', rel: true, p: 2 }],
        facts: ['current_value', 'purchase_price', 'warranty_expiry_date'],
        groups: [
            ['Basics', ['name', 'asset_type', 'asset_category', 'brand', 'model', 'family_member_id', 'owner_user']],
            ['Value', ['purchase_date', 'purchase_price', 'current_value', 'condition']],
            ['Where', ['location', 'serial_no', 'has_warranty', 'has_insurance']],
            ['Warranty', ['warranty_expiry_date'], { when: ['has_warranty', 'Yes'] }],
            ['Insurance', ['insurance_provider', 'insurance_expiry_date'], { when: ['has_insurance', 'Yes'] }],
            ['Notes', ['remarks', 'other_documents']],
        ],
    },
    banking_details: {
        noun: 'account',
        labels: { name: 'Name', bank_name: 'Bank', account_type: 'Type', account_number: 'Account no.', user_id_bank: 'Login ID', mail_id: 'Email', contact_no: 'Phone', card_type: 'Card', card_no: 'Card no.', card_expiry: 'Card expiry', account_holder: 'Holder' },
        list: ['name', 'bank_name', { f: 'account_type', p: 2 }, 'account_number', { f: 'family_member_id', p: 3 }],
        groups: [
            ['Account', ['name', 'bank_name', 'account_type', 'family_member_id', 'account_holder', 'account_number', 'ifsc_code', 'branch', 'branch_code']],
            ['Access', ['user_id_bank', 'password']],
            ['Contact', ['contact_no', 'mail_id']],
            ['Card', ['card_type', 'card_no', 'card_expiry']],
        ],
    },
    stocks: {
        noun: 'holding',
        title: (r) => r.stock_name || r.name,
        labels: { stock_name: 'Symbol', name: 'Name', quantity: 'Qty', at_price: 'Avg price', value: 'Manual price', investment_type: 'Type', entity_name: 'Entity', filter_name: 'Tag' },
        list: [
            { key: 'symbol', label: 'Symbol', primary: true, value: (r) => (r.stock_name || '').toLowerCase(), render: (r, a) => { const name = a.stockDisplayName(r); return `${esc(r.stock_name || name || '—')}${r.stock_name && name && name !== r.stock_name ? `<span class="cell-sub">${esc(name)}</span>` : ''}`; } },
            { key: 'shares', label: 'Qty', num: true, p: 2, value: (r) => toNum(r.quantity), render: (r) => isBlank(r.quantity) ? '<span class="muted">—</span>' : Number(r.quantity).toLocaleString('en-IN') },
            { key: 'price', label: 'Price', num: true, p: 2, value: (r, a) => a._stockCalc(r).price, render: (r, a) => { const c = a._stockCalc(r); return c.livePrice == null && c.manualPrice != null ? `<span class="muted" title="Manual price — no live quote">${money(c.price, { dec: 2 })}<span class="sr-only"> (manual)</span></span>` : money(c.price, { dec: 2 }); } },
            { key: 'pct', label: 'Day', num: true, p: 2, value: (r, a) => a._stockCalc(r).changePct, render: (r, a) => pct(a._stockCalc(r).changePct, { signed: true }) },
            { key: 'cv', label: 'Value', num: true, value: (r, a) => a._stockCalc(r).currentValue, render: (r, a) => money(a._stockCalc(r).currentValue) },
            { key: 'hv', label: 'Invested', num: true, p: 3, value: (r, a) => a._stockCalc(r).holdValue, render: (r, a) => money(a._stockCalc(r).holdValue) },
            { key: 'pnl', label: 'P&L', num: true, value: (r, a) => a._stockCalc(r).pnl, render: (r, a) => { const c = a._stockCalc(r); return money(c.pnl, { signed: true }) + (c.pnl != null && c.holdValue ? `<span class="pct-sub">${pct(c.pnl / c.holdValue * 100, { signed: true, dec: 1 })}</span>` : ''); } },
            { f: 'family_member_id', p: 3 },
        ],
        facts: [(r, a) => ['Value', money(a._stockCalc(r).currentValue)], (r, a) => ['P&L', money(a._stockCalc(r).pnl, { signed: true })], 'at_price'],
        groups: [['Holding', ['stock_name', 'name', 'family_member_id', 'quantity', 'at_price']], ['More', ['investment_type', 'status', 'value', 'entity_name', 'filter_name']]],
    },
    shareholdings: {
        noun: 'shareholding',
        title: (r) => r.company_name || r.holder_name,
        labels: { company_name: 'Company', holder_name: 'Holder', shareholding_percent: 'Stake', equity_shares: 'Shares', current_value: 'Value', entity_type: 'Entity', share_holding_certificate_status: 'Certificate', loan_amount: 'Loan', filter_name: 'Tag' },
        list: ['company_name', 'holder_name', { f: 'entity_type', p: 3 }, 'shareholding_percent', { f: 'equity_shares', p: 2 }, 'current_value'],
        facts: ['current_value', 'shareholding_percent', 'equity_shares'],
        badge: () => 'Unlisted',
        zeroIsBlank: ['equity_shares'],
        groups: [['Basics', ['company_name', 'holder_name', 'family_member_id', 'shareholding_percent', 'equity_shares', 'current_value']], ['More', ['entity_type', 'share_holding_certificate_status', 'loan_amount', 'remarks', 'filter_name']]],
    },
    loans: {
        noun: 'loan',
        labels: { name: 'Name', lender_name: 'Lender', borrower_name: 'Borrower', loan_type: 'Type', loan_amount: 'Amount', interest_rate: 'Rate', emi_amount: 'EMI', loan_status: 'Status', next_payment_date: 'Next EMI', loan_term_years: 'Term (years)', loan_term_months: 'Term (months)', loan_start_date: 'Start', loan_end_date: 'End', account_number: 'Account no.', bank_branch: 'Branch', contact_number: 'Phone', contact_person: 'Contact' },
        list: ['name', { f: 'lender_name', p: 2 }, 'loan_amount', { f: 'interest_rate', p: 2 }, 'emi_amount', { f: 'next_payment_date', rel: true, p: 2 }, { f: 'loan_status', p: 3 }],
        facts: [(r, a) => ['Outstanding', money(a.loanOutstanding(r))], 'emi_amount', 'interest_rate'],
        groups: [
            ['Basics', ['name', 'loan_type', 'lender_name', 'borrower_name', 'family_member_id', 'loan_status']],
            ['Terms', ['loan_amount', 'interest_rate', 'loan_term_years', 'loan_term_months', 'emi_amount', 'loan_start_date', 'loan_end_date', 'next_payment_date']],
            ['More', ['account_number', 'bank_branch', 'guarantor', 'contact_person', 'contact_number', 'email', 'collateral', 'purpose']],
            ['Notes', ['notes']],
        ],
    },
    policies: {
        noun: 'policy',
        labels: { name: 'Name', insurance_type: 'Type', service_provider: 'Insurer', policy_name: 'Plan', policy_number: 'Policy no.', insured_person_name: 'Insured', policy_status: 'Status', premium_amount: 'Premium', premium_mode: 'Paid', premium_paying_term: 'Paying term', total_premium_amount: 'Total premium', policy_start_date: 'Start', policy_last_payment_date: 'Last paid', date_of_maturity: 'Matures', maturity_status: 'Maturity', death_sum_assured: 'Life cover', sum_insured: 'Sum insured', bonus_or_additional: 'Bonus', nominees: 'Nominees', nominees_share_percent: 'Nominee share', relation_with_nominees: 'Nominee relation', login_id: 'Login ID', other_documents: 'Notes' },
        list: [
            'name', 'insurance_type', { f: 'service_provider', p: 3 },
            { key: 'cover', label: 'Cover', num: true, value: (r) => toNum(r.death_sum_assured) ?? toNum(r.sum_insured), render: (r) => money(toNum(r.death_sum_assured) ?? toNum(r.sum_insured)) },
            { key: 'premium', label: 'Premium', num: true, p: 2, value: (r) => toNum(r.premium_amount), render: (r) => isBlank(r.premium_amount) ? '<span class="muted">—</span>' : `${money(r.premium_amount)}${r.premium_mode && r.premium_mode !== 'Annual' ? `<span class="cell-sub">${esc(String(r.premium_mode).toLowerCase())}</span>` : ''}` },
            { f: 'date_of_maturity', p: 3 },
        ],
        facts: [(r) => ['Cover', money(toNum(r.death_sum_assured) ?? toNum(r.sum_insured))], 'premium_amount', 'date_of_maturity'],
        groups: [
            ['Basics', ['name', 'insurance_type', 'service_provider', 'policy_name', 'policy_number', 'family_member_id', 'insured_person_name', 'policy_status']],
            ['Premium', ['premium_amount', 'premium_mode', 'premium_paying_term', 'total_premium_amount', 'policy_start_date', 'policy_last_payment_date']],
            ['Cover', ['death_sum_assured', 'sum_insured', 'bonus_or_additional', 'date_of_maturity', 'maturity_status']],
            ['Nominees', ['nominees', 'relation_with_nominees', 'nominees_share_percent']],
            ['Access', ['login_id', 'password']],
            ['Notes', ['other_documents']],
        ],
    },
    income_sheet: {
        noun: 'entry',
        title: (r) => r.narration,
        labels: { entry_date: 'Date', transaction_type: 'In / out', amount: 'Amount' },
        list: [
            { f: 'entry_date', label: 'Date' }, { f: 'narration', primary: true },
            { f: 'category', p: 2, render: (r) => cashOf(r).group === 'review' ? `<span class="tag c-amber">${esc(r.category || 'Unclassified')}</span>` : esc(r.category) },
            { key: 'where', label: 'Account', p: 3, value: (r) => cashOf(r).where.toLowerCase() || null,
                render: (r) => { const c = cashOf(r); return c.where ? `${esc(c.where)}${c.owner ? `<span class="cell-sub">${esc(c.owner)}</span>` : ''}` : '<span class="muted">—</span>'; } },
            { key: 'amount', label: 'Amount', num: true, value: (r) => (r.transaction_type === 'Debit' ? -1 : 1) * (toNum(r.amount) || 0), render: (r) => r.transaction_type === 'Debit' ? money(-Math.abs(toNum(r.amount) || 0)) : money(Math.abs(toNum(r.amount) || 0), { signed: true }) },
            { key: 'balance', label: 'Balance', num: true, p: 2, value: (r) => cashOf(r).balance ?? cashOf(r).after, render: (r) => money(cashOf(r).balance ?? cashOf(r).after) },
            { f: 'family_member_id', p: 3 },
        ],
        groups: [['', ['entry_date', 'transaction_type', 'amount', 'narration', 'category', 'family_member_id', 'notes']]],
        // The note's origin lines read as fields of their own; `Ref` only matters to the importer.
        sheetRows: {
            category: (r) => [['Category', isStatement('income_sheet', r)
                ? `<select id="sheetCategory" class="input" aria-label="Category">${Object.values(CASH_GROUPS).map(([label, cats]) => `<optgroup label="${label}">${cats.map(c => `<option${c === cashOf(r).category ? ' selected' : ''}>${c}</option>`).join('')}</optgroup>`).join('')}</select>`
                : esc(r.category)]],
            notes: (r) => {
                const { keys, rest } = parseNotes(r.notes);
                return [...Object.entries(keys).filter(([k]) => k !== 'Ref').map(([k, v]) => [k, k === 'Balance' && toNum(v) !== null ? money(v, { dec: 2 }) : esc(v)]),
                    ...(rest ? [['Notes', esc(rest)]] : [])];
            },
        },
    },
    reminders: {
        noun: 'reminder',
        title: (r) => r.title,
        labels: { title: 'Title', reminder_date: 'When', reminder_type: 'Type', priority: 'Priority', repeat_type: 'Repeats', repeat_interval: 'Every', related_table: 'Related to', related_record_id: 'Record', files: 'Attachments' },
        list: ['title', { f: 'reminder_date', value: (r) => (['Completed', 'Cancelled'].includes(r.status) ? 1e13 : 0) + (parseDate(r.reminder_date)?.getTime() ?? 0), render: (r, a) => ['Completed', 'Cancelled'].includes(r.status) ? `${esc(fmtDate(r.reminder_date))} <span class="sr-only">(${esc(r.status.toLowerCase())})</span>` : a.formatValue({ name: 'reminder_date', type: 'datetime-local' }, r.reminder_date, r, { list: true, rel: true }) }, { f: 'reminder_type', p: 2 }, { f: 'priority', p: 2 }],
        groups: [['Basics', ['title', 'reminder_date', 'reminder_type', 'priority', 'repeat_type', 'repeat_interval']], ['More', ['description', 'status', 'related_table', 'related_record_id', 'files']]],
    },
    logins: {
        noun: 'login',
        lazySecrets: true,  // secrets aren't in the list data: fetched per entry on Show/Copy (/api/logins/:id/secrets)
        noFiles: true,      // attachments are stored unencrypted, so none here
        title: (r) => r.name,
        labels: { name: 'Site', category: 'Category', family_member_id: 'Whose', url: 'Link', login_id: 'Login ID', customer_id: 'Customer ID', password: 'Password', pin: 'PIN', registered_mobile: 'Mobile', registered_email: 'Email', secret_notes: 'Secret notes' },
        list: [
            { key: 'site', label: 'Site', primary: true, value: (r) => (r.name || '').toLowerCase(), render: (r) => `${esc(r.name || 'Login')}${linkHost(r.url) ? `<span class="cell-sub">${esc(linkHost(r.url))}</span>` : ''}` },
            'login_id',
            { key: 'pw', label: 'Password', value: (r) => (r._secret?.includes('password') ? 1 : 0), render: (r) => r._secret?.includes('password') ? '<span aria-hidden="true">••••••</span><span class="sr-only">saved</span>' : '<span class="muted">—</span>' },
            { f: 'category', p: 2 }, { f: 'family_member_id', p: 3 },
        ],
        groups: [['Login', ['name', 'category', 'family_member_id', 'url', 'login_id', 'customer_id', 'password', 'pin']], ['Recovery', ['registered_mobile', 'registered_email', 'secret_notes']]],
        sheetRows: { url: (r) => { const h = safeLink(r.url); return [['Link', h ? `<a href="${esc(h)}" target="_blank" rel="noopener noreferrer">${esc(linkHost(r.url))}</a>` : esc(r.url)]]; } },
    },
    cards: {
        noun: 'card',
        title: (r) => [r.bank_name, r.card_network].filter(Boolean).join(' ') || 'Card',
        labels: { card_type: 'Type', card_network: 'Network', bank_name: 'Bank', card_holder_name: 'Name on card', card_number: 'Number', expiry_date: 'Expires', cvv: 'CVV', daily_limit: 'Limit', bill_generation_date: 'Bill day', payment_due_date: 'Due day', files: 'Images' },
        list: [
            { key: 'card', label: 'Card', primary: true, value: (r) => (r.bank_name || '').toLowerCase(), render: (r) => `${esc(r.bank_name || 'Card')}${r.card_network ? `<span class="cell-sub">${esc(r.card_network)}</span>` : ''}` },
            { f: 'card_type', p: 2 }, 'card_number', { f: 'family_member_id', p: 3 },
            { f: 'expiry_date', render: (r) => { const d = parseDate(r.expiry_date); if (!d) return '<span class="muted">—</span>'; const n = daysFromToday(d); const s = `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getFullYear()).slice(2)}`; return n < 60 ? `<span class="${n < 0 ? 'neg' : 'warn'}">${s}</span>` : s; } },
            { f: 'payment_due_date', label: 'Due', p: 3, render: (r) => isBlank(r.payment_due_date) ? '<span class="muted">—</span>' : `${r.payment_due_date}${['th', 'st', 'nd', 'rd'][(r.payment_due_date % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][r.payment_due_date % 100] || 'th'}` },
        ],
        facts: ['expiry_date', 'payment_due_date', 'daily_limit'],
        groups: [['Card', ['family_member_id', 'bank_name', 'card_network', 'card_type', 'card_holder_name', 'card_number', 'expiry_date', 'status']], ['Billing', ['bill_generation_date', 'payment_due_date', 'daily_limit']], ['Access', ['cvv']], ['Notes', ['notes', 'files']]],
    },
};

class DataManager {
    constructor() {
        this.currentSection = 'dashboard';
        this.currentTable = null;
        this.editingRecord = null;
        this.currentPage = 1;
        this.recordsPerPage = 50;
        this.filteredData = [];
        this.tables = this.initializeTables();
        this.sampleData = this.getSampleData();
        this.confirmCallback = null;
        this.uploadedFiles = [];
        this.isEditMode = false;
        this.fileUploadInitialized = false;

        // API Configuration - must be set BEFORE loadActivityLog
        this.API_BASE_URL = (typeof window.API_BASE_URL !== 'undefined' && window.API_BASE_URL) ? window.API_BASE_URL : '';
        window.API_BASE_URL = this.API_BASE_URL;
        log('🔌 API Base URL:', this.API_BASE_URL);

        // Loading overlay management (prevents flicker with multiple API calls)
        this._loadingCount = 0;
        this._loadingShownAt = 0;
        this._loadingMinMs = 250;
        this._loadingHideTimer = null;

        this.activityLog = this.loadActivityLog();

        // Hook save function to update activity log
        const originalSaveData = this.saveData?.bind(this);
        if (originalSaveData) {
            this.saveData = (table, record) => {
                originalSaveData(table, record);
                this.logActivity(`${table} updated: ${record.name || ''}`);
                this.renderRecentActivity();
            };
        }



        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => this.init());
        } else {
            this.init();
        }
    }


    // Helper method for API requests to PostgreSQL
    async apiRequest(endpoint, method = 'GET', data = null, { showLoader = true, quiet = false } = {}) {
        const url = `${this.API_BASE_URL}${endpoint}`;
        const token = window.dashboardAuth?.token || '';
        const options = {
            method,
            headers: {
                'Content-Type': 'application/json',
                ...(token ? { 'Authorization': `Bearer ${token}` } : {})
            }
        };

        if (data) {
            options.body = JSON.stringify(data);
        }
        // Any write makes cached reads stale.
        if (method !== 'GET') { this._tableCache?.clear(); this._dashboardStatsCache = null; }

        if (showLoader) this.beginLoading('Loading');

        try {
            const response = await fetch(url, options);
            const rawText = await response.text();
            let result = {};
            if (rawText) {
                try {
                    result = JSON.parse(rawText);
                } catch (e) {
                    // Some middleware may return plain text.
                    result = { error: rawText };
                }
            }

            if (!response.ok) {
                const message = result.detail || result.error || response.statusText || 'API request failed';

                // If the token is missing/invalid or the session expired,
                // force a logout and send the user back to the login screen.
                if (response.status === 401 || response.status === 403) {
                    console.warn('Authentication error, logging out:', message);
                    if (typeof window.logout === 'function') {
                        window.logout();
                    } else {
                        if (window.dashboardAuth) {
                            window.dashboardAuth.isLoggedIn = false;
                            window.dashboardAuth.currentUser = null;
                            window.dashboardAuth.token = null;
                        }
                        try {
                            localStorage.removeItem('dashboardAuthState');
                        } catch (e) {
                            console.warn('Unable to clear auth state from localStorage', e);
                        }
                        if (typeof window.showLoginScreen === 'function') {
                            window.showLoginScreen();
                        }
                    }
                    this.showToast('Session expired. Please log in again.', 'error');
                } else if (!quiet) {
                    this.showToast(message, 'error');
                }

                const err = new Error(message);
                err._handled = true; // already shown; the catch below must not toast it again
                throw err;
            }

            return result;
        } catch (error) {
            console.error('API Error:', error);
            if (!error._handled && !quiet) {
                this.showToast(error.message || 'An error occurred', 'error');
            }
            throw error;
        } finally {
            if (showLoader) this.endLoading();
        }
    }

    setLoadingVisible(visible) {
        const loadingScreen = document.getElementById('loadingScreen');
        const appContainer = document.getElementById('appContainer');
        if (loadingScreen) loadingScreen.style.display = visible ? 'flex' : 'none';
        if (appContainer) appContainer.classList.toggle('app-blurred', Boolean(visible));
    }

    beginLoading(text = 'Loading') {
        if (this._loadingHideTimer) {
            clearTimeout(this._loadingHideTimer);
            this._loadingHideTimer = null;
        }

        this._loadingCount = (this._loadingCount || 0) + 1;

        const loadingTextEl = document.querySelector('#loadingScreen .loading-text');
        if (loadingTextEl && text) loadingTextEl.textContent = text;

        if (this._loadingCount === 1) {
            this._loadingShownAt = Date.now();
            this.setLoadingVisible(true);
        }
    }

    endLoading() {
        this._loadingCount = Math.max(0, (this._loadingCount || 0) - 1);
        if (this._loadingCount !== 0) return;

        const elapsed = Date.now() - (this._loadingShownAt || 0);
        const wait = Math.max(0, (this._loadingMinMs || 0) - elapsed);

        this._loadingHideTimer = setTimeout(() => {
            this.setLoadingVisible(false);
        }, wait);
    }

    async withLoading(fn, { text = 'Loading' } = {}) {
        this.beginLoading(text);
        try {
            return await fn();
        } finally {
            this.endLoading();
        }
    }

    // Helper function to convert ArrayBuffer to base64 for non-image files
    arrayBufferToBase64(buffer) {
        if (!buffer) return '';
        try {
            const bytes = new Uint8Array(buffer);
            let binary = '';
            const chunkSize = 0x8000;
            for (let i = 0; i < bytes.length; i += chunkSize) {
                binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
            }
            return `data:application/octet-stream;base64,${btoa(binary)}`;
        } catch (error) {
            console.error('Error converting ArrayBuffer to base64:', error);
            return '';
        }
    }

    init() {
        this.beginLoading();
        // One tick so the DOM and saved auth settle; no artificial delay.
        setTimeout(() => {
            try {
                this.initializeData();
                this.initializeEventListeners();
                this.initShell();
            } catch (error) {
                console.error('Initialization error:', error);
            } finally {
                this.endLoading();
            }
        }, 0);
    }

    loadUpcomingReminders() {
        if (this.currentSection === 'dashboard') return this.renderHome();
    }


    showLoadingScreen() {
        this.setLoadingVisible(true);
    }

    hideLoadingScreen() {
        try {
            const appContainer = document.getElementById('appContainer');
            this.setLoadingVisible(false);
            if (appContainer) {
                log('✅ Loading screen hidden successfully');
            } else {
                console.warn('⚠️ Loading screen or app container not found');
                // Fallback: ensure content is visible
                document.body.style.visibility = 'visible';
                const main = document.querySelector('main');
                if (main) main.style.display = 'block';
            }
        } catch (error) {
            console.error('❌ Error hiding loading screen:', error);
            // Emergency fallback
            document.body.style.visibility = 'visible';
            document.body.innerHTML = document.body.innerHTML; // Force re-render
        }
    }

    initializeTables() {
        return {
            personal_info: {
                name: "Profile",
                icon: "👤",
                fields: [
                    { name: 'name', label: 'Full Name', type: 'text', required: true },
                    { name: 'father_name', label: 'Father Name', type: 'text' },
                    { name: 'mother_name', label: 'Mother Name', type: 'text' },
                    { name: 'email', label: 'Email', type: 'email' },
                    { name: 'phone', label: 'Phone', type: 'tel' },
                    { name: 'aadhar', label: 'Aadhar Number', type: 'text' },
                    { name: 'gender', label: 'Gender', type: 'select', options: ['Male', 'Female', 'Other'] },
                    { name: 'blood_group', label: 'Blood Group', type: 'select', options: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] },
                    { name: 'date_of_birth', label: 'Date of Birth', type: 'date' },
                    { name: 'designation', label: 'Designation', type: 'text' },
                    { name: 'current_address', label: 'Current Address', type: 'textarea' },
                    { name: 'permanent_address', label: 'Permanent Address', type: 'textarea' },
                    { name: 'is_self', label: 'Is This You?', type: 'select', options: ['No', 'Yes'] }
                ]
            },
            family_members: {
                name: "Family",
                icon: "👨‍👩‍👧‍👦",
                fields: [
                    { name: 'name', label: 'Full Name', type: 'text', required: true },
                    { name: 'relationship', label: 'Relationship', type: 'select', options: ['Self', 'Father', 'Mother', 'Spouse', 'Son', 'Daughter', 'Brother', 'Sister', 'Grandfather', 'Grandmother', 'Uncle', 'Aunt', 'Cousin', 'Other'] },
                    { name: 'gender', label: 'Gender', type: 'select', options: ['Male', 'Female', 'Other'] },
                    { name: 'date_of_birth', label: 'Date of Birth', type: 'date' },
                    { name: 'phone', label: 'Phone Number', type: 'tel' },
                    { name: 'email', label: 'Email', type: 'email' },
                    { name: 'occupation', label: 'Occupation', type: 'text' },
                    { name: 'address', label: 'Address', type: 'textarea' },
                    { name: 'father_id', label: 'Father', type: 'family_member_select' },
                    { name: 'mother_id', label: 'Mother', type: 'family_member_select' },
                    { name: 'is_alive', label: 'Is Alive', type: 'select', options: ['Yes', 'No'] }
                ]
            },
            shareholdings: {
                name: "Shareholdings",
                icon: "📈",
                fields: [
                    { name: 'family_member_id', label: 'Linked Person', type: 'family_member_select' },
                    { name: 'holder_name', label: 'Holder Name', type: 'text', required: true },
                    { name: 'company_name', label: 'Company Name', type: 'text' },
                    { name: 'entity_type', label: 'Entity Type', type: 'select', options: ['Private Limited', 'Public Limited', 'Partnership', 'LLP', 'Sole Proprietorship', 'NBFC', 'Product'] },
                    { name: 'share_holding_certificate_status', label: 'Share Holding Certificate Status', type: 'text' },
                    { name: 'loan_amount', label: 'Loan Amount', type: 'number', step: '0.01' },
                    { name: 'shareholding_percent', label: 'Shareholding %', type: 'number', step: '0.01' },
                    { name: 'equity_shares', label: 'Equity Shares', type: 'number' },
                    { name: 'current_value', label: 'Current Value', type: 'number', step: '0.01' },
                    { name: 'remarks', label: 'Remarks', type: 'textarea' },
                    { name: 'filter_name', label: 'Filter Name', type: 'text' }
                ]
            },
            properties: {
                name: "Properties",
                icon: "🏠",
                fields: [
                    { name: 'family_member_id', label: 'Linked Person', type: 'family_member_select' },
                    { name: 'name', label: 'Property Name', type: 'text', required: true },
                    { name: 'owner_user', label: 'Owner', type: 'text' },
                    { name: 'property_holder_name', label: 'Property Holder Name', type: 'text' },
                    { name: 'property_type', label: 'Property Type', type: 'select', options: ['Residential', 'Commercial', 'Agricultural', 'Industrial'] },
                    { name: 'property_address', label: 'Property Address', type: 'textarea' },
                    { name: 'state', label: 'State', type: 'text' },
                    { name: 'total_area', label: 'Total Area (sq ft)', type: 'number', step: '0.01' },
                    { name: 'rooms_count', label: 'Number of Rooms', type: 'number' },
                    { name: 'property_value', label: 'Property Value', type: 'number', step: '0.01' },
                    { name: 'registration_fees', label: 'Registration Fees', type: 'number', step: '0.01' },
                    { name: 'payment_type', label: 'Payment Type', type: 'select', options: ['Cash', 'Loan', 'Mixed'] },
                    { name: 'amount', label: 'Amount', type: 'number', step: '0.01' },
                    { name: 'loan_on_property', label: 'Loan on Property', type: 'select', options: ['Yes', 'No'] },
                    { name: 'loan_from_bank', label: 'Loan from Bank', type: 'text' },
                    { name: 'loan_amount', label: 'Loan Amount', type: 'number', step: '0.01' },
                    { name: 'loan_tenure_years', label: 'Loan Tenure (Years)', type: 'number' },
                    { name: 'total_emi', label: 'Total EMI', type: 'number', step: '0.01' },
                    { name: 'emi_amount', label: 'EMI Amount', type: 'number', step: '0.01' },
                    { name: 'total_emi_payment', label: 'Total EMI Payment', type: 'number', step: '0.01' },
                    { name: 'loan_start_date', label: 'Loan Start Date', type: 'date' },
                    { name: 'loan_end_date', label: 'Loan End Date', type: 'date' },
                    { name: 'loan_status', label: 'Loan Status', type: 'select', options: ['Active', 'Closed', 'Overdue'] },
                    { name: 'income_from_property', label: 'Rental income', type: 'number', step: '0.01' },
                    { name: 'tenant_name', label: 'Tenant Name', type: 'text' },
                    { name: 'rent_agreement_start_date', label: 'Rent Agreement Start Date', type: 'date' },
                    { name: 'rent_agreement_end_date', label: 'Rent Agreement End Date', type: 'date' },
                    { name: 'monthly_rent', label: 'Monthly Rent', type: 'number', step: '0.01' },
                    { name: 'monthly_maintenance', label: 'Monthly Maintenance', type: 'number', step: '0.01' },
                    { name: 'total_income', label: 'Total Income', type: 'number', step: '0.01' },
                    { name: 'registration_status', label: 'Registration Status', type: 'select', options: ['Registered', 'Pending', 'Not Registered'] },
                    { name: 'mutation', label: 'Mutation', type: 'select', options: ['Done', 'Pending', 'Not Required'] },
                    { name: 'remark', label: 'Remarks', type: 'textarea' },
                    { name: 'other_documents', label: 'Other Documents', type: 'textarea' }
                ]
            },
            assets: {
                name: "Assets",
                icon: "💎",
                fields: [
                    { name: 'family_member_id', label: 'Linked Person', type: 'family_member_select' },
                    { name: 'name', label: 'Asset Name', type: 'text', required: true },
                    { name: 'owner_user', label: 'Owner', type: 'text' },
                    { name: 'asset_type', label: 'Asset Type', type: 'select', options: ['Electronics', 'Jewelry', 'Vehicle', 'Furniture', 'Appliance', 'Other'] },
                    { name: 'asset_category', label: 'Asset Category', type: 'text' },
                    { name: 'model', label: 'Model', type: 'text' },
                    { name: 'brand', label: 'Brand', type: 'text' },
                    { name: 'purchase_date', label: 'Purchase Date', type: 'date' },
                    { name: 'purchase_price', label: 'Purchase Price', type: 'number', step: '0.01' },
                    { name: 'current_value', label: 'Current Value', type: 'number', step: '0.01' },
                    { name: 'condition', label: 'Condition', type: 'select', options: ['Excellent', 'Good', 'Fair', 'Poor'] },
                    { name: 'location', label: 'Location', type: 'text' },
                    { name: 'serial_no', label: 'Serial Number', type: 'text' },
                    { name: 'has_insurance', label: 'Has Insurance', type: 'select', options: ['Yes', 'No'] },
                    { name: 'insurance_provider', label: 'Insurance Provider', type: 'text' },
                    { name: 'insurance_expiry_date', label: 'Insurance Expiry Date', type: 'date' },
                    { name: 'has_warranty', label: 'Has Warranty', type: 'select', options: ['Yes', 'No'] },
                    { name: 'warranty_expiry_date', label: 'Warranty Expiry Date', type: 'date' },
                    { name: 'remarks', label: 'Remarks', type: 'textarea' },
                    { name: 'other_documents', label: 'Other Documents', type: 'textarea' }
                ]
            },
            banking_details: {
                name: "Banks",
                icon: "🏦",
                fields: [
                    { name: 'family_member_id', label: 'Linked Person', type: 'family_member_select' },
                    { name: 'name', label: 'Account Name', type: 'text', required: true },
                    { name: 'account_holder', label: 'Account Holder', type: 'text' },
                    { name: 'bank_name', label: 'Bank Name', type: 'text' },
                    { name: 'account_type', label: 'Account Type', type: 'select', options: ['Savings', 'Current', 'Fixed Deposit', 'Recurring Deposit'] },
                    { name: 'account_number', label: 'Account Number', type: 'text' },
                    { name: 'ifsc_code', label: 'IFSC Code', type: 'text' },
                    { name: 'user_id_bank', label: 'Login ID', type: 'text' },
                    { name: 'password', label: 'Password', type: 'password' },
                    { name: 'branch', label: 'Branch', type: 'text' },
                    { name: 'branch_code', label: 'Branch Code', type: 'text' },
                    { name: 'contact_no', label: 'Contact Number', type: 'tel' },
                    { name: 'mail_id', label: 'Email ID', type: 'email' },
                    { name: 'card_type', label: 'Card Type', type: 'select', options: ['Debit Card', 'Credit Card', 'Both', 'None'] },
                    { name: 'card_no', label: 'Card Number', type: 'text' },
                    { name: 'card_expiry', label: 'Card Expiry', type: 'text' }
                ]
            },
            stocks: {
                name: "Stocks",
                icon: "📊",
                fields: [
                    { name: 'family_member_id', label: 'Linked Person', type: 'family_member_select' },
                    { name: 'name', label: 'Stock Name', type: 'text', required: true },
                    { name: 'stock_name', label: 'Symbol', type: 'text', placeholder: 'RELIANCE' },
                    { name: 'quantity', label: '# Shares', type: 'number', step: '1' },
                    { name: 'at_price', label: 'Hold Price (Avg Buy)', type: 'number', step: '0.01' },
                    { name: 'value', label: 'Manual Price (fallback)', type: 'number', step: '0.01' },
                    { name: 'investment_type', label: 'Investment Type', type: 'select', options: ['Equity', 'Mutual Fund', 'Bond', 'ETF', 'Commodity'] },
                    { name: 'status', label: 'Status', type: 'select', options: ['Active', 'Sold', 'Hold'] },
                    { name: 'entity_name', label: 'Entity Name', type: 'text' },
                    { name: 'filter_name', label: 'Filter Name', type: 'text' }
                ]
            },
            policies: {
                name: "Insurance",
                icon: "🛡️",
                fields: [
                    { name: 'family_member_id', label: 'Linked Person', type: 'family_member_select' },
                    { name: 'name', label: 'Policy Name', type: 'text', required: true },
                    { name: 'insured_person_name', label: 'Insured Person', type: 'text' },
                    { name: 'service_provider', label: 'Service Provider', type: 'text' },
                    { name: 'policy_name', label: 'Policy Product Name', type: 'text' },
                    { name: 'insurance_type', label: 'Insurance Type', type: 'select', options: ['Life', 'Health', 'Medical', 'Car', 'Bike', 'Home', 'Travel', 'Personal Accident', 'Critical Illness', 'Child Plan', 'Retirement', 'ULIP', 'Other'] },
                    { name: 'login_id', label: 'Login ID', type: 'text' },
                    { name: 'password', label: 'Password', type: 'password' },
                    { name: 'policy_number', label: 'Policy Number', type: 'text' },
                    { name: 'nominees', label: 'Nominees', type: 'text' },
                    { name: 'relation_with_nominees', label: 'Relation with Nominees', type: 'text' },
                    { name: 'nominees_share_percent', label: 'Nominees Share %', type: 'number', step: '0.01' },
                    { name: 'premium_mode', label: 'Premium Mode', type: 'select', options: ['Monthly', 'Quarterly', 'Half-yearly', 'Annual'] },
                    { name: 'policy_start_date', label: 'Policy Start Date', type: 'date' },
                    { name: 'policy_last_payment_date', label: 'Last Payment Date', type: 'date' },
                    { name: 'date_of_maturity', label: 'Maturity Date', type: 'date' },
                    { name: 'policy_status', label: 'Policy Status', type: 'select', options: ['Active', 'Lapsed', 'Matured', 'Surrendered'] },
                    { name: 'maturity_status', label: 'Maturity Status', type: 'select', options: ['Pending', 'Matured', 'Not Applicable'] },
                    { name: 'premium_paying_term', label: 'Premium Paying Term', type: 'text' },
                    { name: 'premium_amount', label: 'Premium Amount', type: 'number', step: '0.01' },
                    { name: 'total_premium_amount', label: 'Total Premium Amount', type: 'number', step: '0.01' },
                    { name: 'death_sum_assured', label: 'Death Sum Assured', type: 'number', step: '0.01' },
                    { name: 'sum_insured', label: 'Sum Insured', type: 'number', step: '0.01' },
                    { name: 'bonus_or_additional', label: 'Bonus/Additional', type: 'number', step: '0.01' },
                    { name: 'other_documents', label: 'Other Documents', type: 'textarea' }
                ]
            },

            loans: {
                name: "Loans",
                icon: "💰",
                fields: [
                    { name: 'family_member_id', label: 'Linked Person', type: 'family_member_select' },
                    { name: 'name', label: 'Loan Name', type: 'text', required: true },
                    { name: 'borrower_name', label: 'Borrower Name', type: 'text', required: true },
                    { name: 'lender_name', label: 'Lender Name', type: 'text', required: true },
                    { name: 'loan_type', label: 'Loan Type', type: 'select', options: ['Personal', 'Home', 'Vehicle', 'Education', 'Business', 'Property', 'Other'] },
                    { name: 'loan_amount', label: 'Loan Amount', type: 'number', step: '0.01', required: true },
                    { name: 'interest_rate', label: 'Interest Rate (%)', type: 'number', step: '0.01' },
                    { name: 'loan_term_years', label: 'Loan Term (Years)', type: 'number' },
                    { name: 'loan_term_months', label: 'Loan Term (Months)', type: 'number' },
                    { name: 'emi_amount', label: 'EMI Amount', type: 'number', step: '0.01' },
                    { name: 'loan_start_date', label: 'Loan Start Date', type: 'date', required: true },
                    { name: 'loan_end_date', label: 'Loan End Date', type: 'date' },
                    { name: 'next_payment_date', label: 'Next Payment Date', type: 'date' },
                    { name: 'loan_status', label: 'Loan Status', type: 'select', options: ['Active', 'Closed', 'Overdue', 'Pending'], required: true },
                    { name: 'collateral', label: 'Collateral', type: 'textarea' },
                    { name: 'purpose', label: 'Purpose', type: 'textarea' },
                    { name: 'guarantor', label: 'Guarantor', type: 'text' },
                    { name: 'account_number', label: 'Account Number', type: 'text' },
                    { name: 'bank_branch', label: 'Bank Branch', type: 'text' },
                    { name: 'contact_person', label: 'Contact Person', type: 'text' },
                    { name: 'contact_number', label: 'Contact Number', type: 'tel' },
                    { name: 'email', label: 'Email', type: 'email' },
                    { name: 'notes', label: 'Notes', type: 'textarea' }
                ]
            },

            income_sheet: {
                name: "Cashflow",
                icon: "📊",
                fields: [
                    { name: 'family_member_id', label: 'Linked Person', type: 'family_member_select' },
                    { name: 'entry_date', label: 'Date', type: 'date', required: true },
                    { name: 'narration', label: 'Narration', type: 'text', required: true },
                    { name: 'amount', label: 'Amount', type: 'number', step: '0.01', required: true },
                    { name: 'transaction_type', label: 'In / out', type: 'select', options: [{ value: 'Credit', label: 'In' }, { value: 'Debit', label: 'Out' }], required: true },
                    { name: 'category', label: 'Category', type: 'select', options: Object.values(CASH_GROUPS).flatMap(([group, cats]) => cats.map(c => ({ value: c, label: c, group }))) },
                    { name: 'notes', label: 'Notes', type: 'textarea' }
                ]
            },

            reminders: {
                name: "Reminders",
                icon: "🔔",
                fields: [
                    { name: 'title', label: 'Title', type: 'text', required: true },
                    { name: 'description', label: 'Description', type: 'textarea' },
                    { name: 'reminder_date', label: 'Reminder Date & Time', type: 'datetime-local' },
                    { name: 'reminder_type', label: 'Reminder Type', type: 'select', options: ['General', 'Payment', 'Renewal', 'Meeting', 'Important'] },
                    // Values must match the DB CHECK constraint (lowercase low/medium/high).
                    { name: 'priority', label: 'Priority', type: 'select', options: [{ value: 'low', label: 'Low' }, { value: 'medium', label: 'Medium' }, { value: 'high', label: 'High' }] },
                    { name: 'status', label: 'Status', type: 'select', options: ['Pending', 'Completed', 'Cancelled'] },
                    { name: 'related_table', label: 'Related Table', type: 'select', options: ['', 'properties', 'assets', 'banking_details', 'policies', 'stocks'] },
                    { name: 'related_record_id', label: 'Related Record ID', type: 'number' },
                    { name: 'repeat_type', label: 'Repeat Type', type: 'select', options: ['None', 'Daily', 'Weekly', 'Monthly', 'Yearly'] },
                    { name: 'repeat_interval', label: 'Repeat Interval', type: 'number' },
                    { name: 'files', label: 'Attachments', type: 'file', multiple: true, accept: 'image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt' }
                ]
            },

            logins: {
                name: "Passwords",
                icon: "🔑",
                fields: [
                    { name: 'name', label: 'Site or bank', type: 'text', required: true, placeholder: 'e.g. HDFC NetBanking' },
                    { name: 'category', label: 'Category', type: 'select', options: ['Bank', 'Card', 'Demat / Broker', 'Insurance', 'Email', 'Government', 'Tax / GST', 'Utility', 'Shopping', 'Work', 'Other'] },
                    { name: 'family_member_id', label: 'Whose', type: 'family_member_select' },
                    { name: 'url', label: 'Link', type: 'text', placeholder: 'https://' },
                    { name: 'login_id', label: 'Login ID / username', type: 'text' },
                    { name: 'customer_id', label: 'Customer / client ID', type: 'text' },
                    { name: 'password', label: 'Password', type: 'password' },
                    { name: 'pin', label: 'PIN / MPIN', type: 'password' },
                    { name: 'registered_mobile', label: 'Registered mobile', type: 'tel' },
                    { name: 'registered_email', label: 'Registered email', type: 'email' },
                    { name: 'secret_notes', label: 'Secret notes (security answers, etc.)', type: 'textarea' }
                ]
            },

            cards: {
                name: "Cards",
                icon: "💳",
                fields: [
                    { name: 'family_member_id', label: 'Card Owner', type: 'select', options: [], required: true },
                    { name: 'card_type', label: 'Card Type', type: 'select', options: ['Credit', 'Debit', 'Prepaid', 'Forex'], required: true },
                    { name: 'card_network', label: 'Card Network', type: 'select', options: ['Visa', 'MasterCard', 'Amex', 'Rupay', 'Diners Club'] },
                    { name: 'bank_name', label: 'Bank Name', type: 'text', required: true },
                    { name: 'card_holder_name', label: 'Card Holder Name', type: 'text', required: true },
                    { name: 'card_number', label: 'Card Number', type: 'text', required: true },
                    { name: 'expiry_date', label: 'Expiry Date', type: 'date', required: true },
                    { name: 'cvv', label: 'CVV', type: 'password' },
                    { name: 'status', label: 'Status', type: 'select', options: ['Active', 'Blocked', 'Expired', 'Lost', 'Stolen'] },
                    { name: 'daily_limit', label: 'Daily Limit', type: 'number' },
                    { name: 'bill_generation_date', label: 'Bill Generation Date (Day)', type: 'number', min: 1, max: 31 },
                    { name: 'payment_due_date', label: 'Payment Due Date (Day)', type: 'number', min: 1, max: 31 },
                    { name: 'notes', label: 'Notes', type: 'textarea' },
                    { name: 'files', label: 'Card Images/Files', type: 'file', multiple: true, accept: 'image/*,.pdf' }
                ]
            }
        };
    }

    getSampleData() {
        return {
            personal_info: [],
            family_members: [],
            properties: [],
            assets: [],
            banking_details: [],
            stocks: [],
            policies: [],
            loans: [],
            income_sheet: [],
            reminders: [],
            logins: [],
            cards: []
        };
    }

    initializeEventListeners() {
        log('🔧 Setting up event listeners...');

        // Navigation
        document.querySelectorAll('.nav-link').forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                const section = link.dataset.section;
                this.showSection(section);
            });
        });

        // Quick actions from dashboard
        document.querySelectorAll('.action-card').forEach(card => {
            card.addEventListener('click', (e) => {
                const action = card.dataset.action;
                this.handleQuickAction(action);
            });
        });

        // Premium stat cards navigation
        document.querySelectorAll('.stat-card').forEach(card => {
            card.addEventListener('click', (e) => {
                const section = card.dataset.section;
                if (section) {
                    this.showSection(section);
                }
            });
        });

        // Mobile menu
        this.setupEventListener('mobileMenuBtn', 'click', () => {
            const sidebar = document.getElementById('sidebar');
            if (sidebar) sidebar.classList.toggle('open');
        });

        // Theme toggle
        this.setupEventListener('themeToggle', 'click', () => {
            this.toggleTheme();
        });

        // Global search
        this.setupEventListener('globalSearch', 'input', (e) => {
            this.performGlobalSearch(e.target.value);
        });

        // Table controls
        this.setupEventListener('addRecordBtn', 'click', () => {
            this.showRecordForm();
        });

        this.setupEventListener('exportBtn', 'click', () => {
            this.exportData();
        });

        this.setupEventListener('importBtn', 'click', () => {
            const importInput = document.getElementById('importFileInput');
            if (importInput) importInput.click();
        });

        this.setupEventListener('importFileInput', 'change', (e) => {
            this.importData(e.target.files[0]);
        });

        this.setupEventListener('tableSearch', 'input', (e) => {
            this.filterTable(e.target.value);
        });

        // Modal controls
        this.setupEventListener('modalClose', 'click', () => {
            this.closeModal();
        });

        this.setupEventListener('modalOverlay', 'click', (e) => {
            if (e.target === e.currentTarget) {
                this.closeModal();
            }
        });

        this.setupEventListener('cancelBtn', 'click', () => {
            this.closeModal();
        });

        // Confirmation modal
        this.setupEventListener('confirmCancel', 'click', () => {
            this.closeConfirmModal();
        });

        this.setupEventListener('confirmOk', 'click', () => {
            if (this.confirmCallback) {
                this.confirmCallback();
                this.confirmCallback = null;
            }
            this.closeConfirmModal();
        });

        // Form submission - with both submit event and onclick backup
        const recordForm = document.getElementById('recordForm');
        if (recordForm) {
            recordForm.addEventListener('submit', (e) => {
                e.preventDefault();
                log('📋 Form submit event triggered');
                this.saveRecord();
            });
            log('✓ Form submit event listener added');
        }

        // Also add onclick to save button as backup
        const saveBtn = document.getElementById('saveBtn');
        if (saveBtn) {
            saveBtn.onclick = (e) => {
                e.preventDefault();
                log('💾 Save button clicked');
                this.saveRecord();
            };
            log('✓ Save button onclick handler added');
        }

        // File upload
        this.initializeFileUpload();

        // Pagination
        this.setupEventListener('firstPage', 'click', () => this.goToPage(1));
        this.setupEventListener('prevPage', 'click', () => this.goToPage(this.currentPage - 1));
        this.setupEventListener('nextPage', 'click', () => this.goToPage(this.currentPage + 1));
        this.setupEventListener('lastPage', 'click', () => {
            const totalPages = Math.ceil(this.filteredData.length / this.recordsPerPage);
            this.goToPage(totalPages);
        });


        log('✅ Event listeners setup complete');
    }

    setupEventListener(elementId, event, handler) {
        const element = document.getElementById(elementId);
        if (element) element.addEventListener(event, handler);
        else log(`Element not found: ${elementId}`);
    }

    handleQuickAction(action) {
        switch (action) {
            case 'add-personal':
                this.showSection('personal_info');
                setTimeout(() => this.showRecordForm(), 100);
                break;
            case 'add-property':
                this.showSection('properties');
                setTimeout(() => this.showRecordForm(), 100);
                break;
            case 'add-family':
                this.showSection('family_members');
                setTimeout(() => this.showRecordForm(), 100);
                break;
            case 'add-reminder':
                this.showSection('reminders');
                setTimeout(() => this.showRecordForm(), 100);
                break;
            case 'export-data':
                this.exportAllData();
                break;
            case 'import-data':
                const importInput = document.getElementById('importFileInput');
                if (importInput) importInput.click();
                break;
            case 'backup-data':
                this.backupAllData();
                break;
            case 'add-self':
                this.showSection('personal_info');
                setTimeout(() => {
                    this.showRecordForm();
                    // Pre-fill is_self field
                    setTimeout(() => {
                        const isSelfField = document.getElementById('is_self');
                        if (isSelfField) {
                            isSelfField.value = 'Yes';
                        }
                    }, 200);
                }, 100);
                break;
        }
    }

    // COMPLETELY FIXED: File Upload System (from previous solution)
    initializeFileUpload() {
        if (this.fileUploadInitialized) return;

        const dropZone = document.getElementById('fileDropZone');
        const fileInput = document.getElementById('fileInput');

        if (!dropZone || !fileInput) {
            log('File upload elements not found');
            return;
        }

        log('');

        // Remove existing listeners to prevent duplicates
        const newDropZone = dropZone.cloneNode(true);
        dropZone.parentNode.replaceChild(newDropZone, dropZone);

        const newFileInput = fileInput.cloneNode(true);
        fileInput.parentNode.replaceChild(newFileInput, fileInput);

        // Add fresh event listeners
        newDropZone.addEventListener('click', () => {
            log(' Drop zone clicked, opening file dialog...');
            newFileInput.click();
        });

        newDropZone.addEventListener('dragover', (e) => {
            e.preventDefault();
            newDropZone.classList.add('drag-over');
        });

        newDropZone.addEventListener('dragleave', () => {
            newDropZone.classList.remove('drag-over');
        });

        newDropZone.addEventListener('drop', (e) => {
            e.preventDefault();
            newDropZone.classList.remove('drag-over');
            log(' Files dropped:', e.dataTransfer.files.length);
            this.handleFileUploadFixed(e.dataTransfer.files);
        });

        newFileInput.addEventListener('change', (e) => {
            log(' Files selected:', e.target.files.length);
            this.handleFileUploadFixed(e.target.files);
            // Reset file input value
            e.target.value = '';
        });

        this.fileUploadInitialized = true;
        log('');
    }

    // COMPLETELY FIXED: File Upload Handler with Immediate Preview Ready (from previous solution)
    handleFileUploadFixed(files) {
        log(' Processing file upload:', files.length, 'files');

        const uploadedFilesDiv = document.getElementById('uploadedFiles');
        const filesListDiv = document.getElementById('filesList');

        if (!uploadedFilesDiv || !filesListDiv) {
            console.error(' Upload container elements not found');
            return;
        }

        let successCount = 0;

        Array.from(files).forEach((file, index) => {
            if (this.validateFileFixed(file)) {
                // Create file object with proper structure
                const fileObj = {
                    id: Date.now() + index + Math.random() * 1000, // Unique ID
                    name: file.name,
                    size: file.size,
                    type: file.type,
                    lastModified: file.lastModified,
                    originalFile: file, // Keep original File object
                    dataUrl: null, // For preview
                    arrayBuffer: null, // For download
                    isReady: false,
                    previewReady: false // NEW: Track preview readiness separately
                };

                // FIXED: Process file with immediate preview for images
                this.processFileForStorageImmediate(file, fileObj).then(() => {
                    // Add to uploaded files array
                    this.uploadedFiles.push(fileObj);

                    // Create and add UI element
                    const fileItem = this.createFileItemFixed(fileObj);
                    filesListDiv.appendChild(fileItem);

                    // Show upload container
                    uploadedFilesDiv.style.display = 'block';

                    successCount++;
                    if (successCount === files.length) {
                        this.showToast(`${files.length} file(s) uploaded successfully`, 'success');
                    }
                }).catch((error) => {
                    console.error(' Error processing file:', file.name, error);
                    this.showToast(`Error processing file: ${file.name}`, 'error');
                });
            }
        });

        // Ensure upload area is always visible
        this.ensureUploadAreaVisibility();
    }

    // FIXED: Immediate File Processing for Preview (from previous solution)
    async processFileForStorageImmediate(file, fileObj) {
        return new Promise((resolve, reject) => {
            log(' Processing file for immediate preview:', file.name);

            let readersCompleted = 0;
            const totalReaders = file.type.startsWith('image/') ? 2 : 1; // Images need both dataUrl and ArrayBuffer

            const checkCompletion = () => {
                readersCompleted++;
                if (readersCompleted === totalReaders) {
                    fileObj.isReady = true;
                    log(' File completely processed:', file.name);
                    resolve(fileObj);
                }
            };

            // For images - create preview URL IMMEDIATELY
            if (file.type.startsWith('image/')) {
                const readerDataUrl = new FileReader();
                readerDataUrl.onload = (e) => {
                    fileObj.dataUrl = e.target.result;
                    fileObj.previewReady = true; // FIXED: Mark preview as ready immediately
                    log(' Image preview ready IMMEDIATELY:', file.name);
                    checkCompletion();
                };
                readerDataUrl.onerror = (e) => {
                    console.error(' Error reading image for preview:', file.name, e);
                    checkCompletion(); // Continue even if preview fails
                };
                readerDataUrl.readAsDataURL(file);
            }

            // For all files - read as ArrayBuffer for proper download
            const readerArrayBuffer = new FileReader();
            readerArrayBuffer.onload = (e) => {
                fileObj.arrayBuffer = e.target.result;
                log(' File data ready for download:', file.name);
                checkCompletion();
            };

            readerArrayBuffer.onerror = (e) => {
                console.error(' Error reading file for download:', file.name, e);
                reject(e);
            };

            readerArrayBuffer.readAsArrayBuffer(file);
        });
    }

    // FIXED: File Validation (from previous solution)
    validateFileFixed(file) {
        const maxSize = 10 * 1024 * 1024; // 10MB
        const allowedTypes = [
            'application/pdf',
            'application/msword',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'application/vnd.ms-excel',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp',
            'text/plain', 'text/csv'
        ];

        if (file.size > maxSize) {
            this.showToast(`File ${file.name} is too large. Maximum size is 10MB.`, 'error');
            return false;
        }

        if (!allowedTypes.includes(file.type)) {
            this.showToast(`File type ${file.type} is not supported for ${file.name}.`, 'error');
            return false;
        }

        log(' File validation passed:', file.name, `(${this.formatFileSize(file.size)})`);
        return true;
    }

    // FIXED: Create File Item UI (from previous solution)
    createFileItemFixed(fileObj) {
        const fileItem = document.createElement('div');
        fileItem.className = 'file-item';
        fileItem.setAttribute('data-file-id', fileObj.id);

        const isImage = fileObj.type.startsWith('image/');

        fileItem.innerHTML = `
            <div class="file-info">
                <span class="file-icon">${this.getFileIcon(fileObj.type)}</span>
                <div class="file-details">
                    <div class="file-name" title="${fileObj.name}">${fileObj.name}</div>
                    <div class="file-meta">
                        <span class="file-size">${this.formatFileSize(fileObj.size)}</span>
                        <span class="file-type">${this.getFileTypeDisplay(fileObj.type)}</span>
                    </div>
                </div>
            </div>
            <div class="file-actions">
                ${isImage ? `<button type="button" class="file-action-btn preview-btn" onclick="app.previewImageImmediately(${fileObj.id})" title="Preview Image">🖼️</button>` : ''}
                <button type="button" class="file-action-btn download-btn" onclick="app.downloadFileFixed(${fileObj.id})" title="Download File">⬇️</button>
                <button type="button" class="file-action-btn remove-btn" onclick="app.removeFileFixed(${fileObj.id})" title="Remove File">🗑️</button>
            </div>
        `;

        return fileItem;
    }

    // COMPLETELY FIXED: Immediate Image Preview (No More "Not Ready" Messages) (from previous solution)
    previewImageImmediately(fileId) {
        log('🖼️ Previewing image immediately:', fileId);

        const file = this.uploadedFiles.find(f => f.id === fileId);
        if (!file) {
            this.showToast('File not found', 'error');
            return;
        }

        if (!file.type.startsWith('image/')) {
            this.showToast('Preview is only available for images', 'info');
            return;
        }

        // FIXED: Check if preview is ready, if not, retry briefly
        if (!file.dataUrl) {
            log('⏳ Preview data not ready yet, waiting briefly...');

            // Show loading message
            this.showToast('Loading image preview...', 'info');

            // Retry after a short delay
            setTimeout(() => {
                if (file.dataUrl) {
                    this.openImagePreviewModal(file);
                } else {
                    // If still not ready after wait, try to re-read the file
                    this.forceCreatePreview(file);
                }
            }, 500);
            return;
        }

        // Open preview immediately if ready
        this.openImagePreviewModal(file);
    }

    // NEW: Force create preview if not ready (from previous solution)
    forceCreatePreview(fileObj) {
        log('🔄 Force creating preview for:', fileObj.name);

        if (!fileObj.originalFile) {
            this.showToast('Cannot preview: original file data lost', 'error');
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            fileObj.dataUrl = e.target.result;
            fileObj.previewReady = true;
            log('✅ Force preview creation successful');
            this.openImagePreviewModal(fileObj);
        };
        reader.onerror = () => {
            this.showToast('Failed to create image preview', 'error');
        };
        reader.readAsDataURL(fileObj.originalFile);
    }

    // NEW: Separate method to open preview modal (from previous solution)
    openImagePreviewModal(file) {
        log('📷 Opening image preview modal for:', file.name);

        // Create and show preview modal
        const modal = document.createElement('div');
        modal.className = 'modal-overlay file-preview-modal';
        modal.style.display = 'flex';
        modal.innerHTML = `
            <div class="modal file-preview-container">
                <div class="modal-header">
                    <h3>📷 Image Preview - ${file.name}</h3>
                    <button class="modal-close" onclick="this.closest('.modal-overlay').remove()">&times;</button>
                </div>
                <div class="modal-body">
                    <div class="image-preview">
                        <img src="${file.dataUrl}" alt="${file.name}" style="max-width: 100%; max-height: 70vh; object-fit: contain; border-radius: 8px;">
                    </div>
                    <div class="file-info-preview">
                        <h4>📄 File Information</h4>
                        <p><strong>Name:</strong> ${file.name}</p>
                        <p><strong>Size:</strong> ${this.formatFileSize(file.size)}</p>
                        <p><strong>Type:</strong> ${file.type}</p>
                        <p><strong>Modified:</strong> ${new Date(file.lastModified).toLocaleDateString()}</p>
                    </div>
                </div>
                <div class="modal-footer">
                    <button class="btn btn-secondary" onclick="this.closest('.modal-overlay').remove()">Close</button>
                    <button class="btn btn-primary" onclick="app.downloadFileFixed(${file.id}); this.closest('.modal-overlay').remove();">Download</button>
                </div>
            </div>
        `;

        document.body.appendChild(modal);
        log('✅ Image preview modal opened successfully');
    }

    // FIXED: File Download (from previous solution)
    downloadFileFixed(fileId) {
        log('⬇️ Downloading file:', fileId);

        const file = this.uploadedFiles.find(f => f.id === fileId);
        if (!file) {
            this.showToast('File not found', 'error');
            console.error('❌ File not found:', fileId);
            return;
        }

        if (!file.isReady || !file.arrayBuffer) {
            this.showToast('File is still being processed. Please try again in a moment.', 'warning');
            console.warn('⚠️ File not ready for download:', file.name);
            return;
        }

        try {
            log('🔄 Creating blob for download:', file.name, file.type);

            // Create blob with correct MIME type
            const blob = new Blob([file.arrayBuffer], { type: file.type });
            log('✅ Blob created:', blob.size, 'bytes, type:', blob.type);

            // Create download URL
            const url = URL.createObjectURL(blob);

            // Create download link
            const link = document.createElement('a');
            link.href = url;
            link.download = file.name; // Use original filename
            link.style.display = 'none';

            // Trigger download
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);

            // Clean up URL
            setTimeout(() => URL.revokeObjectURL(url), 1000);

            log('✅ File download initiated:', file.name);
            this.showToast(`Downloaded: ${file.name}`, 'success');

        } catch (error) {
            console.error('❌ Download error:', error);
            this.showToast('Failed to download file: ' + error.message, 'error');
        }
    }

    // FIXED: File Removal (from previous solution)
    removeFileFixed(fileId) {
        log('🗑️ Removing file:', fileId);

        // Find and remove file from array
        const fileIndex = this.uploadedFiles.findIndex(f => f.id === fileId);
        if (fileIndex === -1) {
            this.showToast('File not found', 'error');
            return;
        }

        const fileName = this.uploadedFiles[fileIndex].name;
        this.uploadedFiles.splice(fileIndex, 1);

        // Remove UI element
        const fileItem = document.querySelector(`[data-file-id="${fileId}"]`);
        if (fileItem) {
            fileItem.remove();
        }

        // Update UI visibility
        const uploadedFilesDiv = document.getElementById('uploadedFiles');
        if (this.uploadedFiles.length === 0 && uploadedFilesDiv) {
            uploadedFilesDiv.style.display = 'none';
        }

        // Ensure upload area remains visible and functional
        this.ensureUploadAreaVisibility();

        log('✅ File removed:', fileName);
        this.showToast(`Removed: ${fileName}`, 'info');
    }

    // FIXED: Upload Area Visibility (from previous solution)
    ensureUploadAreaVisibility() {
        const dropZone = document.getElementById('fileDropZone');
        const fileUploadSection = document.querySelector('.file-upload-section');

        if (dropZone) {
            dropZone.style.display = 'block';
            dropZone.style.opacity = '1';
            dropZone.style.pointerEvents = 'auto';
        }

        if (fileUploadSection) {
            fileUploadSection.style.display = 'block';
        }

        this.renderRecentActivity();
    }

    // FIXED: Preview File from Files Table (from previous solution)
    previewFileFromTable(fileId) {
        log('🖼️ Previewing file from table:', fileId);

        const filesData = this.getTableData('files');
        const file = filesData.find(f => f.id == fileId);

        if (!file) {
            this.showToast('File not found', 'error');
            return;
        }

        if (!file.mime_type.startsWith('image/')) {
            this.showToast('Preview is only available for images', 'info');
            return;
        }

        // Create and show preview modal immediately
        const modal = document.createElement('div');
        modal.className = 'modal-overlay file-preview-modal';
        modal.style.display = 'flex';
        modal.innerHTML = `
            <div class="modal file-preview-container">
                <div class="modal-header">
                    <h3>📷 Image Preview - ${file.file_name}</h3>
                    <button class="modal-close" onclick="this.closest('.modal-overlay').remove()">&times;</button>
                </div>
                <div class="modal-body">
                    <div class="image-preview">
                        <img src="${file.file_path}" alt="${file.file_name}" style="max-width: 100%; max-height: 70vh; object-fit: contain; border-radius: 8px;" onload="log('✅ Image loaded successfully')" onerror="console.error('❌ Image failed to load');">
                    </div>
                    <div class="file-info-preview">
                        <h4>📄 File Information</h4>
                        <p><strong>Name:</strong> ${file.file_name}</p>
                        <p><strong>Size:</strong> ${this.formatFileSize(file.file_size)}</p>
                        <p><strong>Type:</strong> ${file.mime_type}</p>
                        <p><strong>Uploaded:</strong> ${new Date(file.upload_date).toLocaleDateString()}</p>
                    </div>
                </div>
                <div class="modal-footer">
                    <button class="btn btn-secondary" onclick="this.closest('.modal-overlay').remove()">Close</button>
                    <button class="btn btn-primary" onclick="(async () => { await app.downloadFileFromTable(${file.id}); })(); this.closest('.modal-overlay').remove();">Download</button>
                </div>
            </div>
        `;

        document.body.appendChild(modal);
        log('✅ File preview modal opened from table');
    }

    // FIXED: Download File from Entity Table - Updated for new storage
    async downloadFileFromTable(table, recordId, fileId) {
        log('📁 Downloading file from entity:', table, recordId, fileId);

        try {
            // Fetch file from new API endpoint
            const response = await fetch(`${this.API_BASE_URL}/files/download/${table}/${recordId}/${fileId}`, {
                headers: {
                    ...(window.dashboardAuth?.token ? { 'Authorization': `Bearer ${window.dashboardAuth.token}` } : {})
                }
            });

            if (!response.ok) {
                throw new Error(`Failed to download: ${response.status}`);
            }

            // Get filename from Content-Disposition header or use default
            const contentDisposition = response.headers.get('Content-Disposition');
            let filename = 'download';
            if (contentDisposition) {
                const match = contentDisposition.match(/filename="(.+)"/);
                if (match) filename = match[1];
            }

            // Get the blob from response
            const blob = await response.blob();

            // Create download URL
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = filename;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);

            this.showToast(`Downloaded: ${filename}`, 'success');
        } catch (error) {
            console.error('❌ Download error:', error);
            this.showToast('Failed to download file: ' + error.message, 'error');
        }
    }

    // FIXED: Delete file from Entity Table - Updated for new storage
    async deleteFileFromTable(table, recordId, fileId) {
        this.showConfirmModal('Delete file?', "This can't be undone.", async () => {
            try {
                await this.apiRequest(`/files/${table}/${recordId}/${fileId}`, 'DELETE');
                this.showToast('File deleted', 'success');
                this.loadRecordFiles(table, recordId);
            } catch (error) {
                console.error('Error deleting file:', error);
            }
        });
    }

    // Helper Methods (from previous solution)
    getFileIcon(fileType) {
        const iconMap = {
            'application/pdf': '📄',
            'application/msword': '📝',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '📝',
            'application/vnd.ms-excel': '📊',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '📊',
            'image/jpeg': '🖼️',
            'image/jpg': '🖼️',
            'image/png': '🖼️',
            'image/gif': '🎞️',
            'image/webp': '🖼️',
            'text/plain': '📄',
            'text/csv': '📊'
        };
        return iconMap[fileType] || '📎';
    }

    getFileTypeDisplay(fileType) {
        return fileType.split('/')[1]?.toUpperCase() || 'FILE';
    }

    formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    // NEW: Truncate text to max length
    truncateText(text, maxLength) {
        if (text == null) return '';
        const str = String(text);
        if (str.length <= maxLength) return str;
        return str.substring(0, maxLength) + '...';
    }

    loadTheme() {
        window.applyTheme?.();
    }

    toggleTheme() {
        const currentTheme = document.documentElement.getAttribute('data-color-scheme') || 'light';
        const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-color-scheme', newTheme);
        localStorage.setItem('theme', newTheme);

        const themeIcon = document.querySelector('.theme-icon');
        if (themeIcon) {
            themeIcon.textContent = newTheme === 'dark' ? '☀️' : '🌙';
        }

        this.showToast(`Switched to ${newTheme} theme`, 'success');
    }

    initializeData() {
        Object.keys(this.tables).forEach(tableName => {
            if (!localStorage.getItem(tableName)) {
                const sampleData = this.sampleData[tableName] || [];
                localStorage.setItem(tableName, JSON.stringify(sampleData));
            }
        });
    }

    showSection(sectionName, options = {}) {
        if (options.memberFilter) this._pendingMemberFilter = options.memberFilter;
        this.currentSection = sectionName;
        const isTable = !!this.tables[sectionName];
        const app = document.getElementById('appContainer');
        if (app) {
            app.dataset.section = sectionName;
            app.dataset.view = sectionName === 'dashboard' ? 'dashboard' : sectionName === 'family-tree' ? 'tree' : 'table';
        }
        document.querySelectorAll('.nav-link').forEach(link => {
            const on = link.dataset.section === sectionName || link.dataset.also === sectionName;
            link.classList.toggle('active', on);
            if (on) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
        });
        document.querySelectorAll('[data-family-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.familyView === sectionName)));
        const family = sectionName === 'family-tree' || sectionName === 'family_members';
        this.setPageMeta(sectionName === 'dashboard' ? 'Home' : family ? 'Family' : (this.tables[sectionName]?.name || ''));
        const hash = `#/${sectionName}${options.openId ? `/${options.openId}` : ''}`;
        if (!options.fromRoute && location.hash !== hash) history.pushState(null, '', hash);

        const search = document.getElementById('tableSearch');
        if (search) search.value = '';
        this.searchTerm = '';
        if (sectionName === 'income_sheet') Object.assign(this.cashState(), NO_CASH_FILTER, { chosen: false, want: options.cashWho || null, more: {} });
        document.querySelector('.column-filter-dropdown')?.remove();
        document.querySelectorAll('.section-content').forEach(s => s.classList.remove('active'));
        document.getElementById('sidebar')?.classList.remove('open');
        document.querySelector('.main-content')?.scrollTo(0, 0);

        if (sectionName === 'dashboard') {
            document.getElementById('dashboard')?.classList.add('active');
            if (!window.dashboardAuth?.token) return Promise.resolve();
            this.updateDashboardStats();
            return this.renderHome();
        }
        if (sectionName === 'family-tree') {
            this.currentTable = 'family_members';
            document.getElementById('familyTreeSection')?.classList.add('active');
            return this.renderFamilyTree();
        }
        if (isTable) {
            this.currentTable = sectionName;
            document.getElementById('tableSection')?.classList.add('active');
            return this.loadTable(sectionName).then(() => {
                if (options.openId && this.currentSection === sectionName) this.viewRecord(options.openId, sectionName);
            });
        }
        return Promise.resolve();
    }

    // NEW: Update Welcome Stats with Animation
    updateWelcomeStats() {
        let totalRecords = 0;
        let activeReminders = 0;

        // Calculate totals
        if (!window.dashboardAuth?.token) {
            this.animateCounter('totalRecords', 0);
            this.animateCounter('activeReminders', 0);
            return;
        }

        this.fetchDashboardStats()
            .then((payload) => {
                const stats = payload?.stats || {};

                activeReminders = stats.activeReminders || 0;

                // Sum of all data tables (exclude files, reminders meta, and activeReminders)
                for (const [key, value] of Object.entries(stats)) {
                    if (['files', 'activeReminders'].includes(key)) continue;
                    totalRecords += Number(value || 0);
                }

                this.animateCounter('totalRecords', totalRecords);
                this.animateCounter('activeReminders', activeReminders);
            })
            .catch((e) => {
                console.error('Error updating welcome stats:', e);
                this.animateCounter('totalRecords', 0);
                this.animateCounter('activeReminders', 0);
            });
    }

    // NEW: Animate Counter with Effects
    animateCounter(elementId, targetValue) {
        const element = document.getElementById(elementId);
        if (!element) return;

        let currentValue = 0;
        const increment = Math.ceil(targetValue / 30);
        const duration = 1500; // 1.5 seconds
        const stepTime = duration / 30;

        const timer = setInterval(() => {
            currentValue += increment;
            if (currentValue >= targetValue) {
                currentValue = targetValue;
                clearInterval(timer);
                // Add completion animation
                element.style.transform = 'scale(1.1)';
                setTimeout(() => {
                    element.style.transform = 'scale(1)';
                }, 200);
            }
            element.textContent = currentValue;
        }, stepTime);
    }

    async loadTable(tableName) {
        const table = this.tables[tableName];
        if (!table) return;
        // Only the latest call may paint: a slow response for a table the user left must not cover the current one.
        const reqId = this._tableReq = (this._tableReq || 0) + 1;
        const stale = () => reqId !== this._tableReq || this.currentTable !== tableName;
        const visible = () => this.currentSection === tableName;

        // Saving a cashflow entry reloads its own page: keep it on screen, so the place in the list isn't lost.
        const section = document.getElementById('tableSection');
        const keep = tableName === 'income_sheet' && !!section?.hasAttribute('data-cf') && !!section.querySelector('.cf');
        if (!keep) {
            this.clearTableChart();
            ['data-sh-view', 'data-pf-view', 'data-cf'].forEach(a => section?.removeAttribute(a));
            if (tableName === 'income_sheet') section?.setAttribute('data-cf', '');
        }
        this.activeFilters = {};
        this._loadError = false;
        this._dataTable = null;
        this._originalTableData = [];
        this.filteredData = [];
        if (this.sortState?.table !== tableName) this.sortState = this.defaultSort(tableName);
        this._cols = this.listColumns(tableName);
        this._animateRows = true;
        this.createTableHeaders(table, tableName);
        const caption = document.getElementById('tableCaption');
        if (caption) caption.textContent = table.name;
        if (!keep) { this.toggleEmptyState(false); this.showSkeleton(); }

        try {
            // Cashflow also needs the saved bank accounts and cards, to list them under whoever holds them.
            const [data, members, saved] = await Promise.all([this.getTableData(tableName), this.getTableData('family_members'),
                tableName === 'income_sheet' ? Promise.all([this.getTableData('banking_details'), this.getTableData('cards')]) : null]);
            if (stale()) return;
            this._familyMembers = members;
            if (saved) this._cashSaved = { banks: saved[0] || [], cards: saved[1] || [] };
            this._dataTable = tableName;
            this._originalTableData = Array.isArray(data) ? [...data] : [];
            if (visible()) this.setPageMeta(table.name, this._originalTableData.length);
            if (this._pendingMemberFilter) {
                // Arriving from a family member: pre-fill the search so the filter is visible and clearable.
                this.searchTerm = this._pendingMemberFilter.toLowerCase().trim();
                const input = document.getElementById('tableSearch');
                if (input) input.value = this._pendingMemberFilter;
                this._pendingMemberFilter = null;
            }
            if (tableName === 'stocks') {
                this.stockQuotes = {};
                await this.applyAllFilters();
                if (stale()) return;
                this.renderStocksSummary(this._originalTableData, { updating: true });
                await this.loadStockQuotes(this._originalTableData);
                if (stale()) return;
                await this.applyAllFilters();
                if (stale()) return;
                this.renderStocksSummary(this._originalTableData);
                return;
            }
            if (tableName === 'income_sheet') this.cashTakeWant();
            await this.applyAllFilters();
            if (stale()) return;
            if (tableName === 'income_sheet') this.renderCashflow(); else this.renderTableSummary(tableName, this._originalTableData);
            if (tableName === 'shareholdings') this.renderCompanyCards(this.filteredData);
        } catch (error) {
            if (stale()) return;
            console.error(`Error loading ${tableName}:`, error);
            this._loadError = true;
            this.filteredData = [];
            const tbody = document.getElementById('tableBody');
            if (tbody) tbody.innerHTML = '';
            this.toggleEmptyState(true);
        }
    }

    // NEW: Clear generic table chart area
    clearTableChart() {
        const chartContainer = document.getElementById('tableChartContainer');
        if (chartContainer) {
            chartContainer.style.display = 'none';
            chartContainer.innerHTML = '';
        }
    }

    createTableHeaders(table, tableName) {
        const thead = document.getElementById('tableHead');
        if (!thead) return;
        const cols = this._cols || this.listColumns(tableName);
        const s = this.sortState || {};
        thead.innerHTML = `<tr>${cols.map(c => {
            const sorted = s.key === c.key && s.dir;
            const aria = sorted ? ` aria-sort="${s.dir > 0 ? 'ascending' : 'descending'}"` : '';
            const arrow = icon(sorted && s.dir < 0 ? 'arrow-down' : 'arrow-up', 'sort-arrow');
            const on = !!this.activeFilters?.[c.f];
            const filter = c.filterable
                ? `<button type="button" class="filter-btn${on ? ' active' : ''}" data-filter="${c.f}" aria-label="Filter ${esc(c.label)}" aria-haspopup="dialog" aria-expanded="false" aria-pressed="${on}">${icon('list-filter')}</button>`
                : '';
            return `<th scope="col" class="${c.num ? 'num' : ''}" data-field="${c.key}" data-priority="${c.p}"${aria}><div class="th-content"><button type="button" class="th-sort" data-sort="${c.key}">${esc(c.label)}${arrow}</button>${filter}</div></th>`;
        }).join('')}<th class="actions-cell"><span class="sr-only">Actions</span></th></tr>`;
        window.refreshIcons?.();
    }

    // NEW: Show column filter dropdown
    showColumnFilter(fieldName) {
        document.querySelector('.column-filter-dropdown')?.remove();
        const col = (this._cols || []).find(c => c.f === fieldName);
        if (!col) return;
        const trigger = document.querySelector(`#tableHead [data-filter="${fieldName}"]`);
        const show = (v) => col.fmt === 'person' ? this.personName(v) : capital(v);
        const values = [...new Set(this.scopedRows().map(r => r[fieldName]).filter(v => !isBlank(v)).map(String))]
            .sort((a, b) => show(a).localeCompare(show(b)));
        const active = this.activeFilters?.[fieldName];
        const dropdown = document.createElement('div');
        dropdown.className = 'column-filter-dropdown';
        dropdown.dataset.field = fieldName;
        dropdown.setAttribute('role', 'dialog');
        dropdown.setAttribute('aria-label', `Filter ${col.label}`);
        dropdown.innerHTML = `
            ${values.length > 8 ? '<div class="filter-search"><input type="text" placeholder="Search" aria-label="Search values"></div>' : ''}
            <div class="filter-options">
                <label class="filter-option"><input type="checkbox" value="__ALL__" ${!active ? 'checked' : ''} onchange="app.toggleAllFilterOptions(this)"><span>All</span></label>
                ${values.map(v => `<label class="filter-option"><input type="checkbox" value="${esc(v)}" ${!active || active.includes(v) ? 'checked' : ''} onchange="app.applyColumnFilter('${fieldName}')"><span>${esc(show(v))}</span></label>`).join('')}
            </div>
            <div class="filter-actions"><button type="button" class="btn btn-ghost btn-sm" onclick="app.clearColumnFilter('${fieldName}')">Clear</button></div>`;
        const th = document.querySelector(`#tableHead th[data-field="${col.key}"]`);
        if (th) {
            const r = th.getBoundingClientRect();
            dropdown.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - 248))}px`;
            dropdown.style.top = `${r.bottom + 4}px`;
        }
        document.body.appendChild(dropdown);
        trigger?.setAttribute('aria-expanded', 'true');
        dropdown.querySelector('input')?.focus();
        dropdown.querySelector('.filter-search input')?.addEventListener('input', (e) => {
            const t = e.target.value.toLowerCase();
            dropdown.querySelectorAll('.filter-option:not(:first-child)').forEach(o => { o.style.display = o.textContent.toLowerCase().includes(t) ? '' : 'none'; });
        });
        setTimeout(() => {
            const close = (e) => {
                if (!dropdown.isConnected) { document.removeEventListener('click', close); return; }
                if (!dropdown.contains(e.target) && !e.target.closest('.filter-btn')) { this.closeColumnFilter(false); document.removeEventListener('click', close); }
            };
            document.addEventListener('click', close);
        }, 0);
    }

    // Helper: Escape HTML to prevent XSS
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    // NEW: Toggle all filter options
    toggleAllFilterOptions(cb) {
        const d = cb.closest('.column-filter-dropdown');
        d.querySelectorAll('.filter-option input:not([value="__ALL__"])').forEach(b => { b.checked = cb.checked; });
        this.applyColumnFilterFromDropdown(d);
    }

    // NEW: Apply column filter from dropdown
    applyColumnFilterFromDropdown(dropdown) {
        if (!dropdown) return;
        const boxes = [...dropdown.querySelectorAll('.filter-option input:not([value="__ALL__"])')];
        const checked = boxes.filter(b => b.checked).map(b => b.value);
        const fieldName = dropdown.dataset.field;
        this.activeFilters = this.activeFilters || {};
        if (checked.length === boxes.length) delete this.activeFilters[fieldName];
        else this.activeFilters[fieldName] = checked;
        const all = dropdown.querySelector('input[value="__ALL__"]');
        if (all) all.checked = checked.length === boxes.length;
        this.applyAllFilters();
    }

    // NEW: Apply column filter
    applyColumnFilter() {
        this.applyColumnFilterFromDropdown(document.querySelector('.column-filter-dropdown'));
    }

    // NEW: Clear column filter
    clearColumnFilter(fieldName) {
        if (this.activeFilters) delete this.activeFilters[fieldName];
        this.closeColumnFilter(true);
        this.applyAllFilters();
    }

    // NEW: Apply all active filters
    // Column filters + search + sort, all in memory over the loaded rows (no refetch).
    // Column filters + search + sort, all in memory over the loaded rows (no refetch).
    async applyAllFilters() {
        let rows = [...this.scopedRows()];
        for (const [f, allowed] of Object.entries(this.activeFilters || {})) {
            rows = rows.filter(r => allowed.includes(String(r[f] ?? '')));
        }
        if (this.searchTerm) rows = rows.filter(r => this.searchText(r).includes(this.searchTerm));
        const s = this.sortState;
        if (s?.key) {
            const col = (this._cols || []).find(c => c.key === s.key) || { key: s.key, f: s.key, fmt: 'text' };
            rows.sort((a, b) => {
                const va = this.sortValue(col, a), vb = this.sortValue(col, b);
                if (va === null && vb === null) return 0;
                if (va === null) return 1;   // blanks always last
                if (vb === null) return -1;
                return s.dir * (typeof va === 'string' || typeof vb === 'string' ? String(va).localeCompare(String(vb)) : va - vb);
            });
        }
        this.filteredData = rows;
        this.currentPage = 1;
        const count = document.getElementById('cfCount');
        if (count) count.textContent = rows.length.toLocaleString('en-IN');
        document.querySelectorAll('#tableHead .filter-btn').forEach(b => {
            const on = !!this.activeFilters?.[b.dataset.filter];
            b.classList.toggle('active', on);
            b.setAttribute('aria-pressed', String(on));
        });
        const narrowed = this.searchTerm || Object.keys(this.activeFilters || {}).length;
        this.announce(narrowed ? `${rows.length} result${rows.length === 1 ? '' : 's'}` : '');
        await this.renderTableData();
        if (this.currentTable === 'shareholdings') this.renderCompanyCards(this.filteredData);
        if (this.currentTable === 'personal_info') this.renderProfiles(this.filteredData);
    }

    async renderTableData() {
        const tbody = document.getElementById('tableBody');
        const name = this.currentTable;
        if (!tbody || !name || !this.tables[name] || this._dataTable !== name) return;
        const cols = this._cols || this.listColumns(name);
        const perPage = name === 'stocks' ? Math.max(this.filteredData.length, 1) : this.recordsPerPage;
        const start = (this.currentPage - 1) * perPage;
        const pageData = this.filteredData.slice(start, start + perPage);
        if (!pageData.length) {
            tbody.innerHTML = '';
            this.toggleEmptyState(true);
            this.updatePagination();
            return;
        }
        this.toggleEmptyState(false);

        const byMonth = name === 'income_sheet' && this.sortState?.key === 'entry_date';
        let html = '', lastMonth = null, rowIndex = 0;
        for (const row of pageData) {
            if (byMonth) {
                const d = parseDate(row.entry_date);
                const m = d ? `${d.getFullYear()}-${d.getMonth()}` : '';
                if (m !== lastMonth) { lastMonth = m; html += this.monthGroupRow(d, cols.length + 1); }
            }
            const muted = (name === 'family_members' && (row.is_alive === false || row.is_alive === 'No'))
                || (name === 'reminders' && ['Completed', 'Cancelled'].includes(row.status))
                || (name === 'loans' && ['Closed'].includes(row.loan_status))
                || (name === 'stocks' && row.status === 'Sold');
            const enter = this._animateRows && rowIndex < 14 ? ` style="--i:${rowIndex}"` : '';
            rowIndex++;
            html += `<tr data-id="${esc(row.id)}" tabindex="0"${muted ? ' class="is-muted"' : ''}${enter}>${cols.map(c => this.renderCell(c, row)).join('')}${this.rowActions(row)}</tr>`;
        }
        tbody.classList.toggle('rows-entering', !!this._animateRows);
        this._animateRows = false;
        tbody.innerHTML = html;
        window.refreshIcons?.();
        this.updatePagination();
    }

    // ─── Stocks portfolio: live quotes + computed P&L ────────────────
    async loadStockQuotes(data) {
        this.stockQuotes = {};
        this.stockQuotes = await this.fetchStockQuotes(data);
    }

    _stockCalc(record, quotes = this.stockQuotes) {
        const symbol = (record.stock_name || '').trim();
        const q = quotes ? quotes[symbol.toUpperCase()] : null;
        const livePrice = q && q.price != null ? Number(q.price) : null;
        const manualPrice = (record.value != null && record.value !== '') ? Number(record.value) : null;
        const price = livePrice != null ? livePrice : manualPrice;
        const shares = Number(record.quantity) || 0;
        const holdPrice = (record.at_price != null && record.at_price !== '') ? Number(record.at_price) : null;
        const currentValue = price != null ? price * shares : null;
        const holdValue = holdPrice != null ? holdPrice * shares : null;
        const pnl = (currentValue != null && holdValue != null) ? currentValue - holdValue : null;
        return {
            symbol, name: record.name || '', shares, price, livePrice, manualPrice, holdPrice,
            currentValue, holdValue, pnl,
            change: q && q.change != null ? Number(q.change) : null,
            changePct: q && q.changePercent != null ? Number(q.changePercent) : null,
        };
    }

    _money(n) {
        if (n == null || isNaN(n)) return '—';
        return '₹' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    _num(n, dec = 2) {
        if (n == null || isNaN(n)) return '—';
        return Number(n).toLocaleString('en-IN', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    }


    renderStocksSummary(data, { updating = false } = {}) {
        const box = document.getElementById('tableChartContainer');
        if (!box || !(data || []).length) return;
        const t = this.portfolioTotals(data);
        // Full rupees on wide screens, lakh/crore on phones.
        const both = (v, o = {}) => `<span class="full">${money(v, o)}</span><span class="compact">${money(v, { ...o, compact: true })}</span>`;
        box.style.display = 'block';
        box.innerHTML = `<div class="kpis kpi-cards">
            ${kpi('Value', both(t.current), t.today != null ? `${money(t.today, { signed: true })} today` : '')}
            ${kpi('Invested', both(t.invested))}
            ${kpi('P&amp;L', both(t.pnl, { signed: true }), t.pnlPct != null ? pct(t.pnlPct, { signed: true }) : '')}
        </div>`;
        const st = document.getElementById('pageStatus');
        if (st && this.currentSection === 'stocks') {
            st.innerHTML = updating ? '<span class="status-dot"></span>Updating'
                : t.live === t.total ? '<span class="status-dot pos"></span>Live'
                    : t.live ? `<span class="status-dot warn"></span>${t.live}/${t.total} live`
                        : '<span class="status-dot"></span>Prices delayed';
        }
    }

    sortStocks(key) {
        this.sortBy(key);
    }

    // NEW: Update pagination controls
    updatePagination() {
        const perPage = this.currentTable === 'stocks' ? Math.max(this.filteredData.length, 1) : this.recordsPerPage;
        const total = this.filteredData.length;
        const pages = Math.ceil(total / perPage) || 1;
        const first = total ? (this.currentPage - 1) * perPage + 1 : 0;
        const last = Math.min(this.currentPage * perPage, total);
        const bar = document.querySelector('#tableSection .pagination');
        if (bar) bar.style.display = pages > 1 ? '' : 'none';
        const info = document.getElementById('paginationInfo');
        if (info) info.textContent = `${first}–${last} of ${total}`;
        [['firstPage', this.currentPage <= 1], ['prevPage', this.currentPage <= 1], ['nextPage', this.currentPage >= pages], ['lastPage', this.currentPage >= pages]]
            .forEach(([id, off]) => { const b = document.getElementById(id); if (b) b.disabled = off; });
    }

    // NEW: Go to specific page
    async goToPage(page) {
        const totalPages = Math.ceil(this.filteredData.length / this.recordsPerPage) || 1;

        if (page < 1) page = 1;
        if (page > totalPages) page = totalPages;

        this.currentPage = page;
        await this.renderTableData();
    }

    // NEW: Toggle empty state visibility
    toggleEmptyState(show) {
        const empty = document.getElementById('emptyState');
        const wrap = document.querySelector('#tableSection .table-container');
        const pager = document.querySelector('#tableSection .pagination');
        if (wrap) wrap.style.display = show ? 'none' : '';
        if (pager && show) pager.style.display = 'none';
        if (!empty) return;
        empty.style.display = show ? 'flex' : 'none';
        if (!show) return;
        const table = this.tables[this.currentTable];
        const text = document.getElementById('emptyStateText');
        const btn = document.getElementById('emptyStateBtn');
        if (!text || !btn) return;
        const noneInView = this.currentTable === 'income_sheet' && !this._loadError && !!this._originalTableData?.length && !this.cashModel().rows.length;
        btn.hidden = noneInView;
        if (noneInView) {
            text.textContent = 'No entries yet';
        } else if (this._loadError) {
            text.textContent = `Couldn't load ${(table?.name || 'records').toLowerCase()}`;
            btn.textContent = 'Retry';
            btn.onclick = () => this.loadTable(this.currentTable);
        } else if ((this._originalTableData || []).length) {
            text.textContent = this.searchTerm ? `No results for “${this.searchTerm}”` : 'No matches';
            btn.textContent = 'Clear';
            btn.onclick = () => this.clearSearchAndFilters();
        } else {
            text.textContent = `No ${(table?.name || 'records').toLowerCase()} yet`;
            btn.textContent = `New ${VIEW[this.currentTable]?.noun || 'record'}`;
            btn.onclick = () => this.showRecordForm();
        }
    }

    // NEW: Simple Shareholdings Bar Chart (Company vs %)
    // One bar per company: your stake (accent), the rest of the family (lighter), everyone else (track).
    // One bar per company: your stake (accent), the rest of the family (lighter), everyone else (track).
    // One bar per company: your stake (accent), the rest of the family (lighter), everyone else (track).

    // COMPLETELY NEW: Working Family Tree System
    showFamilyTreeSection() {
        log('🌳 Showing Family Tree section...');

        const familyTreeSection = document.getElementById('familyTreeSection');
        const pageTitle = document.getElementById('pageTitle');

        if (pageTitle) pageTitle.textContent = 'Family Tree';

        // Hide all sections and show family tree
        document.querySelectorAll('.section-content').forEach(section => {
            section.classList.remove('active');
        });

        if (familyTreeSection) {
            familyTreeSection.classList.add('active');
            this.renderFamilyTree();
        }
    }

    // COMPLETELY NEW: Render Family Tree with Real Data
    async renderFamilyTree() {
        const box = document.getElementById('familyTreeSection');
        if (!box) return;
        try {
            const [members, stocks, properties, shareholdings, assets] = await Promise.all(
                ['family_members', 'stocks', 'properties', 'shareholdings', 'assets'].map(t => this.getTableData(t)));
            this._familyMembers = members;
            if (this.currentSection === 'family-tree') this.setPageMeta('Family', members.length || '');
            if (!members.length) { box.innerHTML = this.renderEmptyFamilyTree(); return; }
            const wealth = this.familyWealth({ stocks, properties, shareholdings, assets });
            box.innerHTML = this.renderFamilyTreeChart(members, wealth);
            window.refreshIcons?.();
            requestAnimationFrame(() => this.drawFamilyLinks());
        } catch (error) {
            console.error('Error rendering family tree:', error);
            box.innerHTML = '<div class="empty-state"><p>Couldn\'t load family</p><button type="button" class="btn btn-secondary" onclick="app.renderFamilyTree()">Retry</button></div>';
        }
    }

    // NEW: Empty Family Tree
    renderEmptyFamilyTree() {
        return '<div class="empty-state"><p>No family yet</p><button type="button" class="btn btn-secondary" onclick="app.addSelfToFamily()">Add yourself</button></div>';
    }

    // NEW: Working Family Tree Chart
    renderFamilyTreeChart(members, wealth = new Map()) {
        const gens = this.organizeFamilyByGeneration(members);
        const rel = (m) => String(m.relationship || '').toLowerCase();
        const genHueOf = { '1': 'slate', '2': 'violet', '3': 'blue', '4': 'green', '5': 'amber' };
        // Couples sit together: grandparents (in order), father+mother, self+spouse.
        const pairUp = (list, a, b) => {
            const left = list.filter(m => a.includes(rel(m))), right = list.filter(m => b.includes(rel(m)));
            const pairs = [];
            while (left.length && right.length) pairs.push([left.shift(), right.shift()]);
            const used = new Set(pairs.flat());
            return [...pairs, ...list.filter(m => !used.has(m)).map(m => [m])];
        };
        const groupsFor = (g, list) => g === '1' ? pairUp(list, ['grandfather'], ['grandmother'])
            : g === '2' ? pairUp(list, ['father'], ['mother'])
                : g === '3' ? pairUp(list, ['self'], ['spouse'])
                    : list.map(m => [m]);

        // Strip: members, generations, next birthday, family wealth.
        const alive = members.filter(m => m.is_alive !== false && m.is_alive !== 'No');
        const gensUsed = Object.keys(gens).filter(g => g !== '5' && gens[g].length).length;
        const bdays = alive.map(m => ({ m, n: this.daysToBirthday(m.date_of_birth) })).filter(x => x.n !== null).sort((a, b) => a.n - b.n);
        const next = bdays[0];
        const total = [...wealth.values()].reduce((a, v) => a + v, 0);
        const stat = (ic, color, label, value) => `<div class="fam-stat">${chipIcon(ic, color)}<span><span class="fam-stat-label">${label}</span><span class="fam-stat-value">${value}</span></span></div>`;
        const strip = `<div class="fam-stats">
            ${stat('users', 'blue', 'Members', alive.length)}
            ${stat('git-fork', 'violet', 'Generations', gensUsed || 1)}
            ${next ? stat('cake', 'rose', 'Next birthday', `${esc(String(next.m.name || '').split(/\s+/)[0])} · ${next.n === 0 ? 'Today!' : esc(relDay(this.nextBirthday(next.m.date_of_birth)))}`) : ''}
            ${total ? stat('gem', 'green', 'Family holds', money(total, { compact: true })) : ''}
        </div>`;

        const tree = Object.keys(gens).sort().filter(g => gens[g].length).map((g, gi) => {
            const groups = groupsFor(g, gens[g]).map(group => group.length === 2
                ? `<div class="ft-couple">${this.renderFamilyMemberCard(group[0], wealth)}<span class="ft-heart" aria-hidden="true">${icon('heart')}</span>${this.renderFamilyMemberCard(group[1], wealth)}</div>`
                : this.renderFamilyMemberCard(group[0], wealth)).join('');
            return `<div class="ft-gen" data-gen="${g}" style="--g:${gi}"><div class="ft-gen-title c-${genHueOf[g]}">${this.getGenerationTitle(g)}</div><div class="ft-row">${groups}</div></div>`;
        }).join('');
        return `${strip}<div class="ftree">${tree}</div>`;
    }

    // NEW: Organize Family by Generation
    organizeFamilyByGeneration(familyData) {
        // Keys sort top-down: oldest generation first.
        const generations = {
            '1': [], // Grandparents
            '2': [], // Parents
            '3': [], // Self, spouse, siblings
            '4': [], // Children
            '5': []  // Others
        };

        familyData.forEach(member => {
            const relationship = (member.relationship || '').toLowerCase();

            if (['grandfather', 'grandmother'].includes(relationship)) {
                generations['1'].push(member);
            } else if (['father', 'mother'].includes(relationship)) {
                generations['2'].push(member);
            } else if (['self', 'spouse', 'brother', 'sister'].includes(relationship)) {
                generations['3'].push(member);
            } else if (['son', 'daughter'].includes(relationship)) {
                generations['4'].push(member);
            } else {
                generations['5'].push(member);
            }
        });

        return generations;
    }

    // NEW: Get Generation Title
    getGenerationTitle(generation) {
        const titles = {
            '1': 'Grandparents',
            '2': 'Parents',
            '3': 'You',
            '4': 'Children',
            '5': 'Extended family'
        };
        return titles[generation] || 'Family Members';
    }

    // NEW: Render Family Member Card
    renderFamilyMemberCard(m, wealth = new Map()) {
        const alive = m.is_alive !== false && m.is_alive !== 'No';
        const age = ageOf(m.date_of_birth);
        const born = parseDate(m.date_of_birth);
        const meta = [m.relationship, alive ? age : (born ? `b. ${born.getFullYear()}` : null)].filter(x => !isBlank(x)).join(' · ');
        const self = (m.relationship || '').toLowerCase() === 'self';
        const holds = wealth.get(String(m.id));
        const n = alive ? this.daysToBirthday(m.date_of_birth) : null;
        const bday = n !== null && n <= 30
            ? `<span class="ft-bday${n === 0 ? ' is-today' : ''}">${icon('cake')}${n === 0 ? 'Birthday today!' : esc(relDay(this.nextBirthday(m.date_of_birth)))}</span>` : '';
        return `<button type="button" class="member-card ft-card${self ? ' self' : ''}${alive ? '' : ' deceased'}${n === 0 ? ' bday-today' : ''}" data-member="${esc(m.id)}" data-mid="${esc(m.id)}">`
            + `<span class="ft-avatar c-${genHue(m.relationship)}" aria-hidden="true">${esc(initials(m.name))}</span>`
            + `<span class="ft-name">${esc(m.name)}${alive ? '' : ' <span aria-hidden="true">†</span><span class="sr-only">(deceased)</span>'}</span>`
            + `<span class="ft-meta">${esc(meta)}</span>`
            + (holds ? `<span class="ft-wealth" title="Linked stocks, property, shares and assets">${money(holds, { compact: true })}</span>` : '')
            + bday + `</button>`;
    }

    // NEW: Show Family Member Details Modal
    async showFamilyMemberDetails(memberId) {
        this.currentTable = 'family_members';
        await this.viewRecord(memberId, 'family_members');
    }

    // NEW: Show Family Details Modal

    // NEW: Close Family Details Modal
    closeFamilyDetailsModal() {
        this.closeModal();
    }

    // NEW: Fetch linked data for family member
    async fetchLinkedMemberData(memberId, memberName, { showLoader = true } = {}) {
        log('🔗 Fetching linked data for:', memberName);

        const linkedData = {
            properties: [],
            policies: [],
            assets: [],
            banking: [],
            stocks: [],
            shareholdings: [],
            loans: [],
            cards: []
        };

        if (!memberId && !memberName) return linkedData;

        try {
            const [properties, policies, assets, banking, stocks, shareholdings, loans, cards] = await Promise.all(
                ['properties', 'policies', 'assets', 'banking_details', 'stocks', 'shareholdings', 'loans', 'cards']
                    .map(t => this.getTableData(t, { showLoader })));

            // Filter by name match (case insensitive)
            const normalizedName = (memberName || '').toLowerCase().trim();
            const normalizedMemberId = memberId ? String(memberId) : '';

            linkedData.properties = (properties || []).filter(p => {
                if (p.family_member_id && normalizedMemberId) return String(p.family_member_id) === normalizedMemberId;
                return normalizedName && (
                    (p.property_holder_name || '').toLowerCase().includes(normalizedName) ||
                    (p.owner_user || '').toLowerCase().includes(normalizedName) ||
                    (p.name || '').toLowerCase().includes(normalizedName)
                );
            });

            linkedData.policies = (policies || []).filter(p => {
                if (p.family_member_id && normalizedMemberId) return String(p.family_member_id) === normalizedMemberId;
                return normalizedName && (
                    (p.insured_person_name || '').toLowerCase().includes(normalizedName) ||
                    (p.name || '').toLowerCase().includes(normalizedName) ||
                    (p.nominees || '').toLowerCase().includes(normalizedName)
                );
            });

            linkedData.assets = (assets || []).filter(a => {
                if (a.family_member_id && normalizedMemberId) return String(a.family_member_id) === normalizedMemberId;
                return normalizedName && (
                    (a.name || '').toLowerCase().includes(normalizedName) ||
                    (a.owner_user || '').toLowerCase().includes(normalizedName)
                );
            });

            linkedData.banking = (banking || []).filter(b => {
                if (b.family_member_id && normalizedMemberId) return String(b.family_member_id) === normalizedMemberId;
                return normalizedName && (
                    (b.account_holder || '').toLowerCase().includes(normalizedName) ||
                    (b.name || '').toLowerCase().includes(normalizedName)
                );
            });

            linkedData.stocks = (stocks || []).filter(s => {
                if (s.family_member_id && normalizedMemberId) return String(s.family_member_id) === normalizedMemberId;
                return normalizedName && (
                    (s.name || '').toLowerCase().includes(normalizedName) ||
                    (s.entity_name || '').toLowerCase().includes(normalizedName)
                );
            });

            linkedData.shareholdings = (shareholdings || []).filter(sh => {
                if (sh.family_member_id && normalizedMemberId) return String(sh.family_member_id) === normalizedMemberId;
                return normalizedName && (
                    (sh.holder_name || '').toLowerCase().includes(normalizedName) ||
                    (sh.name || '').toLowerCase().includes(normalizedName)
                );
            });

            linkedData.loans = (loans || []).filter(l => {
                if (l.family_member_id && normalizedMemberId) return String(l.family_member_id) === normalizedMemberId;
                return normalizedName && (
                    (l.borrower_name || '').toLowerCase().includes(normalizedName) ||
                    (l.lender_name || '').toLowerCase().includes(normalizedName) ||
                    (l.name || '').toLowerCase().includes(normalizedName) ||
                    (l.guarantor || '').toLowerCase().includes(normalizedName)
                );
            });

            linkedData.cards = (cards || []).filter(c => {
                if (c.family_member_id && normalizedMemberId) return String(c.family_member_id) === normalizedMemberId;
                return normalizedName && (
                    (c.card_holder_name || '').toLowerCase().includes(normalizedName)
                );
            });

            log('🔗 Linked data found:', {
                properties: linkedData.properties.length,
                policies: linkedData.policies.length,
                assets: linkedData.assets.length,
                banking: linkedData.banking.length,
                stocks: linkedData.stocks.length,
                shareholdings: linkedData.shareholdings.length,
                loans: linkedData.loans.length,
                cards: linkedData.cards.length
            });

        } catch (error) {
            console.error('Error fetching linked data:', error);
        }

        return linkedData;
    }

    // NEW: Format currency helper

    // NEW: Render linked data sections
    renderLinkedDataSections(linked) {
        const map = { properties: 'properties', policies: 'policies', assets: 'assets', banking: 'banking_details', stocks: 'stocks', shareholdings: 'shareholdings', loans: 'loans', cards: 'cards' };
        const amount = (t, r) => ({
            properties: () => money(r.property_value), assets: () => money(toNum(r.current_value) ?? toNum(r.purchase_price)),
            stocks: () => money(this._stockCalc(r).currentValue), shareholdings: () => money(r.current_value), loans: () => money(r.loan_amount),
            policies: () => money(toNum(r.death_sum_assured) ?? toNum(r.sum_insured)), banking_details: () => masked(r.account_number), cards: () => masked(r.card_number),
        }[t] || (() => ''))();
        const rows = Object.entries(map).flatMap(([k, t]) => (linked[k] || []).map(r =>
            `<button type="button" class="linked-row" data-open="${t}:${esc(r.id)}"><span class="linked-kind">${esc(this.tables[t].name)}</span><span class="linked-title">${esc(this.recordTitle(t, r))}</span><span class="list-meta">${amount(t, r)}</span></button>`));
        return rows.length ? rows.join('') : '<div class="list-empty">Nothing linked</div>';
    }

    // Helper: Show section with member filter (for inline onclick handlers)
    showSectionWithMemberFilter(sectionName, memberName) {
        log('📌 Showing section with member filter:', sectionName, memberName);
        this.showSection(sectionName, { memberFilter: memberName });
    }

    // NEW: View record by type (helper for linked items)
    viewRecordByType(tableName, recordId) {
        return this.openRecord(tableName, recordId);
    }

    // NEW: Calculate Age
    calculateAge(birthDate) {
        const birth = new Date(birthDate);
        const today = new Date();
        let age = today.getFullYear() - birth.getFullYear();
        const monthDiff = today.getMonth() - birth.getMonth();

        if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
            age--;
        }

        return age;
    }

    // NEW: Get Family Member Icon

    // NEW: Add Self to Family
    async addSelfToFamily() {
        this.currentTable = 'family_members';
        await this.showRecordForm();
        const rel = document.getElementById('relationship');
        if (rel) rel.value = 'Self';
    }

    // NEW: Add Family Member
    addFamilyMember() {
        this.currentTable = 'family_members';
        return this.showRecordForm();
    }

    // NEW: View Family Member
    viewFamilyMember(memberId) {
        return this.viewRecord(memberId, 'family_members');
    }

    // NEW: Edit Family Member  
    editFamilyMember(memberId) {
        this.currentTable = 'family_members';
        return this.showRecordForm(memberId);
    }

    async deleteFamilyMember(memberId) {
        this.showConfirmModal(
            'Remove Family Member',
            'Are you sure you want to remove this family member from your tree?',
            async () => {
                try {
                    await this.apiRequest(`/api/family_members/${memberId}`, 'DELETE');

                    this.showToast('Family member removed successfully', 'success');
                    this.renderFamilyTree();
                    this.updateDashboardStats();
                } catch (error) {
                    console.error('Error deleting family member:', error);
                    this.showToast('Failed to remove family member', 'error');
                }
            }
        );
    }

    backupAllData() {
        const allData = {};
        let totalRecords = 0;
    }

    // Reads go through a 30 s cache so screens paint instantly; any write (apiRequest non-GET) clears it.
    async getTableData(tableName, { showLoader = false, fresh = false } = {}) {
        if (!window.dashboardAuth?.token) return [];
        this._tableCache = this._tableCache || new Map();
        const hit = this._tableCache.get(tableName);
        if (!fresh && hit && Date.now() - hit.ts < 30000) return hit.promise;
        const promise = this.fetchAllRows(tableName, showLoader);
        this._tableCache.set(tableName, { ts: Date.now(), promise });
        try {
            return await promise;
        } catch (error) {
            this._tableCache.delete(tableName);
            console.error(`Error loading ${tableName}:`, error);
            return [];
        }
    }

    // The API returns at most 500 rows a page: read the rest in parallel. A row added meanwhile can shift a page, so ids are de-duplicated.
    async fetchAllRows(tableName, showLoader) {
        const get = (url) => this.apiRequest(url, 'GET', null, { showLoader });
        if (tableName === 'files') return get('/files').then(r => r.data || r.files || []);
        const url = `/api/${tableName}?limit=500`;
        const first = await get(url);
        const pages = first.pagination?.totalPages || 1;
        if (pages < 2) return first.data || [];
        const more = await Promise.all(Array.from({ length: pages - 1 }, (_, i) => get(`${url}&page=${i + 2}`)));
        return [...new Map([first, ...more].flatMap(r => r.data || []).map(r => [r.id, r])).values()];
    }

    async fetchDashboardStats({ force = false } = {}) {
        if (!window.dashboardAuth?.token) return null;

        const now = Date.now();
        const ttlMs = 10_000;
        this._dashboardStatsCache = this._dashboardStatsCache || { ts: 0, value: null, promise: null };

        if (!force && this._dashboardStatsCache.value && (now - this._dashboardStatsCache.ts) < ttlMs) {
            return this._dashboardStatsCache.value;
        }

        if (this._dashboardStatsCache.promise) {
            return this._dashboardStatsCache.promise;
        }

        this._dashboardStatsCache.promise = (async () => {
            const result = await this.apiRequest('/api/dashboard/stats');
            const value = {
                stats: result.stats || {},
                upcomingReminders: Array.isArray(result.upcomingReminders) ? result.upcomingReminders : []
            };
            this._dashboardStatsCache = { ts: Date.now(), value, promise: null };
            return value;
        })().catch((e) => {
            this._dashboardStatsCache.promise = null;
            throw e;
        });

        return this._dashboardStatsCache.promise;
    }

    saveTableData(tableName, data) {
        log('saveTableData is deprecated - data is now saved to PostgreSQL automatically');
        return true;
    }

    async updateDashboardStats() {
        try {
            const payload = await this.fetchDashboardStats();
            const stats = payload?.stats || {};

            // Update counts for each table card (these are table names)
            Object.keys(this.tables).forEach(tableName => {
                const countElement = document.getElementById(`${tableName}_count`);
                if (countElement && stats[tableName] !== undefined) {
                    countElement.textContent = stats[tableName];
                }
            });

            this.refreshDueBadge();

            // Sidebar Reminders count = what's still to do, not every row ever.
            const remindersCount = document.getElementById('reminders_count');
            if (remindersCount && stats.activeReminders !== undefined) remindersCount.textContent = stats.activeReminders || '';

            // Files count & active reminders (welcome cards)
            const filesCountEl = document.getElementById('files_count');
            if (filesCountEl && stats.files !== undefined) {
                filesCountEl.textContent = stats.files;
            }
        } catch (error) {
            console.error('Error updating dashboard stats:', error);
        }
    }

    async loadExistingFiles(recordId) {
        try {
            // Fetch files from PostgreSQL API
            const result = await this.apiRequest(`/files/record/${this.currentTable}/${recordId}`);
            const recordFiles = result.files || [];

            // Convert file records to uploadedFiles format
            this.uploadedFiles = recordFiles.map(file => ({
                id: file.id,
                name: file.file_name,
                size: file.file_size || 0,
                type: file.mime_type || file.file_type || 'application/octet-stream',
                dataUrl: null, // Will be fetched from API when needed
                previewReady: (file.mime_type || file.file_type || '').startsWith('image/'), // Images are ready
                isReady: true, // Existing files are always ready
                isExisting: true
            }));

            log(`✅ Loaded ${recordFiles.length} existing files for record ${recordId}`);
        } catch (error) {
            console.error('❌ Error loading existing files:', error);
            this.uploadedFiles = [];
        }
    }

    async generateFormFields(fields, recordId) {
        const box = document.getElementById('formFields');
        if (!box) return;
        const tableName = this.currentTable;
        const record = recordId ? (await this.findRecord(tableName, recordId)) || {} : {};
        const byName = Object.fromEntries(fields.map(f => [f.name, f]));
        const groups = this.fieldGroups(tableName);
        const titled = groups.length > 1;
        box.innerHTML = groups.map(([title, names, opts], gi) => {
            const gid = `g${gi}`;
            const present = names.filter(n => byName[n]);
            let head = '';
            if (titled && title) {
                if (opts.collapsed) {
                    // Optional group: closed until opened, or open when the record already has values in it.
                    const open = present.some(n => !isBlank(record[n]));
                    head = `<button type="button" class="form-section form-section-toggle" data-group="${gid}" data-toggle-group="${gid}" aria-expanded="${open}">${esc(title)}${icon('chevron-down')}</button>`;
                    return head + present.map(n => this.formGroup(tableName, byName[n], record, gid, !open)).join('');
                }
                const when = opts.when ? ` data-when="${opts.when[0]}=${opts.when[1]}"` : '';
                head = `<div class="form-section" data-group="${gid}"${when}>${esc(title)}</div>`;
            }
            return head + present.map(n => this.formGroup(tableName, byName[n], record, gid)).join('');
        }).join('');
        if (!recordId && tableName === 'income_sheet') {
            const d = document.getElementById('entry_date');
            if (d && !d.value) { const t = new Date(); d.value = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; }
            // A new entry belongs to the account on screen, or it would vanish from the page it was added on.
            const { account } = this.cashPick(), n = document.getElementById('notes');
            if (n && !n.value && account && account.name !== NO_ACCOUNT) n.value = `${account.card ? 'Card' : 'Account'}: ${account.name}`;
        }
        window.refreshIcons?.();
        this.applyFormConditions();
        await this.populateFamilyMemberSelect();
    }

    async populateFamilyMemberSelect() {
        const selects = document.querySelectorAll('#formFields select[data-family-select]');
        if (!selects.length) return;
        const members = await this.getTableData('family_members');
        const self = this.currentTable === 'family_members' ? String(this.editingRecord || '') : '';
        selects.forEach(sel => {
            const current = sel.dataset.value || '';
            sel.innerHTML = '<option value="">—</option>' + (members || [])
                .filter(m => String(m.id) !== self)
                .map(m => `<option value="${esc(m.id)}">${esc(m.name || 'Unnamed')}${m.relationship ? ` (${esc(m.relationship)})` : ''}</option>`).join('');
            sel.value = current;
        });
    }

    updateFileUploadSection() {
        const uploadedFilesDiv = document.getElementById('uploadedFiles');
        const filesListDiv = document.getElementById('filesList');

        // ... existing code ...
    }

    generateFieldInput(field, value) {
        const common = `id="${field.name}" name="${field.name}" class="form-input"${field.required ? ' required' : ''}`;
        const v = esc(value);
        switch (field.type) {
            case 'family_member_select':
                return `<select ${common} data-family-select data-value="${v}"><option value="">—</option></select>`;
            case 'textarea':
                return `<textarea ${common} rows="3">${v}</textarea>`;
            case 'select': {
                const list = (field.options || []).map(o => typeof o === 'object' ? o : { value: o, label: o });
                // Keep a stored value that isn't in the list, so saving an edit never wipes it.
                if (!isBlank(value) && !list.some(o => String(o.value).toLowerCase() === String(value).toLowerCase())) list.push({ value, label: value });
                const option = (o) => `<option value="${esc(o.value)}"${String(value).toLowerCase() === String(o.value).toLowerCase() ? ' selected' : ''}>${esc(o.label)}</option>`;
                const opts = list.filter(o => !o.group).map(option).join('')
                    + [...new Set(list.map(o => o.group).filter(Boolean))].map(g => `<optgroup label="${esc(g)}">${list.filter(o => o.group === g).map(option).join('')}</optgroup>`).join('');
                const fam = field.name === 'family_member_id' ? ` data-family-select data-value="${v}"` : '';
                return `<select ${common}${fam}><option value="">—</option>${opts}</select>`;
            }
            case 'number':
                return `<input type="number" ${common} value="${v}" inputmode="decimal"${field.step ? ` step="${field.step}"` : ''}${field.min != null ? ` min="${field.min}"` : ''}${field.max != null ? ` max="${field.max}"` : ''}>`;
            case 'file':
                return `<div class="file-upload-wrapper"><input type="file" ${common} accept="${esc(field.accept || '*')}"${field.multiple ? ' multiple' : ''} onchange="window.app.handleFileSelect(this, '${field.name}')"><div class="file-list" id="file-list-${field.name}"></div></div>`;
            default:
                return `<input type="${field.type}" ${common} value="${v}"${field.placeholder ? ` placeholder="${esc(field.placeholder)}"` : ''}${field.type === 'password' ? ' autocomplete="new-password"' : ''}>`;
        }
    }

    // Show record form modal (add or edit)
    async showRecordForm(recordId = null) {
        const tableName = this.currentTable;
        const table = this.tables[tableName];
        if (!table) return;
        if (recordId && isStatement(tableName, await this.findRecord(tableName, recordId))) return this.viewRecord(recordId);
        const noun = VIEW[tableName]?.noun || 'record';
        this.editingRecord = recordId;
        this.isEditMode = !!recordId;
        document.getElementById('modalTitle').textContent = recordId ? `Edit ${noun}` : `New ${noun}`;
        document.getElementById('saveBtnText').textContent = recordId ? 'Save' : `Add ${noun}`;
        document.getElementById('modalHeaderActions').innerHTML = '';
        document.getElementById('recordForm')?.reset();
        await this.generateFormFields(table.fields, recordId);
        if (VIEW[tableName]?.lazySecrets && recordId) {
            // Saved secrets never come back to the form: blank keeps them (the server skips blank secrets).
            const rec = await this.findRecord(tableName, recordId);
            (rec?._secret || []).forEach(n => { const el = document.getElementById(n); if (el) el.placeholder = 'Saved · leave blank to keep'; });
        }
        if (tableName === 'reminders' && recordId) {
            const fileField = table.fields.find(f => f.type === 'file');
            if (fileField) await this.loadReminderFiles(recordId, fileField.name);
        }
        this.showModal();
    }

    // Load record data into form for editing
    loadRecordIntoForm(recordId) {
        return this.showRecordForm(recordId);
    }

    // View record details
    // View record details in a beautiful card-style display
    // A record opens as a right-hand sheet: title, key facts, grouped fields, files, linked records.
    // A record opens as a right-hand sheet: title, key facts, grouped fields, files, linked records.
    async viewRecord(recordId, tableName = this.currentTable) {
        const table = this.tables[tableName];
        if (!table) return;
        const record = await this.findRecord(tableName, recordId);
        if (!record) { this.showToast('Record not found', 'error'); return; }
        this.currentTable = tableName;
        this._viewing = { table: tableName, id: record.id };
        this._secrets = new Map();
        this._revealed = null;
        if (!this._familyMembers?.length) this._familyMembers = await this.getTableData('family_members');

        const title = this.recordTitle(tableName, record);
        const groups = this.fieldGroups(tableName).map(([name, names]) => {
            const rows = names.map(n => this.sheetRow(tableName, n, record, title)).join('');
            return rows ? `${name ? `<h4 class="sheet-section-title">${esc(name)}</h4>` : ''}<dl class="kv">${rows}</dl>` : '';
        }).join('');
        const edited = record.updated_at && record.updated_at !== record.created_at ? `Edited ${timeAgo(record.updated_at)}` : '';
        const meta = [record.created_at && `Added ${fmtDate(record.created_at, { year: 'always' })}`, edited].filter(Boolean).join(' · ');

        document.getElementById('modalTitle').innerHTML = `${LEAD[tableName]?.(record) || ''}<span class="modal-title-text">${esc(title)}</span>${VIEW[tableName]?.badge ? `<span class="tag c-slate">${esc(VIEW[tableName].badge(record))}</span>` : ''}`;
        document.getElementById('modalHeaderActions').innerHTML = isStatement(tableName, record) ? '' :
            `<button type="button" class="btn btn-secondary btn-sm" data-sheet="edit">Edit</button>`
            + `<button type="button" class="icon-btn danger" data-sheet="delete" aria-label="Delete ${esc(title)}">${icon('trash-2')}</button>`;
        document.getElementById('formFields').innerHTML = `
            ${this.sheetFacts(tableName, record)}
            ${groups || '<p class="list-empty">No details</p>'}
            ${tableName === 'family_members' ? '<h4 class="sheet-section-title">Linked</h4><div id="sheetLinked"><div class="list-empty">Loading…</div></div>' : ''}
            ${VIEW[tableName]?.noFiles ? '' : '<h4 class="sheet-section-title">Files</h4><div id="sheetFiles"><div class="list-empty">Loading…</div></div>'}
            ${meta ? `<p class="sheet-meta">${esc(meta)}</p>` : ''}`;

        const overlay = document.getElementById('modalOverlay');
        this.pushLayer(overlay);
        overlay.classList.add('is-viewing', 'show');
        overlay.style.display = 'flex';
        document.body.classList.add('modal-open');
        if (this.currentSection === tableName) history.replaceState(null, '', `#/${tableName}/${record.id}`);
        window.refreshIcons?.();
        document.getElementById('modalClose')?.focus();
        this.loadSheetFiles(tableName, record);
        if (tableName === 'family_members') {
            const linked = await this.fetchLinkedMemberData(record.id, record.name, { showLoader: false });
            const box = document.getElementById('sheetLinked');
            if (box && this._viewing?.id === record.id) { box.innerHTML = this.renderLinkedDataSections(linked); }
        }
    }

    // Render view sections for different field groups


    // Render attached files for reminders
    renderReminderFiles(files) {
        if (!files || files.length === 0) return '';

        return `
            <div class="record-view-section reminder-files-section">
                <h3><span class="section-icon">📎</span> Attached Files</h3>
                <div class="reminder-files-list">
                    ${files.map(file => `
                        <div class="reminder-file-item">
                            <span class="file-icon">📄</span>
                            <span class="file-name">${file.original_name}</span>
                            <span class="file-size">(${this.formatFileSize(file.file_size)})</span>
                            <a href="${this.API_BASE_URL}/api/reminders/files/${file.id}/download" 
                               class="download-btn" 
                               target="_blank">Download</a>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    }

    // Edit record
    editRecord(recordId) {
        log('✏️ Editing record:', recordId);
        this.showRecordForm(recordId);
    }

    async saveRecord() {
        log('💾 saveRecord() called - EDIT MODE:', this.editingRecord ? 'YES' : 'NO');
        log('📝 Editing Record ID:', this.editingRecord);
        log('📊 isEditMode:', this.isEditMode);
        log('🔑 Auth token:', dashboardAuth?.token ? 'Available' : 'Not available');
        log('🌐 API URL:', this.API_BASE_URL);
        log('📋 Current table:', this.currentTable);

        const form = document.getElementById('recordForm');
        if (!form) {
            console.error('❌ Form not found');
            return;
        }

        // Validate form
        if (!form.checkValidity()) {
            form.reportValidity();
            return;
        }

        // Check if we have a current table selected
        if (!this.currentTable) {
            console.error('❌ No table selected. Cannot save record.');
            this.showToast('Please select a data section first', 'error');
            return;
        }

        const formData = new FormData(form);
        const recordData = {};

        // Convert FormData to object
        for (const [key, value] of formData.entries()) {
            recordData[key] = value;
        }

        log('📋 Raw form data keys:', Object.keys(recordData));

        // FALLBACK: If FormData is empty, manually collect from inputs
        if (Object.keys(recordData).length === 0) {
            console.warn('⚠️ FormData empty, manually collecting fields...');
            const formFields = document.getElementById('formFields');
            if (formFields) {
                log('🔍 formFields HTML:', formFields.innerHTML.substring(0, 500));
                const inputs = formFields.querySelectorAll('input, select, textarea');
                log('🔍 Found inputs:', inputs.length);
                inputs.forEach((input, i) => {
                    log(`  Input ${i}: name="${input.name}", type="${input.type}"`);
                    if (input.name) {
                        recordData[input.name] = input.value;
                    }
                });
                log('📋 Manually collected keys:', Object.keys(recordData));
            } else {
                console.error('❌ formFields element not found!');
            }
        }

        // Prevent Postgres type errors: do not send empty strings for optional fields.
        // (e.g. "" for numeric/date columns causes invalid input syntax)
        // BUT keep required fields like 'name' even if empty (server will validate)
        // Fix status case - ensure first letter is capitalized
        if (recordData.status) {
            recordData.status = recordData.status.charAt(0).toUpperCase() + recordData.status.slice(1).toLowerCase();
        }

        // Fix priority case - database expects lowercase
        if (recordData.priority) {
            recordData.priority = recordData.priority.toLowerCase();
        }

        if (this.editingRecord && VIEW[this.currentTable]?.lazySecrets) {
            for (const key of Object.keys(recordData)) if (SECRET_FIELDS.has(key) && recordData[key] === '') delete recordData[key];
        }
        for (const key of Object.keys(recordData)) {
            if (recordData[key] instanceof File) delete recordData[key];
            else if (recordData[key] === '' && key !== 'name' && !this.editingRecord) delete recordData[key];
        }

        log('📋 Final keys to send:', Object.keys(recordData));

        try {
            let result;
            const endpoint = `/api/${this.currentTable}`;

            if (this.editingRecord) {
                // Update existing record
                log('🔄 Making PUT request to:', `${endpoint}/${this.editingRecord}`);
                log('📦 Request keys:', Object.keys(recordData));
                result = await this.apiRequest(`${endpoint}/${this.editingRecord}`, 'PUT', recordData);
                log('✅ Update successful:', result);
                this.showToast('Saved', 'success');
            } else {
                // Create new record
                log('🔄 Making POST request to:', endpoint);
                result = await this.apiRequest(endpoint, 'POST', recordData);
                log('✅ Create successful:', result);
                this.showToast('Added', 'success');
            }

            const savedRecordId = result.data?.id || this.editingRecord;

            // Save uploaded files if any (for regular tables)
            if (this.uploadedFiles.length > 0 && savedRecordId) {
                await this.saveUploadedFiles(savedRecordId);
            }

            // Upload reminder files if this is a reminder
            if (this.currentTable === 'reminders' && savedRecordId) {
                await this.uploadReminderFiles(savedRecordId);
            } else if (savedRecordId && this.reminderFiles?.length) {
                await this.uploadQueuedFiles(this.currentTable, savedRecordId);
            }

            // Log activity for recent activity feed
            this.logActivity(this.editingRecord ?
                `Updated ${this.currentTable.replace('_', ' ')}: ${recordData.name || recordData.holder_name || 'Record'}` :
                `Added ${this.currentTable.replace('_', ' ')}: ${recordData.name || recordData.holder_name || 'Record'}`
            );
            this.closeModal();
            // Refresh whatever is on screen (the cache was cleared by the write).
            if (this.currentSection === 'family-tree') this.renderFamilyTree();
            else if (this.currentSection === 'dashboard') this.renderHome();
            else if (this.tables[this.currentSection]) this.loadTable(this.currentSection);
            this.updateDashboardStats();

        } catch (error) {
            // apiRequest already showed the server's message.
            console.error('Error saving record:', error);
        }
    }

    async saveUploadedFiles(recordId) {
        if (this.uploadedFiles.length === 0) return;

        // Upload each file to the server
        for (const file of this.uploadedFiles) {
            if (!file.isExisting && file.isReady) {
                try {
                    // Convert file to base64 and upload
                    const base64Data = await this.fileToBase64(file.originalFile || file);

                    await fetch(`${this.API_BASE_URL}/files/upload/${this.currentTable}/${recordId}`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            ...(window.dashboardAuth?.token ? { 'Authorization': `Bearer ${window.dashboardAuth.token}` } : {})
                        },
                        body: JSON.stringify({
                            name: file.name || (file.originalFile ? file.originalFile.name : 'unnamed'),
                            type: file.type || (file.originalFile ? file.originalFile.type : 'application/octet-stream'),
                            size: file.size || (file.originalFile ? file.originalFile.size : 0),
                            data: base64Data
                        })
                    });
                } catch (error) {
                    console.error('Error uploading file:', error);
                }
            }
        }

        // Clear queue after uploading
        this.uploadedFiles = [];
    }

    async deleteRecord(recordId) {
        const tableName = this.currentTable;
        if (!tableName) return;
        const record = await this.findRecord(tableName, recordId);
        if (isStatement(tableName, record)) return;
        const name = record ? this.recordTitle(tableName, record) : 'this record';
        this.showConfirmModal(`Delete “${name}”?`, "This can't be undone.", async () => {
            try {
                await this.apiRequest(`/api/${tableName}/${recordId}`, 'DELETE');
                this.closeModal();
                this.showToast('Deleted', 'success');
                if (this.currentSection === 'family-tree') this.renderFamilyTree();
                else if (this.currentSection === tableName) this.loadTable(tableName);
                else if (this.currentSection === 'dashboard') this.renderHome();
                this.updateDashboardStats();
            } catch (error) {
                console.error('Error deleting record:', error);
            }
        });
    }

    /** The one thing that can change on a statement line. Saves straight away. */
    async setCategory(select) {
        const id = this._viewing?.id;
        const record = id && await this.findRecord('income_sheet', id);
        if (!record) return;
        select.disabled = true;
        try {
            await this.apiRequest(`/api/income_sheet/${id}`, 'PUT', { category: select.value });
            this.showToast('Saved', 'success');
            if (this.currentSection === 'income_sheet') this.loadTable('income_sheet');
            else if (this.currentSection === 'dashboard') this.renderHome();
        } catch (error) {
            select.value = cashOf(record).category;
        }
        select.disabled = false;
        select.focus({ preventScroll: true });
    }

    manageFiles(recordId) {
        // Open file management for specific record
        this.editRecord(recordId);

        // Focus on file upload section
        setTimeout(() => {
            const fileSection = document.querySelector('.file-upload-section');
            if (fileSection) {
                fileSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
                fileSection.style.border = '2px solid var(--primary-color)';
                setTimeout(() => {
                    fileSection.style.border = '';
                }, 2000);
            }
        }, 500);
    }

    showModal() {
        const overlay = document.getElementById('modalOverlay');
        if (!overlay) return;
        this.pushLayer(overlay);
        overlay.classList.remove('is-viewing');
        overlay.classList.add('show');
        overlay.style.display = 'flex';
        document.body.classList.add('modal-open');
        setTimeout(() => overlay.querySelector('.form-input:not([disabled])')?.focus(), 50);
    }

    closeModal() {
        const overlay = document.getElementById('modalOverlay');
        const viewing = this._viewing;
        if (overlay) {
            overlay.classList.remove('show', 'is-viewing');
            overlay.style.display = 'none';
            document.body.classList.remove('modal-open');
        }
        if (viewing && this.tables[this.currentSection] && location.hash.split('/').length > 2) {
            const who = this.currentSection === 'income_sheet' && this.cashState().chosen ? this.cashPick().who : null;
            history.replaceState(history.state, '', `#/${this.currentSection}${who ? `/@${encodeURIComponent(who.key)}` : ''}`);
        }
        this._viewing = null;
        this._secrets = null;
        this._revealed = null;
        clearTimeout(this._hideSecretsT);
        if (viewing) document.getElementById('formFields').innerHTML = '';
        // A sheet may have switched tables (e.g. a person link); restore the table the screen shows.
        if (this.tables[this.currentSection]) this.currentTable = this.currentSection;
        else if (this.currentSection === 'family-tree') this.currentTable = 'family_members';
        this.editingRecord = null;
        this.isEditMode = false;
        this.uploadedFiles = [];
        this.reminderFiles = [];
        this.existingReminderFiles = {};
        document.getElementById('recordForm')?.reset();
        this.fileUploadInitialized = false;
        const row = viewing ? document.querySelector(`#tableBody tr[data-id="${viewing.id}"]`) : null;
        this.popLayer(overlay, row || document.getElementById('content'));
    }

    showGenericModal(title, contentHtml) {
        const modalTitle = document.getElementById('modalTitle');
        const formFields = document.getElementById('formFields');
        if (modalTitle) modalTitle.textContent = title;
        if (formFields) formFields.innerHTML = contentHtml;
        this.showModal();
    }

    // Show file view modal with custom content
    showFileViewModal(title, content) {
        const overlay = document.getElementById('fileViewModalOverlay');
        const t = document.getElementById('fileViewModalTitle');
        const body = document.getElementById('fileViewModalBody');
        if (!overlay || !t || !body) return;
        t.textContent = title;
        body.innerHTML = content;
        this.pushLayer(overlay);
        overlay.style.display = 'flex';
        overlay.classList.add('show');
        document.getElementById('fileViewModalClose')?.focus();
    }

    // Close file view modal
    closeFileViewModal() {
        const overlay = document.getElementById('fileViewModalOverlay');
        if (!overlay) return;
        overlay.style.display = 'none';
        overlay.classList.remove('show');
        this.popLayer(overlay);
    }

    showConfirmModal(title, message, callback, { confirmLabel = 'Delete' } = {}) {
        document.getElementById('confirmTitle').textContent = title;
        document.getElementById('confirmMessage').textContent = message;
        document.getElementById('confirmOk').textContent = confirmLabel;
        this.confirmCallback = callback;
        const overlay = document.getElementById('confirmModalOverlay');
        if (overlay) {
            this.pushLayer(overlay);
            overlay.style.display = 'flex';
            overlay.classList.add('show');
            setTimeout(() => document.getElementById('confirmCancel')?.focus(), 50);
        }
    }

    closeConfirmModal() {
        const overlay = document.getElementById('confirmModalOverlay');
        if (overlay) {
            overlay.classList.remove('show');
            overlay.style.display = 'none';
            this.popLayer(overlay);
        }
        this.confirmCallback = null;
    }

    // Handle file selection for reminders
    handleFileSelect(input, fieldName) {
        const files = Array.from(input.files);
        if (files.length === 0) return;

        // Store files for upload
        if (!this.reminderFiles) this.reminderFiles = [];

        files.forEach(file => {
            this.reminderFiles.push({
                file: file,
                fieldName: fieldName,
                id: 'temp-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9)
            });
        });

        // Update UI to show selected files
        this.updateFileListUI(fieldName);
    }

    // Update file list UI
    updateFileListUI(fieldName) {
        const fileListContainer = document.getElementById(`file-list-${fieldName}`);
        if (!fileListContainer || !this.reminderFiles) return;

        const fieldFiles = this.reminderFiles.filter(f => f.fieldName === fieldName);

        if (fieldFiles.length === 0) {
            fileListContainer.innerHTML = '';
            return;
        }

        fileListContainer.innerHTML = fieldFiles.map(fileObj => `
                <div class="selected-file" data-file-id="${fileObj.id}">
                    <span class="file-name">${fileObj.file.name}</span>
                    <span class="file-size">(${this.formatFileSize(fileObj.file.size)})</span>
                    <button type="button" class="remove-file-btn" onclick="window.app.removeReminderFile('${fileObj.id}', '${fieldName}')">×</button>
                </div>
            `).join('');
    }

    // Remove a selected file
    removeReminderFile(fileId, fieldName) {
        if (!this.reminderFiles) return;

        this.reminderFiles = this.reminderFiles.filter(f => f.id !== fileId);
        this.updateFileListUI(fieldName);
    }

    // Format file size
    formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    // Upload files for a reminder
    async uploadReminderFiles(reminderId) {
        if (!this.reminderFiles || this.reminderFiles.length === 0) return;

        const uploadedFiles = [];

        for (const fileObj of this.reminderFiles) {
            try {
                const formData = new FormData();
                formData.append('file', fileObj.file);

                const response = await fetch(`${this.API_BASE_URL}/api/reminders/${reminderId}/files`, {
                    method: 'POST',
                    headers: {
                        ...(window.dashboardAuth?.token ? { 'Authorization': `Bearer ${window.dashboardAuth.token}` } : {})
                    },
                    body: formData
                });

                if (response.ok) {
                    const result = await response.json();
                    uploadedFiles.push(result.file);
                } else {
                    console.error('Failed to upload file:', fileObj.file.name);
                }
            } catch (error) {
                console.error('Error uploading file:', fileObj.file.name, error);
            }
        }

        // Clear uploaded files
        this.reminderFiles = [];

        return uploadedFiles;
    }

    // Load existing files for a reminder
    async loadReminderFiles(reminderId, fieldName) {
        try {
            const response = await fetch(`${this.API_BASE_URL}/api/reminders/${reminderId}/files`, {
                headers: {
                    ...(window.dashboardAuth?.token ? { 'Authorization': `Bearer ${window.dashboardAuth.token}` } : {})
                }
            });

            if (!response.ok) return;

            const files = await response.json();

            // Store as existing files
            if (!this.existingReminderFiles) this.existingReminderFiles = {};
            this.existingReminderFiles[reminderId] = files;

            // Update UI
            this.updateExistingFilesUI(files, fieldName, reminderId);
        } catch (error) {
            console.error('Error loading reminder files:', error);
        }
    }

    // Update UI for existing files
    updateExistingFilesUI(files, fieldName, reminderId) {
        const fileListContainer = document.getElementById(`file-list-${fieldName}`);
        if (!fileListContainer) return;

        const existingFilesHTML = files.map(file => `
                <div class="existing-file" data-file-id="${file.id}">
                    <span class="file-icon">📎</span>
                    <span class="file-name">${file.original_name}</span>
                    <span class="file-size">(${this.formatFileSize(file.file_size)})</span>
                    <a href="${this.API_BASE_URL}/api/reminders/files/${file.id}/download" 
                       class="download-file-btn" 
                       target="_blank"
                       title="Download">⬇️</a>
                    <button type="button" 
                            class="remove-file-btn" 
                            onclick="window.app.deleteReminderFile(${file.id}, '${fieldName}', ${reminderId})"
                            title="Delete">×</button>
                </div>
            `).join('');

        // Append to any already selected new files
        const existingHTML = fileListContainer.innerHTML || '';
        fileListContainer.innerHTML = existingHTML + existingFilesHTML;
    }

    // Delete a reminder file
    async deleteReminderFile(fileId, fieldName, reminderId) {
        try {
            const response = await fetch(`${this.API_BASE_URL}/api/reminders/files/${fileId}`, {
                method: 'DELETE',
                headers: {
                    ...(window.dashboardAuth?.token ? { 'Authorization': `Bearer ${window.dashboardAuth.token}` } : {})
                }
            });

            if (response.ok) {
                // Remove from UI
                const fileElement = document.querySelector(`[data-file-id="${fileId}"]`);
                if (fileElement) fileElement.remove();

                this.showToast('File deleted successfully', 'success');
            } else {
                this.showToast('Failed to delete file', 'error');
            }
        } catch (error) {
            console.error('Error deleting file:', error);
            this.showToast('Failed to delete file', 'error');
        }
    }

    filterTable(term) {
        this.searchTerm = String(term || '').trim().toLowerCase();
        clearTimeout(this._searchTimer);
        this._searchTimer = setTimeout(() => this.applyAllFilters(), 120);
    }

    performGlobalSearch(searchTerm) {
        if (!searchTerm.trim()) return;

        log('📍 Global search:', searchTerm);

        // For now, just filter current table if one is selected
        if (this.currentTable) {
            this.filterTable(searchTerm);
        }

        this.showToast(`Searching for "${searchTerm}"...`, 'info');
    }

    async exportData() {
        if (!this.currentTable) return;
        const data = await this.getTableData(this.currentTable, { fresh: true });
        if (!data.length) { this.showToast('Nothing to export', 'warning'); return; }
        this.downloadCSV(data, this.tables[this.currentTable].name);
    }

    async exportAllData() {
        const allData = {};
        let totalRecords = 0;

        for (const tableName of Object.keys(this.tables)) {
            try {
                const data = await this.getTableData(tableName);
                allData[tableName] = data;
                totalRecords += data.length;
            } catch (error) {
                console.error(`Error exporting ${tableName}:`, error);
            }
        }

        if (totalRecords === 0) {
            this.showToast('No data to export', 'warning');
            return;
        }

        // Export as JSON
        this.downloadJSON(allData, 'personal-data-backup');
        this.showToast(`Exported ${totalRecords} records from all tables`, 'success');
    }

    downloadCSV(data, filename) {
        if (data.length === 0) return;

        const headers = Object.keys(data[0]);
        const csvContent = [
            headers.join(','),
            ...data.map(row => headers.map(header =>
                `"${String(row[header] || '').replace(/"/g, '""')}"`
            ).join(','))
        ].join('\n');

        this.downloadFile(csvContent, `${filename.replace(/\s+/g, '-')}.csv`, 'text/csv');
        this.showToast(`Exported ${data.length} records to CSV`, 'success');
    }

    downloadJSON(data, filename) {
        const jsonContent = JSON.stringify(data, null, 2);
        this.downloadFile(jsonContent, `${filename}.json`, 'application/json');
    }

    downloadFile(content, filename, mimeType) {
        const blob = new Blob([content], { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    importData(file) {
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const content = e.target.result;

                if (file.name.endsWith('.json')) {
                    this.importJSON(content);
                } else if (file.name.endsWith('.csv')) {
                    this.importCSV(content);
                } else {
                    this.showToast('Unsupported file format. Please use JSON or CSV files.', 'error');
                }
            } catch (error) {
                console.error('Import error:', error);
                this.showToast('Error importing file: ' + error.message, 'error');
            }
        };

        reader.readAsText(file);
    }

    // Restores an "Export all" file (or one table's array) by creating each row through the API.
    async importJSON(content) {
        const data = JSON.parse(content);
        const batches = Array.isArray(data) ? [[this.currentTable, data]] : Object.entries(data);
        let ok = 0, failed = 0;
        for (const [table, rows] of batches) {
            if (!this.tables[table] || !Array.isArray(rows)) continue;
            const r = await this.importRows(table, rows);
            ok += r.ok; failed += r.failed;
        }
        this.finishImport(ok, failed);
    }

    async importCSV(content) {
        if (!this.tables[this.currentTable]) return;
        const lines = content.split(/\r?\n/).filter(l => l.trim());
        if (lines.length < 2) { this.showToast('The CSV has no rows', 'error'); return; }
        const headers = this.parseCSVLine(lines[0]).map(h => h.replace(/"/g, '').trim());
        const rows = lines.slice(1).map(line => {
            const values = this.parseCSVLine(line);
            return Object.fromEntries(headers.map((h, i) => [h, (values[i] ?? '').replace(/^"|"$/g, '')]));
        });
        const r = await this.importRows(this.currentTable, rows);
        this.finishImport(r.ok, r.failed);
    }

    parseCSVLine(line) {
        const result = [];
        let current = '';
        let inQuotes = false;

        for (let i = 0; i < line.length; i++) {
            const char = line[i];

            if (char === '"') {
                if (inQuotes && line[i + 1] === '"') {
                    current += '"';
                    i++; // Skip next quote
                } else {
                    inQuotes = !inQuotes;
                }
            } else if (char === ',' && !inQuotes) {
                result.push(current.trim());
                current = '';
            } else {
                current += char;
            }
        }

        result.push(current.trim());
        return result;
    }

    showToast(message, type = 'info') {
        const box = document.getElementById('toastContainer');
        if (!box) return;
        const t = document.createElement('div');
        t.className = `toast toast-${type}`;
        t.setAttribute('role', type === 'error' ? 'alert' : 'status');
        t.innerHTML = `<span class="toast-icon"></span><span class="toast-message">${esc(message)}</span><button type="button" class="toast-close" aria-label="Dismiss">×</button>`;
        t.querySelector('.toast-close').onclick = () => t.remove();
        box.appendChild(t);
        while (box.children.length > 3) box.firstElementChild.remove();
        requestAnimationFrame(() => t.classList.add('show'));
        // Errors stay until dismissed; others fade after 4s unless hovered or focused.
        if (type === 'error') return;
        let timer;
        const arm = () => { timer = setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 200); }, 4000); };
        t.addEventListener('mouseenter', () => clearTimeout(timer));
        t.addEventListener('mouseleave', arm);
        t.addEventListener('focusin', () => clearTimeout(timer));
        arm();
    }

    // ==========================
    // Recent Activity + Global Search
    // ==========================

    loadActivityLog() {
        // Fetch from database API instead of localStorage
        this.fetchActivityLogs();
        return []; // Will be populated asynchronously
    }

    async fetchActivityLogs() {
        if (!window.dashboardAuth?.token) return this.activityLog || [];
        try {
            const result = await this.apiRequest('/api/activity-logs', 'GET', null, { showLoader: false });
            if (result.success && result.data) {
                this.activityLog = result.data.map(entry => ({
                    id: entry.id,
                    action: entry.action,
                    tableName: entry.table_name,
                    recordId: entry.record_id,
                    details: entry.details,
                    timestamp: entry.created_at,
                    username: entry.username || '',
                }));
                this.renderRecentActivity();
            }
        } catch (error) {
            console.error('Error fetching activity logs:', error);
        }
        return this.activityLog;
    }

    saveActivityLog() {
        localStorage.setItem('recentActivityLog', JSON.stringify(this.activityLog));
    }

    logActivity(msg) {
        this.activityLog.unshift({
            message: msg,
            date: new Date().toLocaleString()
        });
        if (this.activityLog.length > 20) this.activityLog.pop();
        this.saveActivityLog();
    }

    renderRecentActivity() {
        const box = document.getElementById('recentActivityList');
        if (!box) return;
        const items = (this.activityLog || []).filter(a => a.action && a.tableName).slice(0, 8);
        if (!items.length) { box.innerHTML = '<div class="list-empty">Nothing yet</div>'; return; }
        const verb = { CREATE: 'Added', UPDATE: 'Edited', DELETE: 'Deleted', VIEW_SECRET: 'Viewed password' };
        box.innerHTML = items.map(a => {
            const details = typeof a.details === 'string' ? safeJSON(a.details) : a.details;
            const b = details?.body || {};
            const name = b.name || b.title || b.company_name || b.holder_name || b.narration || b.bank_name || (a.recordId ? `#${a.recordId}` : '');
            const table = this.tables[a.tableName]?.name || capital(String(a.tableName).replace(/_/g, ' '));
            const open = a.action !== 'DELETE' && this.tables[a.tableName] && a.recordId ? ` data-open="${a.tableName}:${esc(a.recordId)}"` : '';
            return `<div class="list-row"${open}><span class="list-title">${esc(verb[a.action] || capital(a.action.toLowerCase()))} <span class="muted">·</span> ${esc(name)}</span><span class="list-meta">${esc(table)} · ${esc(timeAgo(a.timestamp))}</span></div>`;
        }).join('');
    }

    renderSearchResults(results) {
        const container = document.getElementById('searchResults');
        if (!container) return;

        container.innerHTML = '';
        if (results.length === 0) {
            container.innerHTML = '<div class="no-search-results">No results found</div>';
            return;
        }

        const ul = document.createElement('ul');
        ul.className = 'search-results-list';

        results.forEach(item => {
            const li = document.createElement('li');
            li.textContent = `[${item._table}] ${item.name || JSON.stringify(item)}`;
            ul.appendChild(li);
        });

        container.appendChild(ul);
    }

    // Upload file to a record - Updated for entity table storage
    async uploadFileToRecord(table, recordId) {
        log('📎 Uploading file to record:', table, recordId);

        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.multiple = true;
        fileInput.accept = '*/*';

        fileInput.onchange = async (e) => {
            const files = e.target.files;
            if (!files.length) return;

            this.showToast(`Uploading ${files.length} file(s)...`, 'info');

            for (const file of files) {
                try {
                    // Convert file to base64 and upload
                    const base64Data = await this.fileToBase64(file);

                    await fetch(`${this.API_BASE_URL}/files/upload/${table}/${recordId}`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            ...(window.dashboardAuth?.token ? { 'Authorization': `Bearer ${window.dashboardAuth.token}` } : {})
                        },
                        body: JSON.stringify({
                            name: file.name,
                            type: file.type || 'application/octet-stream',
                            size: file.size,
                            data: base64Data
                        })
                    });

                    this.showToast(`Uploaded: ${file.name}`, 'success');
                } catch (error) {
                    console.error('Error uploading file:', error);
                    this.showToast(`Failed to upload: ${file.name}`, 'error');
                }
            }

            this.loadRecordFiles(table, recordId);
        };

        fileInput.click();
    }

    // Helper: Convert file to base64
    fileToBase64(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
                const base64 = reader.result.split(',')[1];
                resolve(base64);
            };
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    }

    // View files for a record in modal
    viewFilesForRecord(table, recordId) {
        return this.viewRecord(recordId, table);
    }

    // Get file icon based on mime type
    getFileIcon(mimeType) {
        if (!mimeType) return '📄';
        if (mimeType.startsWith('image/')) return '🖼️';
        if (mimeType.includes('pdf')) return '📕';
        if (mimeType.includes('word') || mimeType.includes('document')) return '📝';
        if (mimeType.includes('excel') || mimeType.includes('sheet')) return '📊';
        if (mimeType.includes('text')) return '📃';
        return '📄';
    }

    // Load files for a record and update UI
    // Called after an upload: refresh the open sheet and drop the cached rows (file counts changed).
    async loadRecordFiles(table, recordId) {
        this._tableCache?.delete(table);
        if (this._viewing && String(this._viewing.id) === String(recordId)) {
            const record = await this.findRecord(table, recordId);
            if (record) this.loadSheetFiles(table, record);
        }
        if (this.currentSection === table) this.loadTable(table);
    }

    // View all files in the Files section
    async viewAllFiles() {
        const result = await this.apiRequest('/files');
        const files = result.files || [];
        if (!files.length) { this.showToast('No files yet', 'info'); return; }
        this.showFileViewModal('All files', files.map(f =>
            `<div class="file-row">${icon('file')}<span class="file-name">${esc(f.file_name)}</span><span class="file-size">${esc(this.formatFileSize(f.file_size))}</span></div>`).join(''));
        window.refreshIcons?.();
    }


    // Wires the chrome: menus, theme, drawer, table/row/sheet delegation, keyboard and routing.
    initShell() {
        const $ = (id) => document.getElementById(id);
        const closeMenus = (except) => document.querySelectorAll('.menu-wrap.open, .menu-wrap.active').forEach(m => {
            if (m === except) return;
            m.classList.remove('open', 'active');
            m.querySelector('[aria-expanded]')?.setAttribute('aria-expanded', 'false');
        });
        const toggle = (wrap, btn) => {
            const open = !wrap.classList.contains('open');
            closeMenus(wrap);
            wrap.classList.toggle('open', open);
            btn.setAttribute('aria-expanded', String(open));
        };
        document.querySelectorAll('.nav-link').forEach((l, i) => l.style.setProperty('--i', i));
        $('tableMenuBtn')?.addEventListener('click', (e) => { e.stopPropagation(); toggle($('tableMenu'), e.currentTarget); });
        $('userMenuBtn')?.addEventListener('click', (e) => { e.stopPropagation(); this.syncThemeControl(); toggle($('userMenu'), e.currentTarget); });
        document.addEventListener('click', (e) => { if (!e.target.closest('.menu-wrap')) closeMenus(); });
        document.querySelectorAll('#tableMenu .menu-item, #userMenu .menu-item').forEach(i => i.addEventListener('click', () => closeMenus()));

        document.querySelectorAll('[data-theme-set]').forEach(b => b.addEventListener('click', () => { window.setTheme?.(b.dataset.themeSet); this.syncThemeControl(); }));
        $('logoutBtn')?.addEventListener('click', () => window.logout?.());
        $('exportAllBtn')?.addEventListener('click', () => this.exportAllData());
        $('treeAddBtn')?.addEventListener('click', () => this.addFamilyMember());
        $('addReminderBtn')?.addEventListener('click', () => { this.currentTable = 'reminders'; this.showRecordForm(); });
        $('allRemindersBtn')?.addEventListener('click', () => this.showSection('reminders'));
        document.querySelectorAll('[data-family-view]').forEach(b => b.addEventListener('click', () => this.showSection(b.dataset.familyView)));
        $('navScrim')?.addEventListener('click', () => $('sidebar')?.classList.remove('open'));

        $('tableBody')?.addEventListener('click', (e) => {
            const tr = e.target.closest('tr[data-id]');
            if (!tr) return;
            const act = e.target.closest('[data-act]')?.dataset.act;
            if (act === 'edit') return this.editRecord(tr.dataset.id);
            if (act === 'delete') return this.deleteRecord(tr.dataset.id);
            this.viewRecord(tr.dataset.id);
        });
        // preventDefault: otherwise the same Enter "clicks" the sheet's Close button once it takes focus.
        $('tableBody')?.addEventListener('keydown', (e) => {
            if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('tr[data-id]')) { e.preventDefault(); this.viewRecord(e.target.dataset.id); }
        });
        $('formFields')?.addEventListener('click', (e) => { const t = e.target.closest('[data-toggle-group]'); if (t) this.toggleFormGroup(t); });
        const sidebar = $('sidebar');
        if (sidebar) new MutationObserver(() => this.syncDrawer()).observe(sidebar, { attributes: true, attributeFilter: ['class'] });
        // Keyboard navigation lands on the new page's title, so screen readers announce the change.
        document.querySelectorAll('.nav-link').forEach(l => l.addEventListener('click', (e) => {
            if (e.detail === 0) setTimeout(() => $('pageTitle')?.focus({ preventScroll: true }), 0);
        }));
        const chart = $('tableChartContainer');
        chart?.addEventListener('change', (e) => { if (e.target.id === 'cfPeriod') this.setCashPeriod(e.target.value); else if (e.target.id === 'cfAccount') this.setCashPick(e.target.value, true); });
        const tip = (e) => this.showCashTip(e.target.closest?.('[data-tip]'));
        ['pointerover', 'focusin'].forEach(t => chart?.addEventListener(t, tip));
        ['pointerleave', 'focusout', 'click'].forEach(t => chart?.addEventListener(t, () => this.showCashTip(null)));
        document.querySelector('.main-content')?.addEventListener('scroll', () => this.showCashTip(null), { passive: true });
        $('tableHead')?.addEventListener('click', (e) => {
            const f = e.target.closest('[data-filter]');
            if (f) { e.stopPropagation(); return this.showColumnFilter(f.dataset.filter); }
            const s = e.target.closest('[data-sort]');
            if (s) this.sortBy(s.dataset.sort);
        });

        document.addEventListener('click', (e) => {
            const shv = e.target.closest('button[data-sh-toggle]');
            if (shv) {
                this._shView = shv.dataset.shToggle;
                try { localStorage.setItem('lv-sh-view', this._shView); } catch (err) { }
                this.renderCompanyCards(this.filteredData);
                return;
            }
            const co = e.target.closest('[data-co]');
            if (co) {
                this._shView = 'table';
                const input = document.getElementById('tableSearch');
                if (input) input.value = co.dataset.co;
                this.filterTable(co.dataset.co);
                return;
            }
            const cf = e.target.closest('[data-cf-do]');
            if (cf) { this.onCashflowClick(cf); return; }
            const pf = e.target.closest('[data-pf-edit], [data-pf-copy], [data-pf-go], [data-pf-file], [data-pf-upload], [data-pf-new]');
            if (pf) { this.onProfileClick(pf); return; }
            const peek = e.target.closest('[data-peek]');
            if (peek) { const [t, id] = peek.dataset.peek.split(':'); this.viewRecord(id, t); return; }
            const done = e.target.closest('[data-done]');
            if (done) { this.completeReminder(done.dataset.done); return; }
            const snooze = e.target.closest('[data-snooze]');
            if (snooze) { this.snoozeReminder(snooze.dataset.snooze); return; }
            const open = e.target.closest('[data-open]');
            if (open) { const [t, id] = open.dataset.open.split(':'); this.closeModal(); this.openRecord(t, id); return; }
            const go = e.target.closest('[data-go]');
            if (go) { this.showSection(go.dataset.go); return; }
            const member = e.target.closest('[data-member]');
            if (member) this.showFamilyMemberDetails(member.dataset.member);
        });
        $('modalOverlay')?.addEventListener('click', (e) => this.onSheetClick(e));
        $('modalOverlay')?.addEventListener('change', (e) => { if (e.target.id === 'sheetCategory') this.setCategory(e.target); });
        $('recordForm')?.addEventListener('change', () => this.applyFormConditions());
        $('fileViewModalClose')?.addEventListener('click', () => this.closeFileViewModal());
        $('fileViewModalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) this.closeFileViewModal(); });
        $('confirmModalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) this.closeConfirmModal(); });

        document.addEventListener('keydown', (e) => this.onKey(e));
        window.addEventListener('popstate', () => { if (window.dashboardAuth?.token) this.route(); });
        let resizeTimer;
        window.addEventListener('resize', () => {
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(() => { if (this.currentSection === 'family-tree') this.drawFamilyLinks(); }, 150);
        });
        window.showToast = (m, t) => this.showToast(m, t);
    }

    syncThemeControl() {
        const pref = document.documentElement.dataset.themePref || 'system';
        document.querySelectorAll('[data-theme-set]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.themeSet === pref)));
    }

    // Esc closes the topmost layer; "/" searches; "n" creates; ⌘/Ctrl+Enter saves the open form.
    onKey(e) {
        const isOpen = (id) => { const el = document.getElementById(id); return !!el && getComputedStyle(el).display !== 'none'; };
        const typing = e.target.closest?.('input, textarea, select, [contenteditable="true"]');
        if (e.key === 'Escape') {
            if (this.closeColumnFilter(true)) return;
            if (isOpen('confirmModalOverlay')) return this.closeConfirmModal();
            if (isOpen('twoFAModalOverlay')) return close2FAModal();
            if (isOpen('fileViewModalOverlay')) return this.closeFileViewModal();
            if (isOpen('filePreviewModal')) { const p = document.getElementById('filePreviewModal'); p.style.display = 'none'; return p.classList.remove('show'); }
            if (isOpen('modalOverlay')) return this.closeModal();
            const menu = document.querySelector('.menu-wrap.open, .menu-wrap.active');
            if (menu) {
                menu.classList.remove('open', 'active');
                const trigger = menu.querySelector('[aria-expanded]');
                trigger?.setAttribute('aria-expanded', 'false');
                return trigger?.focus();
            }
            if (document.getElementById('sidebar')?.classList.contains('open')) return document.getElementById('sidebar').classList.remove('open');
            if (e.target.id === 'tableSearch') { e.target.value = ''; this.filterTable(''); e.target.blur(); }
            return;
        }
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && isOpen('modalOverlay') && !document.getElementById('modalOverlay').classList.contains('is-viewing')) {
            e.preventDefault();
            return this.saveRecord();
        }
        if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
        if (['modalOverlay', 'confirmModalOverlay', 'twoFAModalOverlay', 'fileViewModalOverlay'].some(isOpen)) return;
        if (e.key === '/' && this.tables[this.currentSection]) { e.preventDefault(); document.getElementById('tableSearch')?.focus(); }
        else if (e.key === 'n' || e.key === 'N') {
            if (this.tables[this.currentSection]) { e.preventDefault(); this.showRecordForm(); }
            else if (this.currentSection === 'family-tree') { e.preventDefault(); this.addFamilyMember(); }
        }
    }

    // URL is #/<section>[/<id>]; back/forward and reloads land on the same screen.
    route() {
        const [section, id] = location.hash.replace(/^#\/?/, '').split('/');
        const known = section === 'dashboard' || section === 'family-tree' || !!this.tables[section];
        // Cashflow keeps the person in the address (#/income_sheet/@m6), so Back goes from a person to the chooser.
        const who = section === 'income_sheet' && id?.startsWith('@') ? decodeURIComponent(id.slice(1)) : null;
        if (section === 'income_sheet' && (!id || who) && this.currentSection === 'income_sheet' && this._dataTable === 'income_sheet') return this.setCashWho(who);
        return this.showSection(known ? section : 'dashboard', { openId: who ? undefined : id, cashWho: who, fromRoute: true });
    }

    openRecord(tableName, id) {
        if (!this.tables[tableName]) return;
        return this.showSection(tableName, { openId: id });
    }

    setPageMeta(title, count = '') {
        const t = document.getElementById('pageTitle');
        const c = document.getElementById('pageCount');
        if (t && title) t.textContent = title;
        if (c) c.textContent = count === '' || count === null ? '' : String(count);
        const s = document.getElementById('pageStatus');
        if (s && title) s.innerHTML = '';
        if (title) document.title = title === 'Home' ? 'LifeBook' : `${title} · LifeBook`;
    }

    defaultSort(tableName) {
        const d = { income_sheet: ['entry_date', -1], reminders: ['reminder_date', 1], stocks: ['cv', -1], shareholdings: ['company_name', 1] }[tableName];
        return d ? { table: tableName, key: d[0], dir: d[1] } : { table: tableName, key: null, dir: 0 };
    }

    // Normalises VIEW[table].list into column objects the header, cells, sort and filter all share.
    // Normalises VIEW[table].list into column objects the header, cells, sort and filter all share.
    listColumns(tableName) {
        const table = this.tables[tableName];
        const view = VIEW[tableName] || {};
        const byName = Object.fromEntries(table.fields.map(f => [f.name, f]));
        const spec = view.list || table.fields.slice(0, 5).map(f => f.name);
        const declared = spec.some(c => typeof c === 'object' && c.primary);
        return spec.map((c, i) => {
            const o = typeof c === 'string' ? { f: c } : { ...c };
            o.key = o.key || o.f;
            o.field = byName[o.f] || { name: o.key, type: 'text' };
            o.fmt = o.f ? fieldFormat(o.field) : 'computed';
            o.label = o.label || this.label(tableName, o.f || o.key);
            o.num = o.num ?? ['money', 'pct', 'int', 'area'].includes(o.fmt);
            o.primary = o.primary ?? (!declared && i === 0);
            o.p = o.p || 1;
            o.filterable = !!o.f && !o.primary && (o.field.type === 'select' || o.fmt === 'person');
            return o;
        });
    }

    label(tableName, name) {
        const field = this.tables[tableName]?.fields.find(f => f.name === name);
        return VIEW[tableName]?.labels?.[name] || GLOBAL_LABELS[name] || field?.label || capital(String(name).replace(/_/g, ' '));
    }

    personName(id, { short = false } = {}) {
        if (isBlank(id)) return '';
        const m = (this._familyMembers || []).find(x => String(x.id) === String(id));
        if (!m) return `#${id}`;
        return short ? String(m.name || '').split(/\s+/)[0] : m.name;
    }

    recordTitle(tableName, r) {
        if (!r) return '';
        const v = VIEW[tableName] || {};
        const t = typeof v.title === 'function' ? v.title(r) : null;
        return t || r.name || r.title || r.company_name || r.holder_name || `#${r.id}`;
    }

    // Rows in memory belong to `_dataTable` only — ids repeat across tables, so never look them up for another table.
    async findRecord(tableName, id) {
        const same = (r) => String(r.id) === String(id);
        if (this._dataTable === tableName) {
            const local = (this._originalTableData || []).find(same);
            if (local) return local;
        }
        const rows = await this.getTableData(tableName);
        return (rows || []).find(same) || null;
    }

    formatValue(field, value, row, { list = false, rel = false } = {}) {
        const fmt = fieldFormat(field);
        if (isBlank(value)) return '<span class="muted">—</span>';
        switch (fmt) {
            case 'money': return money(value, { dec: list ? 0 : (Number(value) % 1 ? 2 : 0) });
            case 'pct': return pct(value);
            case 'int': return esc(Number(value).toLocaleString('en-IN'));
            case 'area': return `${esc(Number(value).toLocaleString('en-IN'))} <span class="muted">sq ft</span>`;
            case 'date':
            case 'datetime': {
                if (rel) {
                    const n = daysFromToday(value);
                    const cls = n < 0 ? 'neg' : n <= 7 ? 'warn' : '';
                    const sr = n < 0 ? '<span class="sr-only"> (overdue)</span>' : '';
                    return `<span class="${cls}">${esc(relDay(value))}</span>${sr}`;
                }
                return esc(fmtDate(value, { time: fmt === 'datetime', year: list ? 'auto' : 'always' }));
            }
            case 'person': return esc(this.personName(value, { short: list }));
            case 'masked': return masked(value);
            case 'secret': return '<span aria-hidden="true">••••••</span><span class="sr-only">hidden</span>';
            case 'id': return list ? `<span class="tabular">${esc(value)}</span>` : `<span class="mono">${esc(value)}</span>`;
            case 'status': return statusHtml(value);
            case 'bool': return value === true || /^(yes|true|1)$/i.test(String(value)) ? 'Yes' : 'No';
            case 'file': return Array.isArray(value) ? `${value.length} file${value.length === 1 ? '' : 's'}` : '';
            default: return esc(value);
        }
    }

    sortValue(col, row) {
        if (col.value) return col.value(row, this);
        const v = row[col.f];
        if (isBlank(v)) return null;
        if (col.fmt === 'date' || col.fmt === 'datetime') return parseDate(v)?.getTime() ?? null;
        if (['money', 'pct', 'int', 'area'].includes(col.fmt)) return toNum(v);
        if (col.fmt === 'person') return this.personName(v).toLowerCase();
        return String(v).toLowerCase();
    }

    // Header click cycles ascending → descending → off.
    sortBy(key) {
        const s = this.sortState || {};
        if (s.key !== key) this.sortState = { table: this.currentTable, key, dir: 1 };
        else if (s.dir === 1) this.sortState = { table: this.currentTable, key, dir: -1 };
        else this.sortState = { table: this.currentTable, key: null, dir: 0 };
        this.createTableHeaders(this.tables[this.currentTable], this.currentTable);
        this.applyAllFilters();
    }

    clearSearchAndFilters() {
        const input = document.getElementById('tableSearch');
        if (input) input.value = '';
        this.searchTerm = '';
        this.activeFilters = {};
        if (this.currentTable === 'income_sheet') this.setCashFilter();
        this.applyAllFilters();
    }

    searchText(row) {
        return Object.entries(row)
            .filter(([k]) => !SECRET_FIELDS.has(k) && k !== 'files')
            .map(([k, v]) => PERSON_FIELDS.has(k) ? this.personName(v) : v)
            .join(' ').toLowerCase();
    }

    showSkeleton(rows = 8) {
        const tbody = document.getElementById('tableBody');
        if (!tbody) return;
        const widths = ['w-160', 'w-96', 'w-64', 'w-120', 'w-64', 'w-96'];
        const cols = this._cols || [];
        tbody.innerHTML = Array.from({ length: rows }, () =>
            `<tr class="skeleton-row" aria-hidden="true">${cols.map((c, i) => `<td class="${c.num ? 'num' : ''}" data-field="${c.key}" data-priority="${c.p}"><span class="skeleton-bar ${widths[i % widths.length]}"></span></td>`).join('')}<td></td></tr>`
        ).join('');
    }

    renderCell(c, row) {
        const raw = this.isUnknown(this.currentTable, c.f, row[c.f]) ? null : row[c.f];
        const html = c.render ? c.render(row, this) : this.formatValue(c.field, raw, row, { list: true, rel: c.rel });
        const cls = [c.num && 'num', c.primary && 'primary'].filter(Boolean).join(' ');
        let inner = html;
        let title = '';
        if (c.primary) {
            const f = typeof row.files === 'string' ? safeJSON(row.files) : row.files;
            const files = Array.isArray(f) && f.length ? `<span class="cell-files" title="${f.length} file${f.length === 1 ? '' : 's'}">${icon('paperclip')}${f.length}</span>` : '';
            const lead = LEAD[this.currentTable]?.(row) || '';
            inner = `<span class="cell-lead">${lead}<span class="cell-main">${html}${files}</span></span>`;
            title = ` title="${esc(this.recordTitle(this.currentTable, row))}"`;
        }
        return `<td${cls ? ` class="${cls}"` : ''} data-field="${c.key}" data-priority="${c.p}"${title}>${inner}</td>`;
    }

    rowActions(row) {
        if (isStatement(this.currentTable, row)) return '<td class="actions-cell"></td>';
        const title = esc(this.recordTitle(this.currentTable, row));
        return `<td class="actions-cell"><div class="row-actions">`
            + `<button type="button" class="icon-btn icon-btn-sm" data-act="edit" aria-label="Edit ${title}">${icon('pencil')}</button>`
            + `<button type="button" class="icon-btn icon-btn-sm danger" data-act="delete" aria-label="Delete ${title}">${icon('trash-2')}</button>`
            + `</div></td>`;
    }

    monthGroupRow(date, span) {
        if (!date) return `<tr class="group-row"><td colspan="${span}">Undated</td></tr>`;
        const i = date.getFullYear() * 12 + date.getMonth();
        const rows = this.filteredData.map(cashOf).filter(c => c.month === i);
        const f = this.cashState(), { account, view } = this.cashPick();
        const narrowed = account || f.cat || f.flow || this.searchTerm || Object.keys(this.activeFilters || {}).length;
        // Across all banks a month reads as income and spending; one account, or a filtered list, as what went in and out.
        const paid = (c) => c.category === 'Card Bills' ? c.inn : 0;
        const parts = view === 'cards' ? [['Spent', c => c.out], ['Paid', paid], ['Refunded', c => c.inn - paid(c)]].filter(([l, of], j) => !j || sum(rows, of))
            : narrowed ? [['In', c => c.inn], ['Out', c => c.out]] : [['Income', c => c.income], ['Spending', c => c.spending]];
        return `<tr class="group-row"><td colspan="${span}">${esc(monthName(i))}${parts.map(([l, of]) => ` <span class="muted">·</span> ${l} ${money(sum(rows, of), { compact: true })}`).join('')}</td></tr>`;
    }

    stockDisplayName(record) {
        const member = (this._familyMembers || []).find(m => String(m.id) === String(record.family_member_id));
        const name = (record.name || '').trim();
        // Legacy rows stored the person's name in `name`; fall back to the symbol then.
        if (!name || (member && name.toLowerCase() === String(member.name || '').toLowerCase())) return record.stock_name || '';
        return name;
    }

    portfolioTotals(rows) {
        let current = 0, invested = 0, pnl = 0, cmpHold = 0, today = 0, prevValue = 0, live = 0, total = 0;
        (rows || []).filter(r => r.status !== 'Sold').forEach(r => {
            const c = this._stockCalc(r);
            total++;
            if (c.livePrice != null) live++;
            if (c.currentValue != null) current += c.currentValue;
            if (c.holdValue != null) invested += c.holdValue;
            if (c.pnl != null) { pnl += c.pnl; cmpHold += c.holdValue; }
            if (c.change != null && c.price != null) { today += c.change * c.shares; prevValue += (c.price - c.change) * c.shares; }
        });
        return {
            current, invested, pnl, total, live,
            pnlPct: cmpHold ? pnl / cmpHold * 100 : null,
            today: live ? today : null,
            todayPct: prevValue ? today / prevValue * 100 : null,
        };
    }

    // [title, fieldNames, opts][] for forms and sheets; any field not named in VIEW groups lands in "More".
    fieldGroups(tableName) {
        const fields = this.tables[tableName].fields.map(f => f.name);
        const groups = (VIEW[tableName]?.groups || [['', fields]]).map(([t, fs, o]) => [t, fs.filter(f => fields.includes(f)), o || {}]);
        const named = new Set(groups.flatMap(g => g[1]));
        const rest = fields.filter(f => !named.has(f));
        if (rest.length) {
            const more = groups.find(g => g[0] === 'More');
            if (more) more[1].push(...rest); else groups.push(['More', rest, {}]);
        }
        return groups.filter(g => g[1].length);
    }

    formGroup(tableName, field, record, gid, collapsed = false) {
        let value = record[field.name];
        if (value === true) value = 'Yes';
        else if (value === false) value = 'No';
        if (isBlank(value) || field.type === 'file') value = '';
        if (field.type === 'datetime-local' && value) {
            const d = new Date(value);
            value = isNaN(d) ? '' : new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
        }
        if (field.type === 'date' && value) value = String(value).slice(0, 10);
        const wide = field.type === 'textarea' || field.type === 'file';
        const unit = fieldFormat(field) === 'area' ? ' (sq ft)' : '';
        return `<div class="form-group${wide ? ' span-2' : ''}${collapsed ? ' is-collapsed' : ''}" data-group="${gid}"><label for="${field.name}" class="form-label">${esc(this.label(tableName, field.name))}${unit}</label>${this.generateFieldInput(field, value)}</div>`;
    }

    // Groups with `when` (e.g. Loan when "Loan on it" = Yes) stay hidden until their switch is on.
    applyFormConditions() {
        const form = document.getElementById('recordForm');
        if (!form) return;
        form.querySelectorAll('.form-section[data-when]').forEach(head => {
            const [field, expected] = head.dataset.when.split('=');
            const el = form.elements[field];
            const on = !!el && String(el.value).toLowerCase() === expected.toLowerCase();
            form.querySelectorAll(`[data-group="${head.dataset.group}"]`).forEach(n => n.classList.toggle('is-collapsed', !on));
        });
    }

    sheetRow(tableName, name, record, title = '') {
        const field = this.tables[tableName].fields.find(f => f.name === name);
        const raw = record[name];
        const lazy = !!VIEW[tableName]?.lazySecrets && SECRET_FIELDS.has(name) && !!record._secret?.includes(name);
        if (!field || field.type === 'file' || (!lazy && this.isUnknown(tableName, name, raw))) return '';
        const own = VIEW[tableName]?.sheetRows?.[name];
        if (own) return own(record).map(([l, v]) => `<dt>${esc(l)}</dt><dd><span class="value">${v}</span></dd>`).join('');
        const fmt = fieldFormat(field);
        // Don't repeat what the sheet already says: the title, or the linked person under another label.
        if (fmt === 'text' && String(raw).trim() === String(title).trim()) return '';
        const who = record.family_member_id ? this.personName(record.family_member_id) : '';
        if (fmt === 'text' && who && /owner|holder|insured|borrower|account_holder/.test(name) && String(raw).trim().toLowerCase() === who.toLowerCase()) return '';
        const label = this.label(tableName, name);
        let value = this.formatValue(field, raw, record);
        let actions = '';
        const keep = (secret) => { const k = `s${this._secrets.size + 1}`; this._secrets.set(k, String(secret)); return k; };
        if (fmt === 'secret' || fmt === 'masked') {
            const k = lazy ? (() => { const id = `s${this._secrets.size + 1}`; this._secrets.set(id, { lazy: name }); return id; })() : keep(raw);
            value = `<span data-secret-value="${k}" data-kind="${fmt}">${fmt === 'secret' ? '••••••' : masked(raw)}</span>`;
            actions = `<button type="button" class="icon-btn" data-reveal="${k}" aria-label="Show ${esc(label)}" aria-pressed="false">${icon('eye')}</button><button type="button" class="icon-btn" data-copy="${k}" aria-label="Copy ${esc(label)}">${icon('copy')}</button>`;
        } else if (fmt === 'id') {
            actions = `<button type="button" class="icon-btn" data-copy="${keep(raw)}" aria-label="Copy ${esc(label)}">${icon('copy')}</button>`;
        } else if (fmt === 'person' && this._familyMembers?.some(m => String(m.id) === String(raw))) {
            value = `<button type="button" class="link-btn" data-member="${esc(raw)}">${esc(this.personName(raw))}</button>`;
        }
        return `<dt>${esc(label)}</dt><dd><span class="value">${value}</span>${actions ? `<span class="kv-actions">${actions}</span>` : ''}</dd>`;
    }

    /** Passwords-type sections exist only for accounts the server allows (VAULT_USERS); the server enforces it, this hides them. */
    applyVaultAccess(ok) {
        this._vaultTables = this._vaultTables || Object.fromEntries(Object.keys(VIEW).filter(t => VIEW[t].lazySecrets && this.tables[t]).map(t => [t, this.tables[t]]));
        for (const [t, def] of Object.entries(this._vaultTables)) {
            if (ok) this.tables[t] = def; else delete this.tables[t];
            document.querySelectorAll(`[data-section="${t}"]`).forEach(el => { el.hidden = !ok; });
        }
        if (!ok && this._vaultTables[this.currentSection]) this.showSection('dashboard');
    }

    /** A sheet secret by key. Passwords-type tables fetch the entry's secrets once, on the first Show/Copy. null = couldn't fetch. */
    async sheetSecret(k) {
        const s = this._secrets?.get(k);
        if (!s || typeof s !== 'object') return s || '';
        const v = this._viewing;
        if (!this._revealed || this._revealed.id !== v?.id) {
            try {
                const res = await this.apiRequest(`/api/${v.table}/${v.id}/secrets`, 'GET', null, { showLoader: false, quiet: true });
                this._revealed = { id: v.id, data: res?.data || {} };
            } catch (err) {
                this.showToast(err?.message || 'Couldn\'t load the password', 'error');
                return null;
            }
        }
        return this._revealed.data[s.lazy] || '';
    }

    /** Shown passwords hide again, and the fetched copy is dropped, 30 seconds after the last Show/Copy. */
    hideSecretsSoon() {
        clearTimeout(this._hideSecretsT);
        this._hideSecretsT = setTimeout(() => {
            document.querySelectorAll('#modalOverlay [data-reveal][aria-pressed="true"]').forEach(b => b.click());
            this._revealed = null;
        }, 30000);
    }

    // Blank, or a zero that means "not known" for this table (VIEW.zeroIsBlank).
    isUnknown(tableName, field, v) {
        return isBlank(v) || (!!VIEW[tableName]?.zeroIsBlank?.includes(field) && !(toNum(v) > 0));
    }

    sheetFacts(tableName, record) {
        const table = this.tables[tableName];
        const facts = (VIEW[tableName]?.facts || []).map(f => {
            if (typeof f === 'function') return f(record, this);
            const field = table.fields.find(x => x.name === f);
            return field && !this.isUnknown(tableName, f, record[f]) ? [this.label(tableName, f), this.formatValue(field, record[f], record)] : null;
        }).filter(Boolean);
        if (facts.length < 2) return '';
        return `<div class="facts">${facts.map(([l, h]) => `<div class="fact"><div class="fact-label">${esc(l)}</div><div class="fact-value">${h}</div></div>`).join('')}</div>`;
    }

    onSheetClick(e) {
        const overlay = document.getElementById('modalOverlay');
        if (e.target === overlay) return this.closeModal();
        const v = this._viewing;
        const sheet = e.target.closest('[data-sheet]')?.dataset.sheet;
        if (sheet === 'edit' && v) return this.showRecordForm(v.id);
        if (sheet === 'delete' && v) return this.deleteRecord(v.id);
        const reveal = e.target.closest('[data-reveal]');
        if (reveal) {
            const k = reveal.dataset.reveal;
            const span = overlay.querySelector(`[data-secret-value="${k}"]`);
            const shown = reveal.getAttribute('aria-pressed') === 'true';
            (shown ? Promise.resolve('') : this.sheetSecret(k)).then(secret => {
                if (!shown && secret === null) return;
                if (span) span.textContent = shown ? (span.dataset.kind === 'secret' ? '••••••' : `•••• ${last4(this._secrets?.get(k) || '')}`) : secret;
                reveal.setAttribute('aria-pressed', String(!shown));
                reveal.innerHTML = icon(shown ? 'eye' : 'eye-off');
                window.refreshIcons?.();
                if (!shown && v && VIEW[v.table]?.lazySecrets) this.hideSecretsSoon();
            });
            return;
        }
        const copy = e.target.closest('[data-copy]');
        if (copy) {
            this.sheetSecret(copy.dataset.copy).then(secret => {
                if (secret === null) return;
                navigator.clipboard?.writeText(secret).then(() => this.showToast('Copied', 'success'), () => this.showToast('Copy failed', 'error'));
                if (v && VIEW[v.table]?.lazySecrets) this.hideSecretsSoon();
            });
            return;
        }
        if (!v) return;
        const dl = e.target.closest('[data-file-dl]');
        if (dl) return this.downloadFileFromTable(v.table, v.id, dl.dataset.fileDl);
        const del = e.target.closest('[data-file-del]');
        if (del) return this.deleteFileFromTable(v.table, v.id, del.dataset.fileDel);
        if (e.target.closest('[data-file-up]')) return this.uploadFileToRecord(v.table, v.id);
    }

    async loadSheetFiles(tableName, record) {
        const box = document.getElementById('sheetFiles');
        if (!box || VIEW[tableName]?.noFiles) return;
        const reminders = tableName === 'reminders';
        try {
            const res = await this.apiRequest(reminders ? `/api/reminders/${record.id}/files` : `/files/record/${tableName}/${record.id}`, 'GET', null, { showLoader: false });
            if (this._viewing?.id !== record.id) return;
            const files = res.files || res.data || [];
            const kind = (m = '') => m.startsWith('image/') ? 'image' : m.includes('pdf') ? 'file-text' : /sheet|excel|csv/.test(m) ? 'file-spreadsheet' : 'file';
            box.innerHTML = files.map(f => {
                const name = f.file_name || f.original_name || f.name || 'File';
                const size = f.file_size || f.size;
                const actions = reminders
                    ? `<a class="icon-btn" href="${this.API_BASE_URL}/api/reminders/files/${esc(f.id)}/download" target="_blank" rel="noopener" aria-label="Download">${icon('download')}</a>`
                    : `<button type="button" class="icon-btn" data-file-dl="${esc(f.id)}" aria-label="Download">${icon('download')}</button><button type="button" class="icon-btn danger" data-file-del="${esc(f.id)}" aria-label="Delete file">${icon('trash-2')}</button>`;
                return `<div class="file-row">${icon(kind(f.mime_type || f.file_type || f.type || ''))}<span class="file-name" title="${esc(name)}">${esc(name)}</span><span class="file-size">${size ? esc(this.formatFileSize(size)) : ''}</span>${actions}</div>`;
            }).join('') + (reminders
                ? (files.length ? '' : '<div class="list-empty">None</div>')
                : `<div class="files-footer"><button type="button" class="btn btn-ghost btn-sm" data-file-up>${icon('upload')}Upload</button></div>`);
            window.refreshIcons?.();
        } catch (e) {
            box.innerHTML = '<div class="list-empty">Couldn\'t load files</div>';
        }
    }

    // Amortised balance: P·((1+i)^n − (1+i)^k) / ((1+i)^n − 1); falls back to the principal when terms are missing.
    loanOutstanding(l) {
        const P = toNum(l.loan_amount);
        if (P === null) return 0;
        const i = (toNum(l.interest_rate) || 0) / 1200;
        const start = parseDate(l.loan_start_date), end = parseDate(l.loan_end_date);
        let n = (toNum(l.loan_term_years) || 0) * 12 + (toNum(l.loan_term_months) || 0);
        if (!n && start && end) n = monthsBetween(start, end);
        if (!i || !n || !start) return P;
        const k = Math.min(Math.max(monthsBetween(start, new Date()), 0), n);
        return P * (Math.pow(1 + i, n) - Math.pow(1 + i, k)) / (Math.pow(1 + i, n) - 1);
    }

    // Home: net worth, four tiles, what's due, today's movers, family — computed from data the app already reads.
    async renderHome() {
        const reqId = this._homeReq = (this._homeReq || 0) + 1;
        const live = () => reqId === this._homeReq && this.currentSection === 'dashboard';
        const names = ['stocks', 'shareholdings', 'properties', 'assets', 'loans', 'policies', 'cards', 'reminders', 'family_members'];
        const cash = this.getTableData('income_sheet');
        const results = await Promise.all(names.map(n => this.getTableData(n)));
        if (!live()) return;
        const d = Object.fromEntries(names.map((n, i) => [n, results[i] || []]));
        this._familyMembers = d.family_members;
        const greet = document.getElementById('homeGreeting');
        if (greet) {
            const u = window.dashboardAuth?.currentUser || {};
            const first = String(u.fullName || u.full_name || '').trim().split(/\s+/)[0] || (/^admin$/i.test(u.username || '') ? '' : u.username || '');
            const h = new Date().getHours();
            const hello = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
            const day = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
            greet.innerHTML = `${esc(hello)}${first ? `, ${esc(first)}` : ''} <span class="muted">· ${esc(day)}</span>`;
        }
        if (!this._homeEntered) {
            this._homeEntered = true;
            const home = document.getElementById('dashboard');
            home?.classList.add('is-entering');
            setTimeout(() => home?.classList.remove('is-entering'), 2400);
        }
        this.renderUpcoming(d);
        this.renderHomeFamily(d);
        window.refreshIcons?.();
        // Money waits (≤5s) for live prices so nothing shows a fallback number and then jumps.
        const paint = () => { this.renderNetWorth(d); this.renderHomeTiles(d); this.renderMovers(d); window.refreshIcons?.(); };
        const quotes = d.stocks.length ? this.loadStockQuotes(d.stocks) : null;
        d.income_sheet = await cash;
        if (!live()) return;
        if (quotes) {
            const inTime = await Promise.race([quotes.then(() => true), new Promise(r => setTimeout(() => r(false), 5000))]);
            if (!live()) return;
            paint();
            if (!inTime) quotes.then(() => { if (live()) paint(); });
        } else {
            paint();
        }
    }

    renderNetWorth(d) {
        const box = document.getElementById('homeNetWorth');
        if (!box) return;
        const activeLoans = d.loans.filter(l => ['Active', 'Overdue'].includes(l.loan_status));
        const stocks = this.portfolioTotals(d.stocks);
        const parts = [
            ['Stocks', stocks.current, 'stocks'],
            ['Unlisted', sum(d.shareholdings, r => r.current_value), 'shareholdings'],
            ['Property', sum(d.properties, r => r.property_value), 'properties'],
            ['Assets', sum(d.assets, r => toNum(r.current_value) ?? toNum(r.purchase_price)), 'assets'],
        ];
        const loans = activeLoans.reduce((a, l) => a + this.loanOutstanding(l), 0);
        const gross = parts.reduce((a, p) => a + p[1], 0);
        box.hidden = gross <= 0;
        if (gross <= 0) return;
        const net = gross - loans;
        const value = document.getElementById('netWorthValue');
        this._netTarget = net;
        if (!this._netCounted) {
            this._netCounted = true;
            this.countUp(value, () => this._netTarget, (v) => money(v, { compact: true }));
        } else if (!this._counting) {
            value.innerHTML = money(net, { compact: true });
        }
        value.title = moneyText(net);
        const today = document.getElementById('netWorthToday');
        if (today) today.innerHTML = stocks.today != null
            ? `<span class="delta-pill ${stocks.today >= 0 ? 'pos' : 'neg'}">${stocks.today > 0 ? icon('sparkles') : ''}${money(stocks.today, { signed: true })}${stocks.todayPct != null ? ` · ${pct(stocks.todayPct, { signed: true })}` : ''}</span><span class="muted">today</span>` : '';

        // Allocation donut (part-to-whole) + legend that carries every value.
        const R = 52, C = 2 * Math.PI * R, GAP = 3;
        let offset = 0;
        const segs = parts.map(([label, v], i) => {
            if (v <= 0) return '';
            const share = v / gross * C;
            const s = `<circle class="donut-seg s${i + 1}" r="${R}" cx="70" cy="70" stroke-dasharray="${Math.max(share - GAP, 0.5)} ${C}" stroke-dashoffset="${-offset}"><title>${label} ${moneyText(v, { compact: true })} · ${Math.round(v / gross * 100)}%</title></circle>`;
            offset += share;
            return s;
        }).join('');
        const donut = document.getElementById('netWorthDonut');
        // First paint: a mask sweeps clockwise to "draw" the segments.
        const reveal = !this._donutDrawn;
        this._donutDrawn = true;
        const mask = reveal ? `<defs><mask id="nwReveal"><circle class="donut-reveal" r="${R}" cx="70" cy="70" fill="none" stroke="#fff" stroke-width="16" stroke-dasharray="${C} ${C}" stroke-dashoffset="${C}"></circle></mask></defs>` : '';
        if (donut) donut.innerHTML = `<svg viewBox="0 0 140 140" class="donut" aria-hidden="true">${mask}<g transform="rotate(-90 70 70)"><circle class="donut-track" r="${R}" cx="70" cy="70"></circle><g${reveal ? ' mask="url(#nwReveal)"' : ''}>${segs}</g></g></svg>`
            + `<div class="donut-center"><span class="donut-label">Assets</span><span class="donut-value">${money(gross, { compact: true })}</span></div>`;
        document.getElementById('netWorthParts').innerHTML = parts.map(([label, v, go], i) => v > 0
            ? `<button type="button" class="alloc-row" data-go="${go}"><span class="swatch s${i + 1}" aria-hidden="true"></span><span class="alloc-name">${label}</span><span class="alloc-pct">${Math.round(v / gross * 100)}%</span><span class="alloc-val">${money(v, { compact: true })}</span></button>` : '').join('')
            + (loans > 0 ? `<button type="button" class="alloc-row" data-go="loans"><span class="swatch swatch-loan" aria-hidden="true"></span><span class="alloc-name">Loans</span><span class="alloc-pct"></span><span class="alloc-val">${money(-loans, { compact: true })}</span></button>` : '');
    }

    renderHomeTiles(d) {
        const box = document.getElementById('homeTiles');
        if (!box) return;
        const tiles = [];
        if (d.stocks.length) {
            const t = this.portfolioTotals(d.stocks);
            tiles.push(kpi('Stocks P&amp;L', money(t.pnl, { signed: true, compact: true }), t.pnlPct != null ? pct(t.pnlPct, { signed: true }) : '', 'stocks', chipIcon('chart-candlestick', 'blue')));
        }
        const month = latestMonth(d.income_sheet);
        if (month) tiles.push(kpi(esc(month.label), money(month.income - month.spending, { signed: true, compact: true }), `Income ${money(month.income, { compact: true })} · Spent ${money(month.spending, { compact: true })}`, 'income_sheet', chipIcon('arrow-left-right', 'green')));
        const emiLoans = d.loans.filter(l => ['Active', 'Overdue'].includes(l.loan_status) && toNum(l.emi_amount));
        if (emiLoans.length) tiles.push(kpi('EMIs', `${money(sum(emiLoans, l => l.emi_amount))}<span class="money__dec"> /mo</span>`, `${emiLoans.length} loan${emiLoans.length === 1 ? '' : 's'}`, 'loans', chipIcon('hand-coins', 'rose')));
        const activePolicies = d.policies.filter(p => (p.policy_status || 'Active') === 'Active');
        const life = sum(activePolicies, p => p.death_sum_assured);
        const health = sum(activePolicies.filter(p => ['Health', 'Medical', 'Critical Illness'].includes(p.insurance_type)), p => p.sum_insured);
        if (life || health) tiles.push(kpi(life ? 'Life cover' : 'Health cover', money(life || health, { compact: true }), life && health ? `Health ${money(health, { compact: true })}` : `${activePolicies.length} policies`, 'policies', chipIcon('shield', 'violet')));
        box.innerHTML = tiles.join('');
    }

    // Due soon, from reminders plus dates already in the data (EMIs, card bills, expiries, maturities, leases).
    // Due soon, from reminders plus dates already in the data (EMIs, card bills, expiries, maturities, leases).
    renderUpcoming(d) {
        const box = document.getElementById('upcomingReminders');
        const items = this.computeUpcoming(d);
        this.setDueBadge(items);
        if (!box) return;
        const shown = items.slice(0, 12);
        if (!shown.length) { box.innerHTML = '<div class="list-empty">Nothing due in the next 30 days</div>'; return; }
        box.innerHTML = shown.map((i, idx) => {
            const when = `<span class="list-when${i.n < 0 ? ' neg' : i.n <= 7 ? ' warn' : ''}">${esc(relDay(i.date))}${i.n < 0 ? '<span class="sr-only"> (overdue)</span>' : ''}</span>`;
            const meta = i.amount ? money(i.amount) : i.meta ? esc(i.meta) : '';
            const actions = i.reminder
                ? `<span class="up-actions"><button type="button" class="icon-btn icon-btn-sm" data-done="${esc(i.id)}" aria-label="Mark ${esc(i.title)} done">${icon('check')}</button>`
                  + `<button type="button" class="icon-btn icon-btn-sm" data-snooze="${esc(i.id)}" aria-label="Move ${esc(i.title)} to tomorrow">${icon('alarm-clock')}</button></span>`
                : '';
            return `<div class="list-row up-row" style="--i:${idx}"><button type="button" class="list-main" data-peek="${i.table}:${esc(i.id)}">${chipIcon(...i.icon)}${when}<span class="list-title">${esc(i.title)}</span><span class="list-meta">${meta}</span></button>${actions}</div>`;
        }).join('');
    }


    closeColumnFilter(returnFocus = true) {
        const d = document.querySelector('.column-filter-dropdown');
        if (!d) return false;
        const trigger = document.querySelector(`#tableHead [data-filter="${d.dataset.field}"]`);
        d.remove();
        trigger?.setAttribute('aria-expanded', 'false');
        if (returnFocus) trigger?.focus();
        return true;
    }

    announce(text) {
        const el = document.getElementById('srStatus');
        if (el) el.textContent = text;
    }

    // Overlay focus management: the layer below goes inert; focus returns to the opener on close.
    pushLayer(el) {
        if (!el) return;
        this._layers = this._layers || [];
        if (this._layers.some(l => l.el === el)) return;
        const below = this._layers.length ? this._layers[this._layers.length - 1].el : document.getElementById('appContainer');
        this._layers.push({ el, below, opener: document.activeElement });
        if (below) below.inert = true;
    }

    popLayer(el, fallback = null) {
        const i = (this._layers || []).findIndex(l => l.el === el);
        if (i < 0) return;
        const [layer] = this._layers.splice(i, 1);
        if (layer.below && !this._layers.some(l => l.below === layer.below)) layer.below.inert = false;
        const opener = layer.opener?.isConnected && layer.opener !== document.body ? layer.opener : fallback;
        opener?.focus?.({ preventScroll: true });
    }

    // Mobile drawer: expose state, move focus in on open and back to the menu button on close.
    syncDrawer() {
        const sidebar = document.getElementById('sidebar');
        const btn = document.getElementById('mobileMenuBtn');
        const main = document.querySelector('.main-container');
        if (!sidebar || !btn) return;
        const open = sidebar.classList.contains('open');
        if (open === this._drawerOpen) return;
        this._drawerOpen = open;
        btn.setAttribute('aria-expanded', String(open));
        if (main) main.inert = open;
        if (open) (sidebar.querySelector('.nav-link.active') || sidebar.querySelector('.nav-link'))?.focus();
        else if (sidebar.contains(document.activeElement) || document.activeElement === document.body) btn.focus({ preventScroll: true });
    }

    // Re-read and repaint whatever screen is showing (used after writes made outside apiRequest).
    refreshCurrent() {
        this._tableCache?.clear();
        this._dashboardStatsCache = null;
        if (this.currentSection === 'dashboard') this.renderHome();
        else if (this.currentSection === 'family-tree') this.renderFamilyTree();
        else if (this.tables[this.currentSection]) this.loadTable(this.currentSection);
        this.updateDashboardStats();
    }

    toggleFormGroup(btn) {
        const open = btn.getAttribute('aria-expanded') !== 'true';
        btn.setAttribute('aria-expanded', String(open));
        document.querySelectorAll(`#formFields .form-group[data-group="${btn.dataset.toggleGroup}"]`).forEach(n => n.classList.toggle('is-collapsed', !open));
        if (open) document.querySelector(`#formFields .form-group[data-group="${btn.dataset.toggleGroup}"] .form-input`)?.focus();
    }

    async importRows(table, rows) {
        const allowed = new Set(this.tables[table].fields.filter(f => f.type !== 'file').map(f => f.name));
        let ok = 0, failed = 0;
        for (const row of rows) {
            const body = Object.fromEntries(Object.entries(row).filter(([k, v]) => allowed.has(k) && !isBlank(v) && typeof v !== 'object'));
            if (!Object.keys(body).length) continue;
            try { await this.apiRequest(`/api/${table}`, 'POST', body, { showLoader: false, quiet: true }); ok++; }
            catch (e) { failed++; }
        }
        return { ok, failed };
    }

    finishImport(ok, failed) {
        this.showToast(failed ? `Imported ${ok}, ${failed} failed` : `Imported ${ok}`, failed ? 'error' : 'success');
        this.refreshCurrent();
        const input = document.getElementById('importFileInput');
        if (input) input.value = '';
    }

    // Files picked inside a form (e.g. card images) are uploaded once the record exists.
    async uploadQueuedFiles(table, recordId) {
        const files = (this.reminderFiles || []).map(f => f.file || f).filter(f => f instanceof File);
        for (const file of files) {
            try {
                const data = await this.fileToBase64(file);
                await this.apiRequest(`/files/upload/${table}/${recordId}`, 'POST', { name: file.name, type: file.type || 'application/octet-stream', size: file.size, data }, { showLoader: false });
            } catch (e) {
                console.error('Upload failed:', file.name, e);
            }
        }
        this.reminderFiles = [];
    }


    // A money headline above each table (e.g. Properties: total value · on loan · rent/mo) — from SUMMARY.
    renderTableSummary(tableName, rows) {
        const box = document.getElementById('tableChartContainer');
        const make = SUMMARY[tableName];
        if (!box || !make || !(rows || []).length) return;
        const tiles = make(rows, this);
        box.style.display = 'block';
        box.innerHTML = `<div class="kpis kpi-cards">${tiles.map(([label, value, delta]) =>
            kpi(esc(label), typeof value === 'number' ? value.toLocaleString('en-IN') : value, delta || '')).join('')}</div><div id="tableChart"></div>`;
    }

    // ─── Cashflow: one bank account or card at a time, read like its passbook; "All banks" / "All cards" sum them up ───
    // Banks and cards are never added together: a card bill paid from the bank is the same money as the card's purchases.
    cashState() {
        if (!this._cf) {
            let pick = null;
            try { pick = localStorage.getItem('lv-cf-pick'); } catch (e) { }
            // `chosen`: nothing shows until a person is picked; the last account is remembered for when they are.
            this._cf = { pick, period: '12m', ...NO_CASH_FILTER, all: false, chosen: false, want: null, more: {} };
        }
        return this._cf;
    }

    /** Every bank account (busiest first) and card (most spent first) found in the entries. Also gives each bank row the balance after it. */
    cashAccounts() {
        const source = this._originalTableData || [];
        if (this._cashAccounts?.source === source) return this._cashAccounts;
        const found = new Map();
        for (const r of source) {
            const c = cashOf(r);
            if (!c.dated) continue;
            const key = `${c.card ? 'c' : 'b'}:${c.where || NO_ACCOUNT}`;
            (found.get(key) || found.set(key, { key, name: c.where || NO_ACCOUNT, card: c.card, balance: null, rows: [] }).get(key)).rows.push({ c, id: Number(r.id) });
        }
        const list = [...found.values()].map(a => {
            a.rows.sort((x, y) => x.c.day < y.c.day ? -1 : x.c.day > y.c.day ? 1 : x.id - y.id);
            a.cs = a.rows.map(x => x.c);
            a.day = a.cs.at(-1).day;
            // The newest printed balance, moved on by any entry added after it; then back through the older ones.
            const at = a.card ? -1 : a.cs.findLastIndex(c => c.balance !== null);
            if (at >= 0) {
                a.balance = a.cs[at].balance + sum(a.cs.slice(at + 1), c => c.inn - c.out);
                a.cs.reduceRight((after, c) => { c.after = after; return after - c.inn + c.out; }, a.balance);
            }
            delete a.rows;
            return a;
        }).sort((a, b) => (a.name === NO_ACCOUNT) - (b.name === NO_ACCOUNT) || (a.card && b.card ? sum(b.cs, c => c.out) - sum(a.cs, c => c.out) : b.cs.length - a.cs.length));
        return this._cashAccounts = { source, list, banks: list.filter(a => !a.card), cards: list.filter(a => a.card) };
    }

    /** Every saved bank account and credit card under whoever holds it, with the statement accounts placed among them.
     *  A statement account is matched to a saved one by its last 4 digits; one that matches none is the vault owner's (Self),
     *  since that's whose statements get imported. */
    cashHolders() {
        const { list } = this.cashAccounts(), saved = this._cashSaved || { banks: [], cards: [] }, members = this._familyMembers || [];
        const old = this._cashHolders;
        if (old && old.list === list && old.saved === saved && old.members === members) return old;
        const people = new Map();
        const person = (id, name) => {
            const m = isBlank(id) ? null : members.find(x => String(x.id) === String(id));
            const label = m ? m.name : String(name ?? '').trim().replace(/\bhuf\b/gi, 'HUF');
            const key = m ? `m${m.id}` : `n:${label.toLowerCase()}`;
            return people.get(key) || people.set(key, { key, name: label || 'Holder not set', rel: m?.relationship || (/\bHUF\b/.test(label) ? 'HUF' : ''),
                self: m?.relationship === 'Self', order: m ? Number(m.id) : 1e9, slots: [] }).get(key);
        };
        const slots = [];
        for (const b of saved.banks) {
            const no = last4(b.account_number);
            if (no) slots.push({ card: false, bank: bankShort(b.bank_name), no, who: person(b.family_member_id, b.account_holder || b.name), off: false });
        }
        // Debit cards spend from their bank account, so only credit cards are accounts of their own.
        for (const c of saved.cards) {
            const no = last4(c.card_number);
            if (no && /credit/i.test(c.card_type || '')) slots.push({ card: true, bank: bankShort(c.bank_name), no, who: person(c.family_member_id, c.card_holder_name), off: /expired|closed|block|inactive/i.test(c.status || '') });
        }
        const self = members.find(m => m.relationship === 'Self');
        for (const a of list) {
            const [, part, digits] = /^(.*?)\s*(\d{3,})$/.exec(a.name) || [null, a.name, ''];
            const bank = bankShort(part), no = digits.slice(-4), same = (s) => s.bank.toLowerCase() === bank.toLowerCase();
            const free = no ? slots.filter(s => !s.account && s.card === a.card && s.no === no) : [];
            const slot = free.find(same) || free[0];
            if (slot) { slot.account = a; continue; }
            slots.push({ card: a.card, bank, no: digits, who: self ? person(self.id) : person(null, 'Other accounts'), off: false, account: a });
        }
        // With statements first, in the accounts' own order (busiest bank, most spent card); then the rest, expired last.
        const rank = new Map(list.map((a, i) => [a, i]));
        const order = (s) => s.account ? rank.get(s.account) : 1e6 + (s.off ? 1e3 : 0);
        for (const s of slots) { s.name = s.account ? s.account.name : `${s.bank} ${s.no}`; s.who.slots.push(s); }
        const holders = [...people.values()].filter(p => p.slots.length).map(p => {
            p.slots.sort((x, y) => order(x) - order(y));
            return Object.assign(p, { banks: p.slots.filter(s => !s.card), cards: p.slots.filter(s => s.card), live: p.slots.filter(s => s.account).length });
        }).sort((a, b) => (b.live > 0) - (a.live > 0) || b.self - a.self || b.live - a.live || a.order - b.order || a.name.localeCompare(b.name));
        return this._cashHolders = { list, saved, members, holders };
    }

    /** What is on screen: one account; one person's banks ('b@<person>') or cards ('c@<person>'); a person with no statements
     *  ('p@<person>'); or everyone's banks ('b:') or cards ('c:'). `who` is the person it belongs to. Opens on the busiest bank account. */
    cashPick() {
        const { pick } = this.cashState(), { list, banks, cards } = this.cashAccounts(), { holders } = this.cashHolders();
        const scope = /^([bcp])@(.+)$/.exec(pick || '');
        const who = scope && holders.find(h => h.key === scope[2]);
        if (who) {
            const view = scope[1] === 'c' ? 'cards' : 'bank';
            const names = scope[1] === 'p' ? [] : who[view === 'cards' ? 'cards' : 'banks'].filter(s => s.account).map(s => s.account.name);
            if (scope[1] === 'p' ? !who.live : names.length) return { account: null, key: pick, view, who, names: new Set(names) };
        }
        const whole = (pick === 'b:' && banks.length) || (pick === 'c:' && cards.length);
        const account = whole ? null : list.find(a => a.key === pick) || banks[0] || cards[0] || null;
        return { account, key: account?.key || (whole ? pick : 'b:'), view: (account ? account.card : pick === 'c:') ? 'cards' : 'bank',
            who: account ? holders.find(h => h.slots.some(s => s.account === account)) : null, names: null };
    }

    /** Where picking a person lands: their bank with the newest statement, else their top card, else their (empty) page.
     *  '*' is the whole family. */
    cashPersonPick(key) {
        if (key === '*') return 'b:';
        const p = this.cashHolders().holders.find(h => h.key === key);
        if (!p) return null;
        const newest = (list) => list.filter(s => s.account).map(s => s.account).sort((a, b) => a.day < b.day ? 1 : a.day > b.day ? -1 : 0)[0];
        const first = newest(p.banks) || p.cards.find(s => s.account)?.account;
        return first ? first.key : `p@${p.key}`;
    }

    /** A person named in the address, applied once the rows are loaded. */
    cashTakeWant() {
        const st = this.cashState();
        if (st.chosen || !st.want) return;
        const to = this.cashPersonPick(st.want);
        st.want = null;
        if (to) Object.assign(st, { chosen: true, pick: to });
    }

    /** Show one person (their newest bank first), or the chooser (null). `push` adds it to the browser history. */
    setCashWho(key, { push = false } = {}) {
        const st = this.cashState(), was = st.chosen ? this.cashPick().who?.key || '*' : null;
        const to = key ? this.cashPersonPick(key) : null;
        if (key && !to) return;
        Object.assign(st, NO_CASH_FILTER, { chosen: !!key, bigAll: false, more: {} }, to ? { pick: to } : {});
        if (push) history.pushState({ cf: 'who' }, '', key ? `#/income_sheet/@${encodeURIComponent(key)}` : '#/income_sheet');
        this.activeFilters = {};
        this.renderCashflow();
        this.createTableHeaders(this.tables.income_sheet, 'income_sheet');
        this.applyAllFilters();
        document.querySelector('.main-content')?.scrollTo(0, 0);
        // Focus follows: into the person's page, or back onto the tile you left.
        (key ? document.querySelector('.cf-back') : [...document.querySelectorAll('.cf-person-card')].find(b => b.dataset.v === was))?.focus({ preventScroll: true });
    }

    /** The rows behind the current table: for cashflow, only those of the chosen account, period and filter. */
    scopedRows() {
        const rows = this._originalTableData || [];
        if (this.currentTable !== 'income_sheet' || this._dataTable !== 'income_sheet') return rows;
        if (!this.cashState().chosen) return [];
        const { bucket, cat, flow, owner } = this.cashState();
        const m = this.cashModel();
        if (bucket === null && !cat && !flow && !owner) return m.rows;
        const { side, id } = cashFlowKey(flow);
        return m.rows.filter(r => {
            const c = cashOf(r);
            return (bucket === null || c[m.by] === bucket) && (!cat || c.category === cat) && (!owner || (c.out && cashOwner(c) === owner))
                && (!side || (c[side] && (!id || c.name.toLowerCase() === id)));
        });
    }

    /** The months a period covers for one set of entries. '12m' runs to its own latest entry, so it is never empty. */
    cashSpan(cs, want) {
        const last = cs.reduce((a, c) => Math.max(a, c.month), 0);
        const first = cs.reduce((a, c) => c.dated ? Math.min(a, c.month) : a, last);
        const years = [...new Set(cs.filter(c => c.dated).map(c => c.fy))].sort((a, b) => b - a);
        const period = want === 'all' || years.includes(Number(want)) ? want : '12m';
        const keep = period === 'all' ? () => true : period === '12m' ? c => c.month > last - 12 : c => c.fy === Number(period);
        return { last, first, years, period, keep };
    }

    /** Totals for the chosen account and period; kept until the rows, the account or the period change. */
    cashModel() {
        const { period: want } = this.cashState();
        const source = this._originalTableData || [];
        const { key, view, account, who, names: scope } = this.cashPick();
        const old = this._cashModel;
        if (old && old.source === source && old.key === key && old.want === want && old.who === who) return old;

        const mine = source.filter(r => { const c = cashOf(r), where = c.where || NO_ACCOUNT; return c.card === (view === 'cards') && (!account || where === account.name) && (!scope || scope.has(where)); });
        const all = mine.map(cashOf);
        const { last, first, years, period, keep } = this.cashSpan(all, want);
        const rows = mine.filter(r => keep(cashOf(r)));
        const cs = rows.map(cashOf);

        const by = period === 'all' ? 'fy' : 'month';
        // Months run from the first entry to the latest, so a half-covered year is neither padded nor averaged over 12.
        const from = period === 'all' ? first : Math.max(first, period === '12m' ? last - 11 : Number(period) * 12 + 3);
        const to = /^\d{4}$/.test(period) ? Math.min(Number(period) * 12 + 14, last) : last;
        const start = period === 'all' ? years.at(-1) : from, end = period === 'all' ? years[0] : to;
        const buckets = years.length ? Array.from({ length: end - start + 1 }, (_, i) => ({ id: start + i, income: 0, spending: 0, inn: 0, out: 0, paid: 0, close: null })) : [];
        const cats = new Map(), places = new Map(), names = { inn: new Map(), out: new Map() };
        for (const c of cs) {
            const b = buckets[c[by] - start];
            const bill = c.category === 'Card Bills' ? c.inn : 0;
            if (b) { b.income += c.income; b.spending += c.spending; b.inn += c.inn; b.out += c.out; b.paid += bill; }
            const t = cats.get(c.category) || cats.set(c.category, { name: c.category, group: c.group, inn: 0, out: 0, n: 0, own: 0 }).get(c.category);
            t.inn += c.inn; t.out += c.out; t.n++;
            const side = c.out ? 'out' : 'inn', id = c.name.toLowerCase();
            const w = names[side].get(id) || names[side].set(id, { id, name: c.name, sub: c.category, value: 0, n: 0 }).get(id);
            w.value += c[side]; w.n++;
            if (view === 'cards') {
                if (c.out && ['Personal', 'Common'].includes(c.owner)) t.own += c.out;
                const p = places.get(c.where) || places.set(c.where, { name: c.where, spent: 0, paid: 0, refunds: 0, n: 0, split: { Personal: 0, Company: 0, Common: 0, Others: 0 }, count: {} }).get(c.where);
                if (c.out) { const o = cashOwner(c); p.spent += c.out; p.n++; p.split[o] += c.out; p.count[o] = (p.count[o] || 0) + 1; }
                else if (bill) p.paid += c.inn; else p.refunds += c.inn;
            }
        }
        // Balance at the end of each month, walked back from the newest one; what is left is the opening balance.
        let opening = null, closing = null;
        if (account && account.balance !== null) {
            closing = account.balance - sum(all.filter(c => c.month > to), c => c.inn - c.out);
            opening = [...buckets].reverse().reduce((bal, b) => { b.close = bal; return bal - b.inn + b.out; }, closing);
        }
        const days = cs.map(c => c.day).filter(Boolean).sort();
        return this._cashModel = { source, key, account, who, none: !!scope && !scope.size, view, want, period, last, years, months: to - from + 1, rows, by, buckets, opening, closing, days: [days[0], days.at(-1)],
            cats: [...cats.values()], places: [...places.values()].sort((a, b) => b.spent - a.spent), names: { inn: [...names.inn.values()], out: [...names.out.values()] },
            inn: sum(cs, c => c.inn), out: sum(cs, c => c.out), income: sum(cs, c => c.income), spending: sum(cs, c => c.spending), review: cs.filter(c => c.group === 'review') };
    }

    renderCashflow() {
        const box = document.getElementById('tableChartContainer');
        if (!box || this.currentTable !== 'income_sheet') return;
        const some = !!this._originalTableData?.length;
        box.style.display = some ? 'block' : 'none';
        if (!some) { box.innerHTML = ''; return; }
        if (!this.cashState().chosen) {
            document.getElementById('tableSection')?.setAttribute('data-cf', 'none');
            box.innerHTML = `<div class="cf">${this.cashChooseHtml()}</div>`;
            window.refreshIcons?.();
            return;
        }
        const m = this.cashModel(), { view, account } = m;
        // The list shows the running balance for one bank account, and which account it was everywhere else.
        document.getElementById('tableSection')?.setAttribute('data-cf', m.none ? 'none' : account && m.closing !== null ? 'passbook' : 'mixed');
        this._cashTips = [];
        const shown = `${m.key}|${m.period}`, entering = this._cashShown !== shown;
        this._cashShown = shown;
        const option = (v, label) => `<option value="${v}"${String(m.period) === String(v) ? ' selected' : ''}>${esc(label)}</option>`;
        const day = (v) => esc(fmtDate(v, { year: 'always' }));
        const [main, below] = m.none ? [`<section class="cf-panel cf-none"><p><b>No statements for ${esc(m.who.name)} yet.</b></p><p class="muted">Their accounts are listed above. Once a statement is imported, it shows here like the others.</p></section>`, '']
            : account ? (view === 'cards' ? this.cashCardHtml(m) : this.cashBookHtml(m)) : (view === 'cards' ? this.cashCardsHtml(m) : this.cashBankHtml(m));
        box.innerHTML = `<div class="cf${entering ? ' is-entering' : ''}">
            <div class="cf-shell">
                ${this.cashRailHtml(m)}
                <div class="cf-main">
                    <div class="cf-bar">
                        <h2>${esc(m.none ? m.who.name : account ? account.name : view === 'cards' ? 'All cards' : 'All banks')}${m.days[0] ? ` <span class="muted">${day(m.days[0])} – ${day(m.days[1])}</span>` : ''}</h2>
                        ${m.years.length ? `<select id="cfPeriod" class="input" aria-label="Period">${option('12m', `12 months to ${monthName(m.last)}`)}${m.years.map(y => option(y, fyName(y))).join('')}${option('all', 'All years')}</select>` : ''}
                    </div>
                    ${main}
                </div>
            </div>
            ${below}
            ${m.none ? '' : '<div id="cfBig"></div><div class="cf-list" id="cfList"></div>'}
        </div>`;
        this.markCashFilters();
    }

    /** One person's accounts, under a header that says whose they are and leads back to the chooser.
     *  Banks then cards, newest-statement first; "All" at the end of a row; accounts with no statement folded away. */
    cashRailHtml(m) {
        const { holders } = this.cashHolders(), { period, more } = this.cashState();
        const live = holders.filter(p => p.live);
        const who = m.who || (live.length === 1 ? live[0] : null);
        const spent = (a) => { const { keep } = this.cashSpan(a.cs, period); return sum(a.cs.filter(keep), c => c.out); };
        const value = (a) => a.card ? spent(a) : a.balance;
        const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
        const slots = (kind) => (who ? [who] : live).flatMap(p => p[kind]);
        const acc = (s) => {
            if (!s.account) return `<span class="cf-acc is-empty">${chipIcon(s.card ? 'credit-card' : 'landmark', 'slate')}<span class="cf-acc-name">${esc(s.name)}<small>${s.off ? 'Expired' : 'No statement'}</small></span></span>`;
            const a = s.account, v = value(a);
            return `<button type="button" class="cf-acc" data-cf-do="pick" data-v="${esc(a.key)}" aria-pressed="${a.key === m.key}">${chipIcon(s.card ? 'credit-card' : 'landmark', cashHue(a.name))}<span class="cf-acc-name">${esc(a.name)}<small>${a.card ? 'Spent' : esc(fmtDate(a.day, { year: 'always' }))}</small></span><b>${v === null ? '' : money(v, { compact: true })}</b></button>`;
        };
        const row = (kind, label, ico, allKey) => {
            const list = slots(kind), on = list.filter(s => s.account), off = list.filter(s => !s.account);
            if (!list.length) return '';
            const accounts = on.map(s => s.account);
            const known = accounts.filter(a => a.balance !== null);
            const v = kind === 'cards' ? sum(accounts, spent) : known.length ? sum(known, a => a.balance) : null;
            const all = accounts.length > 1 ? `<button type="button" class="cf-acc is-all" data-cf-do="pick" data-v="${esc(allKey)}" aria-pressed="${m.key === allKey}">${chipIcon(ico, 'slate')}<span class="cf-acc-name">${label === 'Banks' ? 'All banks' : 'All cards'}<small>${plural(accounts.length, kind === 'cards' ? 'card' : 'account')}</small></span><b>${v === null ? '' : money(v, { compact: true })}</b></button>` : '';
            // With nothing imported, the saved accounts are all there is to show; otherwise they wait behind a toggle.
            const open = !on.length || more[kind];
            const toggle = on.length && off.length ? `<button type="button" class="link-btn cf-more-acc" data-cf-do="moreacc" data-v="${kind}" aria-expanded="${!!more[kind]}">${more[kind] ? 'Hide' : `+${off.length} without statement${off.length === 1 ? '' : 's'}`}</button>` : '';
            return `<div class="cf-kind"><span class="cf-kind-name">${label}${on.length ? ` <span class="muted tabular">${on.length}</span>` : ''}</span><div class="cf-accs">${on.map(acc).join('')}${all}${open ? off.map(acc).join('') : ''}${toggle}</div></div>`;
        };
        const updated = (p) => { const days = p.slots.filter(s => s.account).map(s => s.account.day).sort(); return days.length ? `Updated ${fmtDate(days.at(-1), { year: 'always' })}` : 'No statements yet'; };
        const face = who ? this.cashFace(who) : chipIcon('users', 'slate');
        return `<nav class="cf-who" aria-label="Accounts of ${esc(who ? who.name : 'the family')}">
                <div class="cf-head">
                    <button type="button" class="cf-back" data-cf-do="people">${icon('chevron-left')}<span>People</span></button>
                    <span class="cf-head-who">${face}<span class="cf-head-text"><b>${esc(who ? who.name : 'All family')}</b>${who?.rel ? `<span class="cf-rel">${esc(who.rel === 'HUF' ? 'Family (HUF)' : who.rel)}</span>` : ''}</span></span>
                    <span class="cf-head-meta">${esc(who ? updated(who) : `${live.length} people`)}</span>
                </div>
                ${row('banks', 'Banks', 'landmark', who ? `b@${who.key}` : 'b:')}
                ${row('cards', 'Cards', 'credit-card', who ? `c@${who.key}` : 'c:')}
            </nav>`;
    }

    cashFace(p) {
        return p.rel === 'HUF' ? chipIcon('house', 'amber') : chip(esc(initials(p.name)), genHue(p.rel), { round: true, text: true });
    }

    /** Before anything else: whose money? Family order, full names, no figures. */
    cashChooseHtml() {
        const { holders } = this.cashHolders(), live = holders.filter(p => p.live);
        const ORDER = ['self', 'spouse', 'father', 'mother', 'son', 'daughter', 'brother', 'sister'];
        const rank = (p) => p.rel === 'HUF' ? 99 : (i => i < 0 ? 50 : i)(ORDER.indexOf(String(p.rel).toLowerCase()));
        const people = [...holders].sort((a, b) => rank(a) - rank(b) || a.order - b.order || a.name.localeCompare(b.name));
        const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
        const newest = (p) => p.slots.filter(s => s.account).map(s => s.account.day).sort().at(-1);
        const tile = (key, name, lead, meta, status, quiet) => `<button type="button" class="cf-person-card${quiet ? ' is-quiet' : ''}" data-cf-do="who" data-v="${esc(key)}">
                ${lead}
                <b class="cf-person-name">${esc(name)}</b>
                <small class="cf-person-sub">${esc(meta)}</small>
                <span class="cf-person-status">${esc(status)}</span>
            </button>`;
        return `<nav class="cf-who cf-choose" aria-label="Choose a person">
                <h3>Choose a person</h3>
                <div class="cf-people">
                    ${people.map(p => tile(p.key, p.name, this.cashFace(p),
                        [p.rel === 'HUF' ? 'Family (HUF)' : p.rel, p.banks.length && plural(p.banks.length, 'bank'), p.cards.length && plural(p.cards.length, 'card')].filter(Boolean).join(' · '),
                        p.live ? `Updated ${fmtDate(newest(p), { year: 'always' })}` : 'No statements yet', !p.live)).join('')}
                    ${live.length > 1 ? tile('*', 'All family', chipIcon('users', 'slate'), 'Every bank and card', `${live.length} people with statements`, false) : ''}
                </div>
            </nav>`;
    }

    /** Entries over ₹50,000 in what the list below shows (account, period and filters), newest first. */
    cashBigHtml() {
        const m = this.cashModel(), st = this.cashState(), LIMIT = 8;
        const big = this.scopedRows().map(r => ({ id: r.id, c: cashOf(r) })).filter(x => x.c.amount > CASH_BIG)
            .sort((a, b) => a.c.day < b.c.day ? 1 : a.c.day > b.c.day ? -1 : Number(b.id) - Number(a.id));
        const title = `Over ${moneyText(CASH_BIG)}`;
        if (!big.length) return `<section class="cf-panel cf-big"><h3><span>${title}</span></h3><p class="list-empty">No entries over ${moneyText(CASH_BIG)}</p></section>`;
        const inn = sum(big, x => x.c.inn), out = sum(big, x => x.c.out), shown = st.bigAll || big.length <= LIMIT + 1 ? big : big.slice(0, LIMIT);
        return `<section class="cf-panel cf-big">
            <h3><span>${title} <span class="muted tabular">${big.length.toLocaleString('en-IN')}</span></span><span class="cf-big-sum">${inn ? `<span>In ${money(inn, { compact: true, signed: true })}</span>` : ''}${out ? `<span>Out ${money(-out, { compact: true, signed: true })}</span>` : ''}</span></h3>
            <div class="cf-big-list">${shown.map(({ id, c }) => `<button type="button" class="cf-big-row" data-peek="income_sheet:${esc(id)}">
                <span class="cf-big-day">${esc(fmtDate(c.day, { year: 'always' }))}</span>
                <span class="cf-big-name">${esc(c.name)}<small>${esc(c.category)}${!m.account && c.where ? ` · ${esc(c.where)}` : ''}</small></span>
                <span class="cf-big-amt">${money(c.inn || -c.out, { signed: true })}</span></button>`).join('')}</div>
            ${shown.length < big.length || st.bigAll ? `<button type="button" class="link-btn cf-more" data-cf-do="bigall" aria-expanded="${!!st.bigAll}">${st.bigAll ? 'Show less' : `Show all ${big.length.toLocaleString('en-IN')}`}</button>` : ''}
        </section>`;
    }

    // One bank account: opening + in − out = balance, then the same month by month, then who was on the other side.
    cashBookHtml(m) {
        const day = (v) => esc(fmtDate(v, { year: 'always' }));
        const count = (list) => { const n = sum(list, w => w.n); return `${n.toLocaleString('en-IN')} entr${n === 1 ? 'y' : 'ies'}`; };
        const known = m.closing !== null;
        const tiles = [this.cashFlowKpi('inn|', 'Money in', this.cashMoney(m.inn, { signed: true }), count(m.names.inn)), this.cashFlowKpi('out|', 'Money out', this.cashMoney(-m.out), count(m.names.out))];
        if (known) { tiles.unshift(kpi('Opening balance', this.cashMoney(m.opening), day(m.days[0]))); tiles.push(kpi('Balance', this.cashMoney(m.closing), day(m.days[1]))); }
        else tiles.push(kpi('Net', this.cashMoney(m.inn - m.out, { signed: true })));
        return [`<div class="kpis kpi-cards cf-n${tiles.length}">${tiles.join('')}</div>
            ${this.cashMonths(m, [['Money in', 'inn', 's3'], ['Money out', 'out', 's2'], ...(known ? [['Balance', 'close']] : [])])}`,
            `<div class="cf-grid cf-even">${this.cashWho('Money in from', m.names.inn, m.inn, 's3', 'inn')}${this.cashWho('Money out to', m.names.out, m.out, 's2', 'out')}</div>`];
    }

    // One card: spent, refunded and paid, who it was for, then where.
    cashCardHtml(m) {
        const p = m.places[0] || { spent: 0, paid: 0, refunds: 0, n: 0, split: {}, count: {} };
        const owners = Object.entries(p.split).map(([name, value]) => ({ name, value, n: p.count[name] || 0 }));
        return [`<div class="kpis kpi-cards cf-n3">${this.cashFlowKpi('out|', 'Spent', this.cashMoney(p.spent), `${p.n.toLocaleString('en-IN')} purchase${p.n === 1 ? '' : 's'}`)}${kpi('Refunded', this.cashMoney(p.refunds))}${kpi('Paid', this.cashMoney(p.paid))}</div>
            <section class="cf-panel"><h3>Who it was for</h3>${this.cashBars(owners, p.spent, 's1', 'spending', { act: 'owner' })}</section>
            ${this.cashMonths(m, [['Spent', 'out', 's2'], ['Paid', 'paid', 's3']])}`,
            `<div class="cf-grid cf-even">${this.cashWho('Spent at', m.names.out, p.spent, 's2', 'out')}<section class="cf-panel"><h3>Spent on</h3>${this.cashBars(m.cats.map(c => ({ ...c, value: c.out })), p.spent, 's2', 'spending')}</section></div>`];
    }

    cashFlowKpi(flow, label, value, delta) {
        return `<button type="button" class="kpi" data-cf-do="flow" data-v="${flow}"><span class="kpi-label">${label}</span><span class="kpi-value">${value}</span><span class="kpi-delta">${delta}</span></button>`;
    }

    cashWho(title, list, total, tone, side) {
        return `<section class="cf-panel"><h3>${title}<span class="cf-sum">${money(total, { compact: true })}</span></h3>${this.cashBars(list, total, tone, side === 'inn' ? 'money in' : 'money out', { act: 'flow', value: (c) => `${side}|${c.id}` })}</section>`;
    }

    /** Month by month (or year by year), newest first, with a bar beside each amount. A row filters the list. */
    cashMonths(m, cols) {
        const max = Math.max(1, ...m.buckets.flatMap(b => cols.filter(c => c[2]).map(([, k]) => b[k])));
        const cell = (b, [, k, tone]) => !tone ? `<td><b>${this.cashMoney(b[k])}</b></td>`
            : `<td><span class="cf-cell"><span class="cf-track" aria-hidden="true"><i class="${tone}" style="width:${(b[k] / max * 100).toFixed(2)}%"></i></span><span>${b[k] ? this.cashMoney(b[k]) : '<span class="muted">—</span>'}</span></span></td>`;
        return `<section class="cf-panel cf-months-box"><table class="cf-moved cf-months"><thead><tr><th scope="col">${m.by === 'fy' ? 'Year' : 'Month'}</th>${cols.map(([label]) => `<th scope="col">${label}</th>`).join('')}</tr></thead><tbody>
            ${[...m.buckets].reverse().map(b => `<tr data-cf-do="bucket" data-v="${b.id}"><th scope="row"><button type="button" data-cf-do="bucket" data-v="${b.id}">${esc(m.by === 'fy' ? fyName(b.id) : monthName(b.id))}</button></th>${cols.map(c => cell(b, c)).join('')}</tr>`).join('')}</tbody></table></section>`;
    }

    cashBankHtml(m) {
        const perMonth = (v) => v ? `${money(v / m.months, { compact: true })} / month` : '';
        const left = m.income - m.spending;
        const n = m.review.length;
        const of = (g) => m.cats.filter(c => c.group === g);
        const spent = of('spending').map(c => ({ ...c, value: c.out - c.inn }));
        const earned = of('income').map(c => ({ ...c, value: c.inn - c.out }));
        const moved = of('moved').sort((a, b) => (b.inn + b.out) - (a.inn + a.out));
        const review = `<${n ? 'button type="button" data-cf-do="cat" data-v="Unclassified"' : 'div'} class="kpi${n ? ' cf-review' : ''}"><span class="kpi-label">To review</span><span class="kpi-value">${n.toLocaleString('en-IN')}</span>`
            + `<span class="kpi-delta">${n ? `<span>In ${money(sum(m.review, c => c.inn), { compact: true })}</span> <span>Out ${money(sum(m.review, c => c.out), { compact: true })}</span>` : ''}</span></${n ? 'button' : 'div'}>`;
        return [`<div class="kpis kpi-cards">${kpi('Income', this.cashMoney(m.income), perMonth(m.income))}${kpi('Spending', this.cashMoney(m.spending), perMonth(m.spending))}${kpi('Left over', this.cashMoney(left, { signed: true }), m.income > 0 ? `${Math.round(left / m.income * 100)}% of income`.replace('-', MINUS) : '')}${review}</div>
            <section class="cf-panel"><h3>Income and spending<span class="cf-legend"><span><i class="swatch s3"></i>Income</span><span><i class="swatch s2"></i>Spending</span></span></h3>${this.cashColumns(m)}</section>`,
            `<div class="cf-grid cf-three">
                <section class="cf-panel"><h3>Where it came from</h3>${this.cashBars(earned, m.income, 's3', 'income')}</section>
                <section class="cf-panel"><h3>Where it went</h3>${this.cashBars(spent, m.spending, 's2', 'spending')}</section>
                <section class="cf-panel"><h3>Money moved</h3>${moved.length ? `<table class="cf-moved"><thead><tr><th scope="col"><span class="sr-only">Category</span></th><th scope="col">In</th><th scope="col">Out</th><th scope="col">Net</th></tr></thead><tbody>
                    ${moved.map(c => `<tr data-cf-do="cat" data-v="${esc(c.name)}"><th scope="row"><button type="button" data-cf-do="cat" data-v="${esc(c.name)}">${esc(c.name)}</button></th><td>${c.inn ? money(c.inn, { compact: true }) : '<span class="muted">—</span>'}</td><td>${c.out ? money(c.out, { compact: true }) : '<span class="muted">—</span>'}</td><td><b>${money(c.inn - c.out, { compact: true })}</b></td></tr>`).join('')}</tbody></table>` : '<p class="list-empty">Nothing moved</p>'}</section>
            </div>`];
    }

    cashCardsHtml(m) {
        const t = (k) => sum(m.places, p => p[k]);
        const owner = (k) => sum(m.places, p => p.split[k]);
        const spent = t('spent'), refunds = t('refunds'), own = owner('Personal') + owner('Common');
        const share = (v) => spent ? `${Math.round(v / spent * 100)}% of spend` : '';
        const buys = t('n');
        return [`<div class="kpis kpi-cards">${kpi('Spent', this.cashMoney(spent), `${buys.toLocaleString('en-IN')} purchase${buys === 1 ? '' : 's'}`)}${kpi('Personal', this.cashMoney(owner('Personal')), share(owner('Personal')))}${kpi('Company', this.cashMoney(owner('Company')), share(owner('Company')))}${kpi('Paid', this.cashMoney(t('paid')), refunds ? `${money(refunds)} refunded` : '')}</div>
            <div class="cf-cards">${m.places.map((p, i) => this.cashCardTile(p, i)).join('')}</div>`,
            `<section class="cf-panel"><h3>Personal and common spending</h3><div class="cf-two">${this.cashBars(m.cats.filter(c => c.own).map(c => ({ ...c, value: c.own })), own, 's1', 'personal and common spending')}</div></section>`];
    }

    cashCardTile(p, i) {
        const no = p.name.split(' ').at(-1), bank = p.name.slice(0, -no.length).trim() || p.name;
        const hue = cashHue(p.name);
        const parts = Object.entries(p.split).map(([k, v], j) => [k, v, `s${j + 1}`]).filter(x => x[1] > 0);
        const tip = this.cashTip(p.name, [...parts.map(([k, v, cls]) => [k, moneyText(v), cls]), ['Paid', moneyText(p.paid)], ...(p.refunds ? [['Refunded', moneyText(p.refunds)]] : [])]);
        return `<button type="button" class="cf-card c-${hue}" data-cf-do="pick" data-v="c:${esc(p.name)}" style="--i:${i}"${tip}>
            <span class="cf-card-top">${chipIcon('credit-card', hue)}<b>${esc(bank)}</b><span class="tabular">•••• ${esc(no)}</span></span>
            <span class="cf-card-nums"><span><span class="kpi-label">Spent</span><b>${money(p.spent, { compact: true })}</b></span><span><span class="kpi-label">Paid</span><b>${money(p.paid, { compact: true })}</b></span></span>
            <span class="cf-split">${parts.map(([, v, cls]) => `<i class="${cls}" style="flex-grow:${v}"></i>`).join('')}</span>
            <span class="cf-keys">${parts.map(([k, v, cls]) => `<span><i class="swatch ${cls}"></i>${k} <b>${money(v, { compact: true })}</b></span>`).join('')}</span>
        </button>`;
    }

    // Full rupees where there is room, lakh/crore on phones.
    cashMoney(v, o = {}) {
        return `<span class="full">${money(v, o)}</span><span class="compact">${money(v, { ...o, compact: true })}</span>`;
    }

    /** Registers a tooltip: title and [label, value, swatch?] lines. Returns the attributes for its element. */
    cashTip(title, lines) {
        this._cashTips.push([title, lines]);
        return ` data-tip="${this._cashTips.length - 1}" aria-label="${esc(`${title}: ${lines.map(([l, v]) => `${l} ${v}`).join(', ')}`)}"`;
    }

    cashColumns(m) {
        const top = Math.max(0, ...m.buckets.flatMap(b => [b.income, b.spending]));
        if (!top) return '<p class="list-empty">No income or spending</p>';
        const rough = top / 4, mag = 10 ** Math.floor(Math.log10(rough));
        const step = [1, 2, 2.5, 5, 10].find(k => k * mag >= rough) * mag;
        const max = Math.ceil(top / step - 1e-9) * step;
        const axis = (v) => v >= 1e7 ? `${+(v / 1e7).toFixed(2)} Cr` : v >= 1e5 ? `${+(v / 1e5).toFixed(2)} L` : v >= 1e4 ? `${+(v / 1e3).toFixed(1)}K` : v.toLocaleString('en-IN');
        const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
        const height = (v) => v > 0 ? `max(2px, ${(v / max * 100).toFixed(2)}%)` : '0';
        const year = m.by === 'fy';
        return `<div class="cf-chart" role="group" aria-label="Income and spending by ${year ? 'year' : 'month'}">
            <div class="cf-axis" aria-hidden="true">${ticks.map(v => `<span style="bottom:${v / max * 100}%">${v ? '₹' : ''}${axis(v)}</span>`).join('')}</div>
            <div class="cf-plot"><div class="cf-lines" aria-hidden="true">${ticks.map(v => `<i style="bottom:${v / max * 100}%"></i>`).join('')}</div>
                ${m.buckets.map((b, i) => {
            const full = year ? fyName(b.id) : monthName(b.id);
            const tip = this.cashTip(full, [['Income', moneyText(b.income), 's3'], ['Spending', moneyText(b.spending), 's2'], ['Left over', moneyText(b.income - b.spending)]]);
            const small = year ? '' : i === 0 || b.id % 12 === 0 ? Math.floor(b.id / 12) : '';
            return `<button type="button" class="cf-col" data-cf-do="bucket" data-v="${b.id}" style="--i:${i}"${tip}><span class="cf-cols"><i class="s3" style="height:${height(b.income)}"></i><i class="s2" style="height:${height(b.spending)}"></i></span><span class="cf-x">${year ? `${String(b.id).slice(2)}–${String(b.id + 1).slice(2)}` : esc(monthName(b.id, { month: 'short' }).slice(0, 3))}${small ? `<small>${small}</small>` : ''}</span></button>`;
        }).join('')}</div></div>`;
    }

    cashBars(items, total, tone, what, { act = 'cat', value = (c) => c.name } = {}) {
        const list = items.filter(c => Math.abs(c.value) >= 0.5).sort((a, b) => b.value - a.value);
        if (!list.length) return `<p class="list-empty">No ${what}</p>`;
        const max = Math.max(list[0].value, 1), LIMIT = 8;
        const extra = list.length > LIMIT + 1;
        return `<div class="cf-bars${extra && !this._cf.all ? ' is-short' : ''}${act === 'flow' ? ' is-names' : ''}">${list.map((c, i) => {
            const pctOf = total > 0 ? ` · ${(c.value / total * 100).toFixed(c.value / total < .1 ? 1 : 0)}%`.replace('-', MINUS) : '';
            return `<button type="button" class="cf-bar-row${extra && i >= LIMIT ? ' is-extra' : ''}" data-cf-do="${act}" data-v="${esc(value(c))}" style="--i:${Math.min(i, 12)}"${this.cashTip(c.name, [[`${c.n.toLocaleString('en-IN')} entr${c.n === 1 ? 'y' : 'ies'}${pctOf}`, moneyText(c.value), tone]])}>`
                + `<span class="cf-bar-name">${esc(c.name)}${c.sub ? ` <small>${esc(c.sub)}</small>` : ''}</span><span class="cf-track"><i class="${tone}" style="width:${Math.max(0, c.value / max * 100).toFixed(2)}%"></i></span><span class="cf-bar-val">${money(c.value, { compact: true })}</span></button>`;
        }).join('')}${extra ? `<button type="button" class="link-btn cf-more" data-cf-do="more" aria-expanded="${this._cf.all}">${this._cf.all ? 'Show less' : `${(list.length - LIMIT).toLocaleString('en-IN')} more`}</button>` : ''}</div>`;
    }

    showCashTip(el) {
        let t = document.getElementById('cfTip');
        const data = el && this._cashTips?.[el.dataset.tip];
        if (!data) { if (t) t.hidden = true; return; }
        if (!t) { t = document.createElement('div'); t.id = 'cfTip'; t.className = 'cf-tip'; t.setAttribute('aria-hidden', 'true'); document.body.appendChild(t); }
        t.innerHTML = `<b>${esc(data[0])}</b>${data[1].map(([l, v, cls]) => `<span class="cf-tip-row">${cls ? `<i class="${cls}"></i>` : '<i></i>'}<b>${esc(v)}</b><span>${esc(l)}</span></span>`).join('')}`;
        t.hidden = false;
        const r = el.getBoundingClientRect(), w = t.offsetWidth, h = t.offsetHeight;
        t.style.left = `${Math.max(8, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 8))}px`;
        t.style.top = `${r.top - h - 8 > 8 ? r.top - h - 8 : r.bottom + 8}px`;
    }

    // Filters only touch the list and the pressed marks: the charts stay as drawn.
    markCashFilters() {
        const st = this.cashState(), m = this.cashModel();
        document.querySelectorAll('#tableChartContainer [data-cf-do="bucket"], #tableChartContainer [data-cf-do="cat"], #tableChartContainer [data-cf-do="flow"], #tableChartContainer [data-cf-do="owner"]').forEach(el => {
            const on = String(st[el.dataset.cfDo]) === el.dataset.v;
            if (el.tagName === 'TR') el.classList.toggle('is-on', on); else el.setAttribute('aria-pressed', String(on));
        });
        const head = document.getElementById('cfList');
        if (!head) { window.refreshIcons?.(); return; }
        const { side, id } = cashFlowKey(st.flow);
        const way = m.view === 'cards' ? 'Spent' : side === 'inn' ? 'Money in' : 'Money out';
        const flow = side && (id ? `${way} · ${m.names[side].find(w => w.id === id)?.name || id}` : way);
        const chips = [['bucket', st.bucket === null ? '' : m.by === 'fy' ? fyName(st.bucket) : monthName(st.bucket), st.bucket], ['cat', st.cat, st.cat], ['flow', flow, st.flow], ['owner', st.owner, st.owner]].filter(c => c[1]);
        const big = document.getElementById('cfBig');
        if (big) big.innerHTML = this.cashBigHtml();
        head.innerHTML = `<h3>Entries <span class="muted tabular" id="cfCount">${(this.filteredData?.length || 0).toLocaleString('en-IN')}</span></h3>${chips.map(([k, label, v]) => `<button type="button" class="cf-chip" data-cf-do="${k}" data-v="${esc(v)}" aria-label="Remove filter ${esc(label)}">${esc(label)}${icon('x')}</button>`).join('')}${chips.length > 1 ? '<button type="button" class="link-btn" data-cf-do="clear">Clear all</button>' : ''}`;
        window.refreshIcons?.();
    }

    setCashFilter(next = NO_CASH_FILTER) {
        Object.assign(this.cashState(), next);
        this.markCashFilters();
    }

    setCashPick(key, fromSelect = false, force = false) {
        if (!force && key === this.cashPick().key) return;
        Object.assign(this.cashState(), { pick: key, ...NO_CASH_FILTER, bigAll: false });
        try { localStorage.setItem('lv-cf-pick', key); } catch (e) { }
        this.activeFilters = {};
        this.renderCashflow();
        this.createTableHeaders(this.tables.income_sheet, 'income_sheet');
        this.applyAllFilters();
        document.querySelector('.main-content')?.scrollTo(0, 0);
        (fromSelect ? document.getElementById('cfAccount') : [...document.querySelectorAll('.cf-acc')].find(b => b.dataset.v === key))?.focus({ preventScroll: true });
    }

    setCashPeriod(v) {
        Object.assign(this.cashState(), { period: v, bucket: null, bigAll: false });
        this.renderCashflow();
        this.applyAllFilters();
        document.getElementById('cfPeriod')?.focus();
    }

    onCashflowClick(el) {
        const st = this.cashState(), what = el.dataset.cfDo, v = el.dataset.v;
        if (what === 'pick') { this.setCashPick(v); return; }
        if (what === 'who') { this.setCashWho(v, { push: true }); return; }
        if (what === 'people') {
            if (history.state?.cf === 'who') history.back();
            else { history.replaceState(null, '', '#/income_sheet'); this.setCashWho(null); }
            return;
        }
        if (what === 'moreacc') {
            st.more = { ...st.more, [v]: !st.more[v] };
            this.renderCashflow();
            document.querySelector(`.cf-more-acc[data-v="${v}"]`)?.focus({ preventScroll: true });
            return;
        }
        if (what === 'bigall') {
            st.bigAll = !st.bigAll;
            const box = document.getElementById('cfBig');
            if (box) { box.innerHTML = this.cashBigHtml(); box.querySelector('[data-cf-do="bigall"]')?.focus({ preventScroll: true }); }
            return;
        }
        if (what === 'more') {
            st.all = !st.all;
            const list = el.closest('.cf-bars');
            list.classList.toggle('is-short', !st.all);
            el.setAttribute('aria-expanded', String(st.all));
            el.textContent = st.all ? 'Show less' : `${list.querySelectorAll('.is-extra').length} more`;
            return;
        }
        const value = what === 'bucket' ? Number(v) : v;
        const on = what !== 'clear' && st[what] !== value;
        this.setCashFilter(what === 'clear' ? undefined : { [what]: on ? value : null });
        this.applyAllFilters();
        const head = document.getElementById('cfList'), view = document.querySelector('.main-content');
        if (on && head && view && head.getBoundingClientRect().top > view.getBoundingClientRect().bottom - 160) {
            head.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        }
    }

    // Today's biggest moves in the portfolio (needs live quotes; hidden otherwise).
    renderMovers(d) {
        const card = document.getElementById('moversCard');
        const box = document.getElementById('homeMovers');
        if (!card || !box) return;
        const rows = (d.stocks || []).filter(r => r.status !== 'Sold').map(r => ({ r, c: this._stockCalc(r) })).filter(x => x.c.changePct != null);
        card.hidden = rows.length === 0;
        if (!rows.length) return;
        rows.sort((a, b) => b.c.changePct - a.c.changePct);
        const up = rows.filter(x => x.c.changePct > 0).slice(0, 3);
        const down = rows.filter(x => x.c.changePct < 0).slice(-3).reverse();
        box.innerHTML = [...up, ...down].map(({ r, c }, idx) =>
            `<button type="button" class="list-row mover" style="--i:${idx}" data-peek="stocks:${esc(r.id)}">${chipText(c.symbol, 'blue')}<span class="list-title"><b>${esc(c.symbol)}</b> <span class="muted">${esc(this.stockDisplayName(r))}</span></span><span class="list-meta">${money(c.price, { dec: 2 })}</span><span class="delta-pill ${c.changePct >= 0 ? 'pos' : 'neg'}">${pct(c.changePct, { signed: true })}</span></button>`
        ).join('');
    }

    renderHomeFamily(d) {
        const card = document.getElementById('familyCard');
        const box = document.getElementById('homeFamily');
        if (!card || !box) return;
        const members = (d.family_members || []).filter(m => m.is_alive !== false && m.is_alive !== 'No');
        card.hidden = members.length === 0;
        box.innerHTML = members.slice(0, 10).map(m =>
            `<button type="button" class="fam-chip" data-member="${esc(m.id)}" title="${esc(m.name)}${m.relationship ? ` · ${esc(m.relationship)}` : ''}">${chip(esc(initials(m.name)), genHue(m.relationship), { round: true, text: true })}<span>${esc(String(m.name || '').split(/\s+/)[0])}</span></button>`
        ).join('');
    }


    // Counts a value up on first open (ease-out, ~1s); follows target() if it changes mid-flight.
    countUp(el, target, fmt, ms = 1100) {
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.innerHTML = fmt(target()); return; }
        this._counting = true;
        const t0 = performance.now();
        const step = (t) => {
            const p = Math.min(1, (t - t0) / ms);
            el.innerHTML = fmt(target() * (1 - Math.pow(1 - p, 3)));
            if (p < 1) requestAnimationFrame(step); else this._counting = false;
        };
        requestAnimationFrame(step);
    }


    // Everything due soon: your reminders plus dates already in the data. Overdue reminders always show;
    // derived items show from 7 days late to 30 days ahead. Returns items sorted by days from today (n).
    computeUpcoming(d) {
        const items = [];
        const pending = (d.reminders || []).filter(r => ['Pending', 'Active'].includes(r.status));
        pending.forEach(r => items.push({ date: r.reminder_date, title: r.title, table: 'reminders', id: r.id, reminder: true, icon: ['bell', 'amber'] }));
        const linked = new Set(pending.filter(r => r.related_table && r.related_record_id).map(r => `${r.related_table}:${r.related_record_id}`));
        const add = (table, r, date, title, amount = null, ico = ['calendar', 'slate'], meta = '') => {
            if (date && !linked.has(`${table}:${r.id}`)) items.push({ date, title, amount, table, id: r.id, icon: ico, meta });
        };

        // Loans: next EMI (stored, or the next monthly date from the start day) and the final EMI.
        (d.loans || []).filter(l => ['Active', 'Overdue'].includes(l.loan_status)).forEach(l => {
            let next = l.next_payment_date;
            const start = parseDate(l.loan_start_date);
            if ((!next || daysFromToday(next) < -7) && start) next = nextDayOfMonth(start.getDate());
            add('loans', l, next, `${l.name} EMI`, l.emi_amount, ['hand-coins', 'rose']);
            add('loans', l, l.loan_end_date, `${l.name} last EMI`, null, ['flag', 'rose']);
        });
        // Cards: credit bill day and expiry.
        (d.cards || []).filter(c => c.card_type === 'Credit' && !isBlank(c.payment_due_date) && (c.status || 'Active') === 'Active')
            .forEach(c => add('cards', c, nextDayOfMonth(c.payment_due_date), `${c.bank_name || 'Card'} bill due`, null, ['credit-card', 'violet']));
        (d.cards || []).forEach(c => add('cards', c, c.expiry_date, `${c.bank_name || 'Card'} card expires`, null, ['credit-card', 'violet']));
        // Insurance: next premium from the last payment + its cadence, and maturity.
        const cadence = { Monthly: 1, Quarterly: 3, 'Half-yearly': 6, Annual: 12 };
        (d.policies || []).filter(p => (p.policy_status || 'Active') === 'Active').forEach(p => {
            const last = parseDate(p.policy_last_payment_date), step = cadence[p.premium_mode];
            if (last && step) {
                const due = new Date(last);
                for (let i = 0; i < 600; i++) { due.setMonth(due.getMonth() + step); if (daysFromToday(due) >= -7) break; }
                add('policies', p, due, `${p.name} premium`, p.premium_amount, ['shield', 'violet']);
            }
            add('policies', p, p.date_of_maturity, `${p.name} matures`, null, ['shield-check', 'violet']);
        });
        // Assets and property dates.
        (d.assets || []).forEach(a => {
            add('assets', a, a.warranty_expiry_date, `${a.name} warranty ends`, null, ['package', 'amber']);
            add('assets', a, a.insurance_expiry_date, `${a.name} insurance ends`, null, ['package', 'amber']);
        });
        (d.properties || []).forEach(p => add('properties', p, p.rent_agreement_end_date, `${p.name} lease ends`, null, ['house', 'green']));
        // Family birthdays.
        const today = new Date(); today.setHours(0, 0, 0, 0);
        (d.family_members || []).filter(m => m.is_alive !== false && m.is_alive !== 'No').forEach(m => {
            const b = parseDate(m.date_of_birth);
            if (!b) return;
            const next = new Date(today.getFullYear(), b.getMonth(), b.getDate());
            if (next < today) next.setFullYear(today.getFullYear() + 1);
            const first = String(m.name || '').split(/\s+/)[0];
            const self = (m.relationship || '').toLowerCase() === 'self';
            add('family_members', m, next, self ? 'Your birthday' : `${first}'s birthday`, null, ['cake', 'rose'], `turns ${next.getFullYear() - b.getFullYear()}`);
        });

        return items
            .map(i => ({ ...i, n: daysFromToday(i.date) }))
            .filter(i => i.n !== null && i.n <= 30 && (i.reminder || i.n >= -7))
            .sort((a, b) => a.n - b.n);
    }

    // Home nav badge: things due within 7 days (red when anything is overdue).
    setDueBadge(items) {
        const badge = document.getElementById('dueBadge');
        if (!badge) return;
        const soon = items.filter(i => i.n <= 7).length;
        const late = items.filter(i => i.n < 0).length;
        badge.hidden = soon === 0;
        badge.textContent = soon;
        badge.classList.toggle('is-overdue', late > 0);
        badge.setAttribute('aria-label', `${soon} due this week${late ? `, ${late} overdue` : ''}`);
    }

    async refreshDueBadge() {
        if (!window.dashboardAuth?.token) return;
        const names = ['reminders', 'loans', 'cards', 'policies', 'assets', 'properties', 'family_members'];
        const rows = await Promise.all(names.map(n => this.getTableData(n)));
        this.setDueBadge(this.computeUpcoming(Object.fromEntries(names.map((n, i) => [n, rows[i] || []]))));
    }

    async completeReminder(id) {
        try {
            await this.apiRequest(`/api/reminders/${id}/complete`, 'POST', null, { showLoader: false });
            this.showToast('Done', 'success');
            this.refreshCurrent();
        } catch (e) { console.error('Complete reminder failed:', e); }
    }

    // Tomorrow 09:00 local. reminder_date is a naive timestamp, so send wall-clock time, not UTC.
    async snoozeReminder(id) {
        const t = new Date(); t.setDate(t.getDate() + 1);
        const pad = (n) => String(n).padStart(2, '0');
        const at = `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}T09:00:00`;
        try {
            await this.apiRequest(`/api/reminders/${id}/schedule`, 'POST', { reminder_date: at }, { showLoader: false });
            this.showToast('Moved to tomorrow, 9 am', 'success');
            this.refreshCurrent();
        } catch (e) { console.error('Snooze reminder failed:', e); }
    }


    // What each person holds: linked stocks (live or manual price), property, private shares and assets.
    familyWealth(d) {
        const w = new Map();
        const addTo = (id, v) => { if (isBlank(id) || !v) return; w.set(String(id), (w.get(String(id)) || 0) + v); };
        (d.stocks || []).filter(r => r.status !== 'Sold').forEach(r => addTo(r.family_member_id, this._stockCalc(r).currentValue || 0));
        (d.properties || []).forEach(r => addTo(r.family_member_id, toNum(r.property_value) || 0));
        (d.shareholdings || []).forEach(r => addTo(r.family_member_id, toNum(r.current_value) || 0));
        (d.assets || []).forEach(r => addTo(r.family_member_id, toNum(r.current_value) ?? toNum(r.purchase_price) ?? 0));
        return w;
    }

    daysToBirthday(dob) {
        const next = this.nextBirthday(dob);
        return next ? daysFromToday(next) : null;
    }

    nextBirthday(dob) {
        const b = parseDate(dob);
        if (!b) return null;
        const t = new Date(); t.setHours(0, 0, 0, 0);
        const next = new Date(t.getFullYear(), b.getMonth(), b.getDate());
        if (next < t) next.setFullYear(t.getFullYear() + 1);
        return next;
    }

    // Curved branches from each child's parents (father_id/mother_id, or inferred from relationships) to the child.
    // Positions use offsetLeft/Top, which ignore the entrance transforms, so lines land where cards settle.
    drawFamilyLinks() {
        const wrap = document.querySelector('#familyTreeSection .ftree');
        if (!wrap) return;
        wrap.querySelector('svg.ft-links')?.remove();
        const members = this._familyMembers || [];
        const ids = new Set(members.map(m => String(m.id)));
        const rel = (m) => String(m.relationship || '').toLowerCase();
        const having = (names) => members.filter(m => names.includes(rel(m))).map(m => String(m.id));
        const parentsOf = (m) => {
            const own = [m.father_id, m.mother_id].filter(v => !isBlank(v)).map(String).filter(id => ids.has(id));
            if (own.length) return own;
            const r = rel(m);
            if (['self', 'brother', 'sister'].includes(r)) return having(['father', 'mother']);
            if (['son', 'daughter'].includes(r)) return having(['self', 'spouse']);
            if (['father'].includes(r)) return having(['grandfather', 'grandmother']);
            return [];
        };
        const pos = (id) => {
            const el = wrap.querySelector(`[data-mid="${CSS.escape(id)}"]`);
            if (!el) return null;
            let x = 0, y = 0, n = el;
            while (n && n !== wrap) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
            return { x: x + el.offsetWidth / 2, top: y, bottom: y + el.offsetHeight };
        };
        const paths = [];
        members.forEach(m => {
            const child = pos(String(m.id));
            const parents = parentsOf(m).map(pos).filter(Boolean);
            if (!child || !parents.length) return;
            const px = parents.reduce((a, p) => a + p.x, 0) / parents.length;
            const py = Math.max(...parents.map(p => p.bottom));
            if (py >= child.top - 8) return;
            const mid = py + (child.top - py) / 2;
            paths.push(`M${px.toFixed(1)},${py} C${px.toFixed(1)},${mid} ${child.x.toFixed(1)},${mid} ${child.x.toFixed(1)},${child.top}`);
        });
        if (!paths.length) return;
        wrap.insertAdjacentHTML('afterbegin', `<svg class="ft-links" width="${wrap.scrollWidth}" height="${wrap.scrollHeight}" aria-hidden="true">`
            + `<defs><linearGradient id="ftLink" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#34D399"/><stop offset="1" stop-color="#22D3EE"/></linearGradient></defs>`
            + paths.map((d, i) => `<path d="${d}" pathLength="1" style="--i:${i}"/>`).join('') + `</svg>`);
    }


    // One entry per company (case-insensitive name): family stake split into you/rest of family, value, holders.
    groupCompanies(rows) {
        const members = this._familyMembers || [];
        const byId = new Map(members.map(m => [String(m.id), m]));
        const isSelf = (id) => (byId.get(String(id))?.relationship || '').toLowerCase() === 'self';
        const map = new Map();
        (rows || []).forEach(r => {
            const name = String(r.company_name || '—').trim();
            const key = name.toLowerCase();
            const c = map.get(key) || { name, types: {}, self: 0, family: 0, value: 0, shares: 0, loan: 0, certs: new Set(), holders: [] };
            const p = toNum(r.shareholding_percent) || 0;
            if (isSelf(r.family_member_id)) c.self += p; else c.family += p;
            c.value += toNum(r.current_value) || 0;
            c.shares += toNum(r.equity_shares) || 0;
            c.loan += toNum(r.loan_amount) || 0;
            if (r.entity_type) c.types[r.entity_type] = (c.types[r.entity_type] || 0) + 1;
            if (r.share_holding_certificate_status) c.certs.add(r.share_holding_certificate_status);
            const m = byId.get(String(r.family_member_id));
            c.holders.push({ id: r.id, name: r.holder_name || m?.name || '—', pct: p, shares: toNum(r.equity_shares) || 0, hue: m ? genHue(m.relationship) : 'slate', self: isSelf(r.family_member_id) });
            map.set(key, c);
        });
        return [...map.values()].map(c => ({
            ...c,
            type: Object.entries(c.types).sort((a, b) => b[1] - a[1])[0]?.[0] || '',
            stake: Math.min(100, c.self + c.family),
            holders: c.holders.sort((a, b) => b.pct - a.pct),
        })).sort((a, b) => b.value - a.value || b.stake - a.stake);
    }

    // Shareholdings as a portfolio of company cards (default) with a Companies | Table switch.
    renderCompanyCards(rows) {
        const host = document.getElementById('tableChart');
        const section = document.getElementById('tableSection');
        if (!host || !section || this.currentTable !== 'shareholdings') return;
        if (!this._shView) { try { this._shView = localStorage.getItem('lv-sh-view') || 'cards'; } catch (e) { this._shView = 'cards'; } }
        const view = this._shView;
        section.dataset.shView = view;
        const toggle = `<div class="sh-toolbar"><div class="segmented" role="group" aria-label="Shareholdings view">`
            + `<button type="button" data-sh-toggle="cards" aria-pressed="${view === 'cards'}">${icon('layout-grid')}Companies</button>`
            + `<button type="button" data-sh-toggle="table" aria-pressed="${view === 'table'}">${icon('table-2')}Table</button></div></div>`;
        const companies = view === 'cards' ? this.groupCompanies(rows) : [];
        host.innerHTML = toggle + (companies.length ? `<div class="co-grid">${companies.map((c, i) => this.companyCard(c, i)).join('')}</div>` : '');
        window.refreshIcons?.();
    }

    companyCard(c, i) {
        const hues = ['blue', 'violet', 'teal', 'amber', 'rose', 'green', 'orange'];
        let h = 0; for (const ch of c.name.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
        const hue = hues[h % hues.length];
        const words = c.name.replace(/\b(pvt|private|ltd|limited|llp|and|&|the|of)\b\.?/gi, ' ').trim().split(/\s+/).filter(w => /[a-z0-9]/i.test(w));
        const mono = (words.length > 1 ? words[0][0] + words[1][0] : (words[0] || c.name).slice(0, 2)).toUpperCase();
        const R = 30, C = 2 * Math.PI * R;
        const self = Math.min(100, c.self), fam = Math.min(100 - self, c.family);
        const arc = (p, off, cls) => p > 0 ? `<circle class="co-arc ${cls}" r="${R}" cx="36" cy="36" stroke-dasharray="${(p / 100 * C).toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-off / 100 * C).toFixed(2)}" pathLength="${C.toFixed(2)}"></circle>` : '';
        const ring = `<svg class="co-ring" viewBox="0 0 72 72" aria-hidden="true"><g transform="rotate(-90 36 36)"><circle class="co-track" r="${R}" cx="36" cy="36"></circle>${arc(self, 0, 'self')}${arc(fam, self, 'fam')}</g></svg>`;
        const first = (n) => String(n).split(/\s+/)[0];
        const known = c.holders.filter(hd => hd.shares > 0);
        const total = known.reduce((a, hd) => a + hd.shares, 0);
        const facts = known.length ? `${total.toLocaleString('en-IN')} shares${known.length < c.holders.length ? ` · ${known.map(hd => first(hd.name)).join(', ')}` : ''}` : '';
        const holders = c.holders.map(hd => `<button type="button" class="co-holder" data-peek="shareholdings:${esc(hd.id)}" title="${esc(hd.name)} · ${esc(String(+hd.pct.toFixed(2)))}%${hd.shares ? ` · ${hd.shares.toLocaleString('en-IN')} shares` : ''}">`
            + `<span class="co-holder-av c-${hd.hue}${hd.self ? ' is-self' : ''}" aria-hidden="true">${esc(initials(hd.name))}</span>`
            + `<span class="co-holder-name">${esc(first(hd.name))}</span><b>${pct(hd.pct)}</b></button>`).join('');
        const plain = (v) => pct(v, { dec: v % 1 ? 1 : 0 }).replace(/<[^>]+>/g, '');
        const split = [self ? `You ${plain(self)}` : '', fam ? `Family ${plain(fam)}` : ''].filter(Boolean).join(' · ');
        const label = `${c.name}: ${plain(c.stake)} owned${split ? ` (${split})` : ''}`;
        return `<article class="co-card c-${hue}" style="--i:${i}" aria-label="${esc(label)}">
            <header class="co-head">
                <span class="co-logo" aria-hidden="true">${esc(mono)}</span>
                <button type="button" class="co-name" data-co="${esc(c.name)}" title="Show ${esc(c.name)} in the table">${esc(c.name)}</button>
                <span class="co-tags">${c.type ? `<span class="tag c-${hue}">${esc(c.type)}</span>` : ''}<span class="tag c-slate">Unlisted</span></span>
            </header>
            <div class="co-body">
                <div class="co-ring-wrap" title="${esc(split)}">${ring}<span class="co-ring-label"><b>${pct(c.stake, { dec: c.stake % 1 ? 1 : 0 })}</b><span>owned</span></span></div>
                <div class="co-figs">
                    <div class="co-value">${money(c.value, { compact: true })}</div>
                    ${facts ? `<div class="co-facts">${esc(facts)}</div>` : ''}
                    ${c.loan ? `<div class="co-loan">${icon('hand-coins')}Loan ${money(c.loan, { compact: true })}</div>` : ''}
                    ${c.certs.size ? `<div class="co-cert">${icon('file-check')}${esc([...c.certs].join(', '))}</div>` : ''}
                </div>
            </div>
            <footer class="co-holders">${holders}</footer>
        </article>`;
    }


    // Profile as a personal page (hero, holdings, identity / family / addresses, documents) instead of a one-row table.
    async renderProfiles(rows) {
        const box = document.getElementById('tableChartContainer');
        const section = document.getElementById('tableSection');
        if (!box || !section || this.currentTable !== 'personal_info') return;
        const req = this._pfReq = (this._pfReq || 0) + 1;
        const live = () => req === this._pfReq && this.currentTable === 'personal_info';
        section.dataset.pfView = 'on';
        box.style.display = 'block';
        const members = (await this.getTableData('family_members')) || [];
        if (!live()) return;
        this._familyMembers = members;
        const list = [...(rows || [])].sort((a, b) => isYes(b.is_self) - isYes(a.is_self));
        if (!list.length) {
            box.innerHTML = this.searchTerm
                ? '<div class="list-empty pf-none">No matches</div>'
                : `<div class="pf-none"><span class="pf-avatar" aria-hidden="true">${icon('user-round')}</span><button type="button" class="btn btn-primary" data-pf-new>${icon('plus')}Add your profile</button></div>`;
            window.refreshIcons?.();
            return;
        }
        const people = list.map(r => ({ r, m: this.profileMember(r, members) }));
        box.innerHTML = people.map(({ r, m }, i) => this.profileHtml(r, m, members, i)).join('');
        window.refreshIcons?.();
        people.forEach(({ r, m }) => { this.fillProfileHoldings(r, m, live); this.fillProfileDocs(r, live); });
    }

    // The family member a profile is: "This is me" → Self; otherwise the same name (full, or a first name only one member has).
    profileMember(r, members) {
        const self = members.find(m => (m.relationship || '').toLowerCase() === 'self');
        if (isYes(r.is_self) && self) return self;
        const n = String(r.name || '').trim().toLowerCase();
        if (!n) return null;
        const full = members.filter(m => String(m.name || '').trim().toLowerCase() === n);
        if (full.length === 1) return full[0];
        const first = n.split(/\s+/)[0];
        const byFirst = members.filter(m => String(m.name || '').trim().toLowerCase().split(/\s+/)[0] === first);
        return byFirst.length === 1 ? byFirst[0] : null;
    }

    profileHtml(r, m, members, i) {
        const id = esc(r.id);
        const isSelf = (m?.relationship || '').toLowerCase() === 'self' || isYes(r.is_self);
        const dob = parseDate(r.date_of_birth);
        const age = dob ? this.calculateAge(dob) : null;
        const ageText = age != null && age >= 0 ? `${age} yrs` : '';
        const sub = [r.designation, ageText, r.gender].filter(Boolean).map(v => esc(v)).join(' · ');
        const bday = dob ? this.daysToBirthday(r.date_of_birth) : null;
        const bdayText = bday === 0 ? 'Birthday today 🎉' : bday === 1 ? 'Birthday tomorrow' : bday != null ? `Birthday in ${bday} days` : '';
        const copyBtn = (f, what) => `<button type="button" class="icon-btn pf-copy" data-pf-copy="${id}:${f}" aria-label="Copy ${what}">${icon('copy')}</button>`;
        const contacts = [
            r.phone ? `<span class="pf-contact"><a href="tel:${esc(String(r.phone).replace(/[^\d+]/g, ''))}">${icon('phone')}<span>${esc(r.phone)}</span></a>${copyBtn('phone', 'phone')}</span>` : '',
            r.email ? `<span class="pf-contact"><a href="mailto:${esc(r.email)}">${icon('mail')}<span>${esc(r.email)}</span></a>${copyBtn('email', 'email')}</span>` : '',
        ].join('');

        // How complete the profile is; the first few gaps are one click from the form.
        const FIELDS = ['name', 'date_of_birth', 'gender', 'blood_group', 'phone', 'email', 'aadhar', 'father_name', 'mother_name', 'current_address', 'permanent_address', 'designation'];
        const missing = FIELDS.filter(f => isBlank(r[f]));
        const done = Math.round((FIELDS.length - missing.length) / FIELDS.length * 100);
        const R = 26, C = 2 * Math.PI * R;
        const ring = `<svg class="pf-ring" viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(-90 32 32)"><circle class="pf-ring-track" r="${R}" cx="32" cy="32"></circle>${done ? `<circle class="pf-ring-arc" r="${R}" cx="32" cy="32" stroke-dasharray="${(done / 100 * C).toFixed(2)} ${C.toFixed(2)}"></circle>` : ''}</g></svg>`;
        const gaps = missing.length
            ? `<div class="pf-missing">${missing.slice(0, 3).map(f => `<button type="button" class="pf-add" data-pf-edit="${id}">${icon('plus')}${esc(this.label('personal_info', f))}</button>`).join('')}${missing.length > 3 ? `<span class="pf-more">+${missing.length - 3} more</span>` : ''}</div>`
            : `<span class="pf-done">${icon('badge-check')}Complete</span>`;
        const complete = `<div class="pf-complete"><div class="pf-ring-wrap" role="img" aria-label="Profile ${done}% complete">${ring}<span class="pf-ring-label">${done}%</span></div>${gaps}</div>`;

        const row = (k, v, extra = '') => v ? `<div class="pf-row"><dt>${k}</dt><dd><span>${v}</span>${extra}</dd></div>` : '';
        const identity = [
            row('Born', dob ? `${esc(fmtDate(r.date_of_birth, { year: 'always' }))}${ageText ? ` <span class="muted">· ${ageText}</span>` : ''}` : ''),
            row('Gender', esc(r.gender || '')),
            row('Blood group', r.blood_group ? `<span class="pf-blood-text">${esc(r.blood_group)}</span>` : ''),
            row('Aadhaar', r.aadhar ? `<span class="pf-mono">${masked(r.aadhar)}</span>` : '', r.aadhar ? copyBtn('aadhar', 'Aadhaar') : ''),
        ].join('');

        // Parents link to their family-tree card when we can tell who they are.
        const relOf = (x) => (x.relationship || '').toLowerCase();
        const parent = (name, rel) => {
            if (isBlank(name)) return '';
            const pm = (isSelf ? members.find(x => relOf(x) === rel) : null)
                || members.find(x => String(x.name || '').trim().toLowerCase() === String(name).trim().toLowerCase());
            return pm ? `<button type="button" class="link-btn" data-member="${esc(pm.id)}">${esc(name)}</button>` : esc(name);
        };
        const ORDER = ['spouse', 'father', 'mother', 'son', 'daughter', 'brother', 'sister', 'grandfather', 'grandmother'];
        const rank = (x) => { const k = ORDER.indexOf(relOf(x)); return k < 0 ? 99 : k; };
        const fam = isSelf ? members.filter(x => relOf(x) !== 'self').sort((a, b) => rank(a) - rank(b)) : [];
        const famStrip = fam.length
            ? `<div class="pf-fam">${fam.slice(0, 8).map(x => `<button type="button" class="pf-fam-one${x.is_alive === false || x.is_alive === 'No' ? ' is-gone' : ''}" data-member="${esc(x.id)}"><span class="pf-fam-av c-${genHue(x.relationship)}" aria-hidden="true">${esc(initials(x.name))}</span><span class="pf-fam-name">${esc(String(x.name || '').split(/\s+/)[0])}</span><span class="pf-fam-rel">${esc(x.relationship || '')}</span></button>`).join('')}${fam.length > 8 ? `<button type="button" class="pf-fam-one pf-fam-more" data-go="family-tree"><span class="pf-fam-av" aria-hidden="true">+${fam.length - 8}</span><span class="pf-fam-name">More</span></button>` : ''}</div>`
            : '';
        const family = row('Father', parent(r.father_name, 'father')) + row('Mother', parent(r.mother_name, 'mother'));

        const norm = (s) => String(s || '').toLowerCase().replace(/[\s,.]+/g, ' ').trim();
        const mapBtn = (a) => `<a class="icon-btn" href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(a)}" target="_blank" rel="noopener noreferrer" aria-label="Open in Maps">${icon('map')}</a>`;
        const addr = (label, a, f) => isBlank(a) ? '' : `<div class="pf-addr"><div class="pf-addr-head"><span class="pf-addr-label">${label}</span><span class="pf-addr-actions">${mapBtn(a)}${copyBtn(f, `${label.toLowerCase()} address`)}</span></div><p>${esc(a)}</p></div>`;
        const same = !isBlank(r.current_address) && norm(r.current_address) === norm(r.permanent_address);
        const addresses = addr('Current', r.current_address, 'current_address')
            + (same ? '<div class="pf-addr"><div class="pf-addr-head"><span class="pf-addr-label">Permanent</span></div><p class="muted">Same as current</p></div>' : addr('Permanent', r.permanent_address, 'permanent_address'));

        const card = (title, ico, body, extra = '') => body ? `<section class="pf-card"><header class="pf-card-head"><h3>${icon(ico)}${title}</h3>${extra}</header>${body}</section>` : '';
        const grid = [
            card('Identity', 'fingerprint', identity ? `<dl class="pf-rows">${identity}</dl>` : ''),
            card('Family', 'users-round', (family ? `<dl class="pf-rows">${family}</dl>` : '') + famStrip, `<button type="button" class="pf-card-link" data-go="family-tree">Tree${icon('arrow-right')}</button>`),
            card('Addresses', 'map-pin', addresses),
        ].join('');

        const who = isSelf ? `<span class="pf-badge is-you">${icon('sparkles')}You</span>` : m?.relationship ? `<span class="pf-badge">${esc(m.relationship)}</span>` : '';
        return `<article class="pf" style="--i:${i}" aria-label="${esc(r.name || 'Profile')}">
            <section class="pf-hero">
                <div class="pf-hero-main">
                    <span class="pf-avatar" aria-hidden="true">${esc(initials(r.name))}</span>
                    <div class="pf-id">
                        <h2 class="pf-name"><button type="button" data-peek="personal_info:${id}" title="Open details">${esc(r.name || '—')}</button></h2>
                        ${sub ? `<p class="pf-sub">${sub}</p>` : ''}
                        <div class="pf-badges">${who}${r.blood_group ? `<span class="pf-badge is-blood">${icon('droplet')}${esc(r.blood_group)}</span>` : ''}${bdayText ? `<span class="pf-badge is-bday${bday <= 30 ? ' is-soon' : ''}">${icon('cake')}${esc(bdayText)}</span>` : ''}</div>
                        ${contacts ? `<div class="pf-contacts">${contacts}</div>` : ''}
                    </div>
                    <div class="pf-side">
                        <button type="button" class="btn btn-ghost btn-sm" data-pf-edit="${id}">${icon('pencil')}Edit</button>
                        ${complete}
                    </div>
                </div>
            </section>
            <section class="pf-holdings" data-pf-holdings="${id}" aria-busy="true"><div class="pf-skel"></div></section>
            ${grid ? `<div class="pf-grid">${grid}</div>` : ''}
            <section class="pf-card pf-docs" data-pf-docs="${id}">
                <header class="pf-card-head"><h3>${icon('folder-lock')}Documents<span class="pf-count"></span></h3><button type="button" class="btn btn-ghost btn-sm" data-pf-upload="${id}">${icon('upload')}Upload</button></header>
                <div class="pf-docs-list"><div class="pf-skel is-short"></div></div>
            </section>
        </article>`;
    }

    // What this person holds (rows linked by member id, else by name), with live prices for their stocks (≤4s).
    async fillProfileHoldings(r, m, live) {
        const host = () => document.querySelector(`[data-pf-holdings="${CSS.escape(String(r.id))}"]`);
        if (!m) { host()?.remove(); return; }
        const linked = await this.fetchLinkedMemberData(m.id, m.name, { showLoader: false });
        if (!live()) return;
        const held = linked.stocks.filter(s => s.status !== 'Sold');
        const quotes = held.length ? await Promise.race([this.fetchStockQuotes(held), new Promise(res => setTimeout(() => res(this.stockQuotes || {}), 4000))]) : {};
        const el = host();
        if (!live() || !el) return;
        const parts = [
            ['Stocks', 'stocks', held, s => this._stockCalc(s, quotes).currentValue || 0, 's1', ['stock', 'stocks']],
            ['Unlisted', 'shareholdings', linked.shareholdings, s => toNum(s.current_value) || 0, 's2', ['company', 'companies']],
            ['Property', 'properties', linked.properties, p => toNum(p.property_value) || 0, 's3', ['property', 'properties']],
            ['Assets', 'assets', linked.assets, a => toNum(a.current_value) ?? toNum(a.purchase_price) ?? 0, 's4', ['asset', 'assets']],
        ].map(([label, t, rows, val, cls, noun]) => ({ label, t, cls, n: rows.length, v: rows.reduce((a, x) => a + val(x), 0), noun: noun[rows.length === 1 ? 0 : 1] }));
        const owed = linked.loans.filter(l => ['Active', 'Overdue'].includes(l.loan_status)).reduce((a, l) => a + this.loanOutstanding(l), 0);
        const other = [
            ['Insurance', 'policies', linked.policies.length, 'shield-check', ['policy', 'policies']],
            ['Banks', 'banking_details', linked.banking.length, 'landmark', ['account', 'accounts']],
            ['Cards', 'cards', linked.cards.length, 'credit-card', ['card', 'cards']],
            ['Loans', 'loans', linked.loans.length, 'hand-coins', ['loan', 'loans']],
        ].filter(o => o[2]);
        const total = parts.reduce((a, p) => a + p.v, 0);
        const shown = parts.filter(p => p.n);
        if (!shown.length && !other.length) { el.remove(); return; }
        const who = esc(m.name);
        const split = parts.filter(p => p.v > 0);
        const share = (v) => Math.round(v / total * 100);
        el.removeAttribute('aria-busy');
        el.innerHTML = `<div class="pf-hold-total">
                <span class="pf-label">Holdings</span>
                <span class="pf-big" data-pf-total>${money(0, { compact: true })}</span>
                ${split.length ? `<div class="pf-split" role="img" aria-label="${esc(split.map(p => `${p.label} ${share(p.v)}%`).join(', '))}">${split.map(p => `<span class="${p.cls}" style="flex-grow:${p.v}"></span>`).join('')}</div>` : ''}
            </div>
            <div class="pf-tiles">${shown.map((p, k) => `<button type="button" class="pf-tile" style="--k:${k}" data-pf-go="${p.t}" data-pf-who="${who}"><span class="pf-tile-top"><span class="pf-dot ${p.cls}" aria-hidden="true"></span>${p.label}</span><b>${money(p.v, { compact: true })}</b><small>${p.n} ${p.noun}</small></button>`).join('')}${other.map(([label, t, n, ico, noun], k) => `<button type="button" class="pf-tile" style="--k:${k + shown.length}" data-pf-go="${t}" data-pf-who="${who}"><span class="pf-tile-top">${icon(ico)}${label}</span><b>${n}</b><small>${n === 1 ? noun[0] : noun[1]}${t === 'loans' && owed ? ` · ${esc(moneyText(owed, { compact: true }))} left` : ''}</small></button>`).join('')}</div>`;
        const big = el.querySelector('[data-pf-total]');
        if (big) this.countUp(big, () => total, (v) => money(v, { compact: true }));
        window.refreshIcons?.();
    }

    async fillProfileDocs(r, live) {
        const el = document.querySelector(`[data-pf-docs="${CSS.escape(String(r.id))}"]`);
        if (!el) return;
        let files = null;
        try {
            const res = await this.apiRequest(`/files/record/personal_info/${encodeURIComponent(r.id)}`, 'GET', null, { showLoader: false });
            files = res.files || res.data || [];
        } catch (e) { files = null; }
        if (!live() || !el.isConnected) return;
        const list = el.querySelector('.pf-docs-list');
        const count = el.querySelector('.pf-count');
        if (count) count.textContent = files?.length ? String(files.length) : '';
        if (!files) { list.innerHTML = '<div class="list-empty">Couldn\'t load documents</div>'; return; }
        if (!files.length) {
            list.innerHTML = `<button type="button" class="pf-drop" data-pf-upload="${esc(r.id)}">${icon('upload')}Upload documents</button>`;
            window.refreshIcons?.();
            return;
        }
        const kind = (f, name) => {
            const t = String(f.mime_type || f.file_type || f.type || '').toLowerCase();
            const n = name.toLowerCase();
            if (t.startsWith('image/') || /\.(png|jpe?g|gif|webp|heic)$/.test(n)) return ['image', 'Image', 'k-img'];
            if (t.includes('pdf') || n.endsWith('.pdf')) return ['file-text', 'PDF', 'k-pdf'];
            if (/sheet|excel|csv/.test(t) || /\.(xlsx?|csv)$/.test(n)) return ['file-spreadsheet', 'Sheet', 'k-sheet'];
            if (/word|officedocument\.wordprocessing/.test(t) || /\.docx?$/.test(n)) return ['file-text', 'Doc', 'k-doc'];
            return ['file', (n.includes('.') ? n.split('.').pop() : 'file').toUpperCase().slice(0, 4), 'k-file'];
        };
        list.innerHTML = `<div class="pf-doc-grid">${files.map((f, k) => {
            const name = String(f.file_name || f.original_name || f.name || 'File');
            const [ico, type, cls] = kind(f, name);
            const size = f.file_size || f.size;
            return `<button type="button" class="pf-doc" style="--k:${k}" data-pf-file="${esc(r.id)}:${esc(f.id)}" title="Download ${esc(name)}"><span class="pf-doc-ico ${cls}" aria-hidden="true">${icon(ico)}</span><span class="pf-doc-name">${esc(name)}</span><span class="pf-doc-meta">${esc(type)}${size ? ` · ${esc(this.formatFileSize(size))}` : ''}</span></button>`;
        }).join('')}</div>`;
        window.refreshIcons?.();
    }

    onProfileClick(el) {
        const d = el.dataset;
        if (d.pfEdit) return this.showRecordForm(d.pfEdit);
        if ('pfNew' in d) return this.showRecordForm();
        if (d.pfUpload) return this.uploadFileToRecord('personal_info', d.pfUpload);
        if (d.pfGo) return this.showSectionWithMemberFilter(d.pfGo, d.pfWho);
        if (d.pfFile) { const [rid, fid] = d.pfFile.split(':'); return this.downloadFileFromTable('personal_info', rid, fid); }
        if (d.pfCopy) {
            const [rid, f] = d.pfCopy.split(':');
            const v = (this._originalTableData || []).find(x => String(x.id) === rid)?.[f];
            if (isBlank(v) || !navigator.clipboard) return;
            navigator.clipboard.writeText(String(v)).then(() => this.showToast('Copied', 'success'), () => this.showToast('Couldn\'t copy', 'error'));
        }
    }

    // Quotes for these rows' symbols. No shared state, so callers can't overwrite each other's quotes.
    async fetchStockQuotes(data) {
        const symbols = [...new Set((data || []).map(r => (r.stock_name || '').trim().toUpperCase()).filter(Boolean))];
        if (!symbols.length) return {};
        try {
            const res = await this.apiRequest(`/api/stock-quotes?symbols=${encodeURIComponent(symbols.join(','))}`, 'GET', null, { showLoader: false });
            return (res && res.quotes) || {};
        } catch (e) {
            console.warn('Stock quotes fetch failed:', e);
            return {};
        }
    }

}   // ✅ end of class DataManager

// Initialize the application
log('🚀 Starting Premium Personal Dashboard...');
const app = new DataManager();

// Make app globally available for onclick handlers
window.app = app;

// ==========================
// Connect Search + Render Activity on Load
// ==========================
document.getElementById('searchInput')?.addEventListener('input', e => {
    app.performGlobalSearch(e.target.value);
});

document.addEventListener('DOMContentLoaded', () => {
    app.renderRecentActivity();
});

// ================================================
// LOGIN CREDENTIALS SYSTEM - DATABASE AUTHENTICATION
// ================================================

let dashboardAuth = {
    isLoggedIn: false,
    currentUser: null,
    token: null
};

document.addEventListener('DOMContentLoaded', function () {
    initializeLogin();
    setup2FAControls();
});

function initializeLogin() {
    setupLoginHandlers();
    const savedAuth = localStorage.getItem('dashboardAuthState');

    if (savedAuth) {
        try {
            const authData = JSON.parse(savedAuth);
            if (authData.isLoggedIn && authData.currentUser && authData.token) {
                dashboardAuth = authData;
                window.dashboardAuth = dashboardAuth;
                verifyTokenAndShowDashboard();
                return;
            }
        } catch (e) {
            console.warn('Failed to parse saved auth state', e);
        }
    }

    showLoginScreen();
    setupLoginHandlers();
}

async function verifyTokenAndShowDashboard() {
    const apiBaseUrl = typeof window.API_BASE_URL !== 'undefined' ? window.API_BASE_URL : 'http://localhost:3000';

    try {
        const response = await fetch(`${apiBaseUrl}/auth/me`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                ...(dashboardAuth.token ? { 'Authorization': `Bearer ${dashboardAuth.token}` } : {})
            }
        });

        if (response.ok) {
            showDashboard();
        } else {
            dashboardAuth.isLoggedIn = false;
            dashboardAuth.currentUser = null;
            dashboardAuth.token = null;
            window.dashboardAuth = dashboardAuth;
            showLoginScreen();
            setupLoginHandlers();
        }
    } catch (error) {
        console.error('Error verifying auth token:', error);
        showLoginScreen();
        setupLoginHandlers();
    }
}

function setupLoginHandlers() {
    const loginForm = document.getElementById('loginForm');
    if (loginForm && !loginForm.dataset.bound) {
        loginForm.addEventListener('submit', function (e) {
            e.preventDefault();
            handleLogin(e);
        });
        loginForm.dataset.bound = 'true';
    }
    const totpForm = document.getElementById('totpForm');
    if (totpForm && !totpForm.dataset.bound) {
        totpForm.addEventListener('submit', function (e) { e.preventDefault(); handleTotpVerify(e); });
        totpForm.dataset.bound = 'true';
    }
    const totpBack = document.getElementById('totpBackBtn');
    if (totpBack && !totpBack.dataset.bound) {
        totpBack.addEventListener('click', totpBackToLogin);
        totpBack.dataset.bound = 'true';
    }
    // Submit as soon as the 6th digit lands (paste and autofill included).
    const totpInput = document.getElementById('totpCode');
    if (totpInput && !totpInput.dataset.bound) {
        totpInput.addEventListener('input', () => {
            totpInput.value = totpInput.value.replace(/\D/g, '').slice(0, 6);
            if (totpInput.value.length === 6) totpForm?.requestSubmit();
        });
        totpInput.dataset.bound = 'true';
    }
}

// ─── Authenticator (TOTP) second-factor at login ────────────────
function showTotpStep() {
    const loginForm = document.getElementById('loginForm');
    const totpForm = document.getElementById('totpForm');
    const totpInput = document.getElementById('totpCode');
    const totpMsg = document.getElementById('totpMessage');
    if (loginForm) loginForm.style.display = 'none';
    if (totpForm) totpForm.style.display = '';
    if (totpMsg) { totpMsg.className = 'login-message'; totpMsg.textContent = ''; }
    if (totpInput) { totpInput.value = ''; totpInput.focus(); }
}

async function handleTotpVerify(e) {
    e.preventDefault();
    const input = document.getElementById('totpCode');
    const msg = document.getElementById('totpMessage');
    const code = input ? input.value.trim() : '';
    msg.className = 'login-message';
    msg.textContent = '';
    if (!code) { if (input) input.focus(); return; }
    if (!window._twoFAToken) { totpBackToLogin(); return; }
    try {
        const apiBaseUrl = typeof window.API_BASE_URL !== 'undefined' ? window.API_BASE_URL : 'http://localhost:3000';
        const res = await fetch(`${apiBaseUrl}/auth/2fa/verify`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ twoFAToken: window._twoFAToken, code })
        });
        const data = await res.json();
        if (res.ok && data.success) {
            dashboardAuth.isLoggedIn = true;
            dashboardAuth.currentUser = data.user;
            dashboardAuth.token = data.token;
            window.dashboardAuth = dashboardAuth;
            localStorage.setItem('dashboardAuthState', JSON.stringify(dashboardAuth));
            window._twoFAToken = null;
            showDashboard();
        } else {
            msg.className = 'login-message error';
            msg.textContent = data.detail || data.error || 'Wrong code';
            if (input) input.setAttribute('aria-invalid', 'true');
            if (res.status === 401 && String(data.detail || '').toLowerCase().includes('session')) {
                setTimeout(totpBackToLogin, 1500);
            } else if (input) { input.value = ''; input.focus(); }
        }
    } catch (err) {
        console.error('2FA verify error:', err);
        msg.className = 'login-message error';
        msg.textContent = 'Server error. Please try again.';
    }
}

function totpBackToLogin() {
    window._twoFAToken = null;
    const loginForm = document.getElementById('loginForm');
    const totpForm = document.getElementById('totpForm');
    const totpInput = document.getElementById('totpCode');
    if (totpForm) totpForm.style.display = 'none';
    if (loginForm) loginForm.style.display = '';
    if (totpInput) totpInput.value = '';
}

// ─── 2FA setup / disable (in-app settings modal) ─────────────────
function _authHeaders() {
    const t = window.dashboardAuth && window.dashboardAuth.token ? window.dashboardAuth.token : '';
    return { 'Content-Type': 'application/json', ...(t ? { 'Authorization': `Bearer ${t}` } : {}) };
}

function setup2FAControls() {
    const btn = document.getElementById('twoFABtn');
    if (btn && !btn.dataset.bound) {
        btn.addEventListener('click', () => {
            const menu = document.getElementById('userMenu');
            if (menu) menu.classList.remove('active');
            open2FAModal();
        });
        btn.dataset.bound = 'true';
    }
    const close = document.getElementById('twoFAClose');
    if (close && !close.dataset.bound) { close.addEventListener('click', close2FAModal); close.dataset.bound = 'true'; }
    const overlay = document.getElementById('twoFAModalOverlay');
    if (overlay && !overlay.dataset.bound) {
        overlay.addEventListener('click', (e) => { if (e.target === overlay) close2FAModal(); });
        overlay.dataset.bound = 'true';
    }
}

function close2FAModal() {
    const overlay = document.getElementById('twoFAModalOverlay');
    if (!overlay) return;
    overlay.style.display = 'none';
    window.app?.popLayer(overlay);
}

async function open2FAModal() {
    const overlay = document.getElementById('twoFAModalOverlay');
    const body = document.getElementById('twoFABody');
    if (!overlay || !body) return;
    window.app?.pushLayer(overlay);
    overlay.style.display = 'flex';
    document.getElementById('twoFAClose')?.focus();
    body.innerHTML = '<p class="list-empty"><span class="skeleton-bar w-200"></span></p>';
    try {
        const api = window.API_BASE_URL || '';
        const res = await fetch(`${api}/auth/2fa/status`, { headers: _authHeaders() });
        const data = await res.json();
        if (data.enabled) render2FAEnabledView(body);
        else await render2FASetupView(body);
    } catch (e) {
        body.innerHTML = '<div class="login-message error">Could not load 2FA settings.</div>';
    }
}

async function render2FASetupView(body) {
    body.innerHTML = '<p class="list-empty"><span class="skeleton-bar w-200"></span></p>';
    const api = window.API_BASE_URL || '';
    try {
        const res = await fetch(`${api}/auth/2fa/setup`, { method: 'POST', headers: _authHeaders() });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Setup failed');
        body.innerHTML = `
            <div class="twofa-qr"><img src="${data.qrSvg}" alt="QR code for your authenticator app"></div>
            <div class="twofa-key"><code id="twoFAKey">${esc(data.secret)}</code>
                <button type="button" class="icon-btn icon-btn-sm" id="twoFACopy" aria-label="Copy key">${icon('copy')}</button></div>
            <div class="twofa-row">
                <label class="sr-only" for="twoFAEnableCode">Code</label>
                <input type="text" id="twoFAEnableCode" class="input" inputmode="numeric" maxlength="6" placeholder="6-digit code" autocomplete="one-time-code" aria-describedby="twoFAMsg">
                <button type="button" class="btn btn-primary" id="twoFAEnableBtn">Turn on</button>
            </div>
            <div id="twoFAMsg" class="login-message" role="alert"></div>
        `;
        window.refreshIcons?.();
        document.getElementById('twoFACopy').addEventListener('click', () => navigator.clipboard?.writeText(data.secret).then(() => window.app?.showToast('Copied', 'success')));
        document.getElementById('twoFAEnableBtn').addEventListener('click', confirm2FAEnable);
        const codeInput = document.getElementById('twoFAEnableCode');
        if (codeInput) codeInput.focus();
    } catch (e) {
        body.innerHTML = `<div class="login-message error">${e.message || 'Setup failed'}</div>`;
    }
}

async function confirm2FAEnable() {
    const input = document.getElementById('twoFAEnableCode');
    const msg = document.getElementById('twoFAMsg');
    const code = input ? input.value.trim() : '';
    if (!code) { input?.focus(); return; }
    const api = window.API_BASE_URL || '';
    try {
        const res = await fetch(`${api}/auth/2fa/enable`, { method: 'POST', headers: _authHeaders(), body: JSON.stringify({ code }) });
        const data = await res.json();
        if (res.ok && data.success) {
            window.app?.showToast('Two-factor is on', 'success');
            render2FAEnabledView(document.getElementById('twoFABody'));
        } else {
            msg.className = 'login-message error';
            msg.textContent = data.detail || 'Invalid code';
            if (input) { input.value = ''; input.focus(); }
        }
    } catch (e) {
        msg.className = 'login-message error'; msg.textContent = 'Server error. Try again.';
    }
}

function render2FAEnabledView(body) {
    body.innerHTML = `
        <div class="twofa-status"><span class="status-dot pos"></span>On</div>
        <div class="twofa-row">
            <label class="sr-only" for="twoFADisableCode">Code</label>
            <input type="text" id="twoFADisableCode" class="input" inputmode="numeric" maxlength="6" placeholder="Code to turn off" autocomplete="one-time-code" aria-describedby="twoFAMsg">
            <button type="button" class="btn btn-secondary" id="twoFADisableBtn">Turn off</button>
        </div>
        <div id="twoFAMsg" class="login-message" role="alert"></div>
    `;
    document.getElementById('twoFADisableBtn').addEventListener('click', confirm2FADisable);
}

async function confirm2FADisable() {
    const input = document.getElementById('twoFADisableCode');
    const msg = document.getElementById('twoFAMsg');
    const code = input ? input.value.trim() : '';
    if (!code) { input?.focus(); return; }
    const api = window.API_BASE_URL || '';
    try {
        const res = await fetch(`${api}/auth/2fa/disable`, { method: 'POST', headers: _authHeaders(), body: JSON.stringify({ code }) });
        const data = await res.json();
        if (res.ok && data.success) {
            window.app?.showToast('Two-factor is off', 'success');
            close2FAModal();
        } else {
            msg.className = 'login-message error'; msg.textContent = data.detail || 'Invalid code';
            if (input) { input.value = ''; input.focus(); }
        }
    } catch (e) {
        msg.className = 'login-message error'; msg.textContent = 'Server error. Try again.';
    }
}

async function handleLogin(e) {
    e.preventDefault();

    if (window.location.search) {
        const cleanUrl = window.location.href.split('?')[0];
        window.history.replaceState({}, document.title, cleanUrl);
    }

    const username = document.getElementById('loginUsername').value.trim();
    const password = document.getElementById('loginPassword').value.trim();
    const messageEl = document.getElementById('loginMessage');

    messageEl.className = 'login-message';
    messageEl.textContent = '';

    try {
        const apiBaseUrl = typeof window.API_BASE_URL !== 'undefined' ? window.API_BASE_URL : 'http://localhost:3000';
        const response = await fetch(`${apiBaseUrl}/auth/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ username, password })
        });

        const data = await response.json();

        if (response.ok && data.twoFARequired) {
            // Password OK — now ask for the authenticator code.
            window._twoFAToken = data.twoFAToken;
            document.getElementById('loginPassword').value = '';
            messageEl.className = 'login-message';
            messageEl.textContent = '';
            showTotpStep();
        } else if (response.ok && data.success) {
            dashboardAuth.isLoggedIn = true;
            dashboardAuth.currentUser = data.user;
            dashboardAuth.token = data.token;

            localStorage.setItem('dashboardAuthState', JSON.stringify(dashboardAuth));
            showDashboard();
        } else {
            messageEl.className = 'login-message error';
            messageEl.textContent = data.detail || data.error || 'Wrong username or password';
            document.getElementById('loginPassword').value = '';

            setTimeout(() => {
                messageEl.className = 'login-message';
                messageEl.textContent = '';
            }, 4000);
        }
    } catch (error) {
        console.error('Login error:', error);
        messageEl.className = 'login-message error';
        messageEl.textContent = 'Server error. Please try again.';
    }
}

function showLoginScreen() {
    const loginScreen = document.getElementById('loginScreen');
    const mainApp = document.getElementById('mainApp');
    const logoutContainer = document.getElementById('logoutContainer');

    if (loginScreen) loginScreen.style.display = 'flex';
    if (mainApp) mainApp.style.display = 'none';
    if (logoutContainer) logoutContainer.style.display = 'none';

    // Reset to the credentials step (in case we were mid-2FA).
    window._twoFAToken = null;
    const _lf = document.getElementById('loginForm');
    const _tf = document.getElementById('totpForm');
    if (_tf) _tf.style.display = 'none';
    if (_lf) _lf.style.display = '';
}

function showDashboard() {
    const loginScreen = document.getElementById('loginScreen');
    const mainApp = document.getElementById('mainApp');
    const logoutContainer = document.getElementById('logoutContainer');

    if (loginScreen) loginScreen.style.display = 'none';
    if (mainApp) mainApp.style.display = 'block';
    if (logoutContainer) logoutContainer.style.display = 'block';

    const user = dashboardAuth?.currentUser || {};
    const userNameEl = document.getElementById('userName');
    if (userNameEl && user.username) userNameEl.textContent = user.fullName || user.full_name || user.username;
    const initialEl = document.getElementById('userInitial');
    if (initialEl) initialEl.textContent = initials(user.fullName || user.full_name || user.username || '?');

    const shell = document.getElementById('appContainer');
    shell?.classList.add('is-entering');
    setTimeout(() => shell?.classList.remove('is-entering'), 1800);

    // Passwords only for allowed accounts. A login saved before this flag existed is re-checked with the server.
    window.app?.applyVaultAccess(!!user.canSeePasswords);
    window.app?.apiRequest('/auth/me', 'GET', null, { showLoader: false, quiet: true }).then(r => {
        if (!r?.user || !dashboardAuth.currentUser) return;
        const ok = !!r.user.canSeePasswords;
        if (ok !== !!dashboardAuth.currentUser.canSeePasswords) {
            dashboardAuth.currentUser.canSeePasswords = ok;
            try { localStorage.setItem('dashboardAuthState', JSON.stringify(dashboardAuth)); } catch (e) { }
            window.app.applyVaultAccess(ok);
        }
    }).catch(() => { });

    // Load the screen the URL points at (Home by default) and the reminders bell.
    window.app?.route();
    window.app?.refreshDueBadge();

    if (window.location.search) {
        const cleanUrl = window.location.href.split('?')[0];
        window.history.replaceState({}, document.title, cleanUrl);
    }

    setTimeout(() => {
        if (window.app && typeof window.app.logActivity === 'function' && dashboardAuth.currentUser) {
            window.app.logActivity(`User ${dashboardAuth.currentUser.username} logged in successfully`);
        }
    }, 1000);
}

function logout() {
    if (window.app) { window.app._revealed = null; window.app._secrets = null; window.app.closeModal?.(); window.app._tableCache?.clear(); window.app.applyVaultAccess?.(false); }
    if (window.app && typeof window.app.logActivity === 'function' && dashboardAuth.currentUser) {
        window.app.logActivity(`User ${dashboardAuth.currentUser.username} logged out`);
    }

    dashboardAuth.isLoggedIn = false;
    dashboardAuth.currentUser = null;
    dashboardAuth.token = null;
    if (window.dashboardAuth) {
        window.dashboardAuth.isLoggedIn = false;
        window.dashboardAuth.currentUser = null;
        window.dashboardAuth.token = null;
    }
    localStorage.removeItem('dashboardAuthState');

    const loginForm = document.getElementById('loginForm');
    if (loginForm) loginForm.reset();

    showLoginScreen();

    if (window.app && typeof window.app.showSection === 'function') {
        window.app.currentTable = null;
        window.app.showSection('dashboard');
    }
}

window.dashboardAuth = dashboardAuth;
window.logout = logout;

function getCurrentUser() {
    return dashboardAuth.currentUser;
}

function isUserLoggedIn() {
    return dashboardAuth.isLoggedIn;
}
