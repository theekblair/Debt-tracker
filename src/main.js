import './style.css';

const root = document.querySelector('#app');
const supabaseUrl = 'https://xzxkxcwxynpftbovcvsf.supabase.co';
const supabaseKey = 'sb_publishable_HKyHVXEXJfdJ10OPUMN93w_k6CqjNRJ';

let db = { shop: 'Debt Tracker', customers: [], payments: [] };
let ready = false;
let busy = false;
let modal = '';
let selected = '';
let filter = 'All';
let q = '';
let notice = '';

const today = () => new Date().toISOString().slice(0, 10);
const days = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};
const uid = () => crypto.randomUUID();
const esc = (v = '') => String(v ?? '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[ch]));
const money = (v) => 'UGX ' + Math.round(Number(v || 0)).toLocaleString('en-UG');
const bal = (c) => Math.max(0, Number(c?.credit || 0) - Number(c?.paid || 0));
const current = () => db.customers.find(c => c.id === selected);
const debtBalance = (customer, debt) => Math.max(0, Number(debt.amount || 0) - customer.payments.filter(p => p.debt_id === debt.id).reduce((sum, p) => sum + Number(p.amount || 0), 0));
const dueItems = (customer) => customer.debts.filter(d => d.due_date && debtBalance(customer, d) > 0).map(d => ({ date: d.due_date, amount: debtBalance(customer, d), customer }));
const status = (c) => {
  const balance = bal(c);
  if (balance <= 0) return 'Cleared';
  if (c.due && c.due < today()) return 'Overdue';
  const daysLeft = Math.ceil((new Date(c.due + 'T00:00:00') - new Date(today() + 'T00:00:00')) / 86400000);
  if (c.due && daysLeft <= 7) return 'Due Soon';
  return 'Active';
};

async function request(path, method = 'GET', body) {
  const response = await fetch(supabaseUrl + path, {
    method,
    headers: {
      apikey: supabaseKey,
      Authorization: 'Bearer ' + supabaseKey,
      'Content-Type': 'application/json',
      Prefer: 'return=representation'
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });
  const raw = await response.text();
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = raw; }
  if (!response.ok) {
    const message = data?.message || data?.details || data?.hint || (typeof data === 'string' ? data : '');
    throw new Error(message || 'Cloud request failed (' + response.status + ')');
  }
  return data;
}

async function load() {
  const [customers, debts, repayments, settings] = await Promise.all([
    request('/rest/v1/customers?select=*&order=created_at.desc'),
    request('/rest/v1/debts?select=*&order=created_at.asc'),
    request('/rest/v1/repayments?select=*&order=created_at.asc'),
    request('/rest/v1/settings?select=*&id=eq.1')
  ]);
  db = {
    shop: settings?.[0]?.business_name || 'Debt Tracker',
    customers: [],
    payments: []
  };
  for (const customer of customers || []) {
    const customerDebts = (debts || []).filter(d => d.customer_id === customer.id);
    const debtIds = customerDebts.map(d => d.id);
    const payments = (repayments || []).filter(p => debtIds.includes(p.debt_id));
    const history = [
      ...customerDebts.map(d => ({
        date: (d.created_at || '').slice(0, 10), type: 'Credit',
        amount: Number(d.amount), note: d.description || ''
      })),
      ...payments.map(p => ({
        date: (p.created_at || '').slice(0, 10), type: 'Payment',
        amount: Number(p.amount), note: [p.method, p.note].filter(Boolean).join(' · ')
      }))
    ].sort((a, b) => a.date.localeCompare(b.date));
    db.customers.push({
      id: customer.id, name: customer.name, phone: customer.phone || '',
      credit: customerDebts.reduce((sum, d) => sum + Number(d.amount), 0),
      paid: payments.reduce((sum, p) => sum + Number(p.amount), 0),
      due: customerDebts.filter(d => Number(d.amount) > payments.filter(p => p.debt_id === d.id).reduce((sum, p) => sum + Number(p.amount), 0)).map(d => d.due_date).filter(Boolean).sort()[0] || '',
      history, debts: customerDebts, payments
    });
    db.payments.push(...payments.map(p => ({
      date: (p.created_at || '').slice(0, 10), amount: Number(p.amount), customer: customer.id
    })));
  }
}

async function persist(form) {
  const customer = current();
  const amount = Number(form.amount || 0);
  if (modal === 'new') {
    const id = uid();
    await request('/rest/v1/customers', 'POST', { id, name: form.name.trim(), phone: form.phone || null });
    try {
      await request('/rest/v1/debts', 'POST', {
        customer_id: id, amount, description: form.note || null, due_date: form.due || null
      });
    } catch (error) {
      throw new Error('Customer was created, but the credit entry failed: ' + error.message);
    }
  } else if (modal === 'edit' && customer) {
    await request('/rest/v1/customers?id=eq.' + encodeURIComponent(customer.id), 'PATCH', {
      name: form.name.trim(), phone: form.phone || null
    });
  } else if (modal === 'credit' && customer) {
    await request('/rest/v1/debts', 'POST', {
      customer_id: customer.id, amount, description: form.note || null,
      due_date: form.due || customer.due || null
    });
  } else if (modal === 'pay' && customer) {
    let remaining = amount;
    for (const debt of customer.debts) {
      const alreadyPaid = customer.payments
        .filter(p => p.debt_id === debt.id)
        .reduce((sum, p) => sum + Number(p.amount), 0);
      const part = Math.min(remaining, Math.max(0, Number(debt.amount) - alreadyPaid));
      if (part > 0) {
        await request('/rest/v1/repayments', 'POST', {
          debt_id: debt.id, amount: part, method: form.method || 'Cash', note: form.note || null
        });
        remaining -= part;
      }
      if (remaining <= 0) break;
    }
  } else if (modal === 'settings') {
    const updated = await request('/rest/v1/settings?id=eq.1', 'PATCH', { business_name: form.shop.trim() });
    if (!updated?.length) {
      await request('/rest/v1/settings', 'POST', { id: 1, business_name: form.shop.trim(), currency: 'UGX' });
    }
  }
  await load();
}

const button = (label, action, cls = '') =>
  '<button type="button" class="' + cls + '" data-a="' + action + '">' + label + '</button>';
const stat = (label, value, detail) =>
  '<article class="stat"><small>' + label + '</small><strong>' + value + '</strong><span>' + detail + '</span></article>';
const field = (label, name, type = 'text', value = '', required = true) =>
  '<label>' + label + '<input name="' + name + '" type="' + type + '" value="' + esc(value) + '" ' +
  (required ? 'required' : '') + (type === 'number' ? ' min="1" step="1"' : '') + '></label>';
const badge = (customer) =>
  '<span class="badge ' + status(customer).toLowerCase().replace(' ', '-') + '">' + status(customer) + '</span>';

function dialog() {
  if (!modal) return '';
  const customer = current();
  let title = '';
  let body = '';
  if (modal === 'new') {
    title = 'Add new debtor';
    body = field('Customer / business name', 'name') +
      field('Phone number', 'phone', 'tel', '', false) +
      field('Items taken / note', 'note', 'text', '', false) +
      field('Credit amount (UGX)', 'amount', 'number') +
      field('Due date', 'due', 'date', days(7)) +
      '<div class="actions">' + [3, 7, 14, 30].map(n => button('+' + n + ' days', 'due:' + n, 'subtle')).join('') + '</div>';
  } else if (modal === 'pay' && customer) {
    title = 'Record payment';
    body = '<p>' + esc(customer.name) + ' · Remaining ' + money(bal(customer)) + '</p>' +
      field('Amount received (UGX)', 'amount', 'number') +
      button('Pay full balance', 'full', 'subtle') +
      '<label>Payment method<select name="method"><option>Cash</option><option>MTN MoMo</option><option>Airtel Money</option><option>Bank transfer</option></select></label>' +
      field('Note / reference', 'note', 'text', '', false);
  } else if (modal === 'credit' && customer) {
    title = 'Add more credit';
    body = '<p>' + esc(customer.name) + '</p>' +
      field('Additional credit (UGX)', 'amount', 'number') +
      field('Items taken / note', 'note', 'text', '', false) +
      field('Update due date', 'due', 'date', customer.due || days(7), false);
  } else if (modal === 'settings') {
    title = 'Shop settings';
    body = field('Shop name', 'shop', 'text', db.shop);
  } else if (modal === 'edit' && customer) {
    title = 'Edit debtor details';
    body = field('Customer / business name', 'name', 'text', customer.name) +
      field('Phone number', 'phone', 'tel', customer.phone, false);
  } else if (modal === 'view' && customer) {
    title = 'Customer statement';
    body = '<h3>' + esc(customer.name) + '</h3><p>' + esc(customer.phone) + ' · Due ' + esc(customer.due || 'Not set') + '</p>' +
      '<p>Credit: ' + money(customer.credit) + '<br>Paid: ' + money(customer.paid) +
      '<br><strong>Balance: ' + money(bal(customer)) + '</strong></p><h3>History</h3>' +
      (customer.history.length ? customer.history.map(item =>
        '<p class="history-row">' + esc(item.date) + ' · ' + esc(item.type) + ' · ' +
        money(item.amount) + (item.note ? ' · ' + esc(item.note) : '') + '</p>'
      ).join('') : '<p>No activity recorded yet.</p>') +
      '<div class="actions">' +
      (customer.phone ? '<a href="tel:' + encodeURIComponent(customer.phone) + '">Call debtor</a>' : '') +
      button('Copy reminder', 'remind', 'subtle') + button('Payment', 'pay:' + customer.id, 'primary') +
      button('Add credit', 'credit:' + customer.id, 'subtle') + '</div>';
  } else {
    return '';
  }
  return '<div class="overlay"><section class="dialog"><div class="sectionhead"><h2>' + title +
    '</h2>' + button('×', 'close', 'subtle') + '</div>' +
    (modal === 'view' ? body : '<form id="editor">' + body +
      '<button class="primary" type="submit" ' + (busy ? 'disabled' : '') + '>' + (busy ? 'Saving…' : 'Save') + '</button></form>') +
    '</section></div>';
}

function render() {
  if (!ready) {
    root.innerHTML = '<main><p>Loading your debt records…</p></main>';
    return;
  }
  const active = db.customers.filter(c => bal(c) > 0);
  const overdue = active.filter(c => status(c) === 'Overdue');
  const weekStart = days(-7);
  const collected = db.payments.filter(p => p.date >= weekStart).reduce((sum, p) => sum + p.amount, 0);
  const dueReminders = db.customers.flatMap(dueItems).sort((a, b) => a.date.localeCompare(b.date));
  const overdueItems = dueReminders.filter(item => item.date < today());
  const todayItems = dueReminders.filter(item => item.date === today());
  const upcomingItems = dueReminders.filter(item => item.date > today() && item.date <= days(7));
  const reminderRows = (items) => items.length ? items.map(item =>
    '<article class="reminder-row"><div><strong>' + esc(item.customer.name) + '</strong><small>Due ' + esc(item.date) + '</small></div><b>' + money(item.amount) + '</b>' + button('View', 'view:' + item.customer.id, 'subtle') + '</article>'
  ).join('') : '<p class="reminder-empty">Nothing here.</p>';
  const visible = db.customers.filter(c =>
    (filter === 'All' || status(c) === filter) &&
    (c.name + ' ' + c.phone).toLowerCase().includes(q.toLowerCase())
  );
  root.innerHTML =
    '<header class="top"><div><small>DUKA CREDIT · OPEN ACCESS</small><h1>' + esc(db.shop) +
    '</h1></div>' + button('Settings', 'settings', 'subtle') + '</header><main>' +
    '<div class="stats">' +
    stat('Total owed', money(active.reduce((sum, c) => sum + bal(c), 0)), active.length + ' active accounts') +
    stat('Overdue balance', money(overdue.reduce((sum, c) => sum + bal(c), 0)), overdue.length + ' overdue customers') +
    stat('Collected this week', money(collected), 'Last 7 days') + '</div>' +
    '<section class="panel reminders"><div class="sectionhead"><h2>Owner reminders</h2><small>Based on unpaid credit due dates</small></div>' +
    '<div class="reminder-groups"><section><h3>Overdue (' + overdueItems.length + ')</h3>' + reminderRows(overdueItems) + '</section>' +
    '<section><h3>Due today (' + todayItems.length + ')</h3>' + reminderRows(todayItems) + '</section>' +
    '<section><h3>Due in the next 7 days (' + upcomingItems.length + ')</h3>' + reminderRows(upcomingItems) + '</section></div></section>' +
    '<section class="panel"><div class="sectionhead"><h2>Debtor accounts</h2>' +
    '<div class="actions">' + button('Export CSV', 'export', 'subtle') +
    button('Print report', 'print', 'subtle') + button('+ Add debtor', 'new', 'primary') + '</div></div>' +
    '<input id="search" placeholder="Search name or phone" value="' + esc(q) + '">' +
    '<div class="filters">' + ['All', 'Overdue', 'Due Soon', 'Cleared', 'Active'].map(f =>
      button(f, 'filter:' + f, filter === f ? 'primary' : 'subtle')).join('') + '</div>' +
    (visible.length ? visible.map(c =>
      '<article class="account"><div class="sectionhead"><strong>' + esc(c.name) + '</strong>' + badge(c) +
      '</div><small>' + esc(c.phone) + ' · Due ' + esc(c.due || 'Not set') + '</small><h2>' +
      money(bal(c)) + '</h2><div class="actions">' +
      button('View statement', 'view:' + c.id, 'subtle') +
      (bal(c) > 0 ? button('Payment', 'pay:' + c.id, 'primary') : '') +
      button('Add credit', 'credit:' + c.id, 'subtle') +
      button('Edit', 'edit:' + c.id, 'subtle') +
      button('Delete', 'delete:' + c.id, 'subtle') + '</div></article>'
    ).join('') : '<p class="empty">No debtor accounts found.</p>') +
    '</section></main>' + (notice ? '<div class="toast">' + esc(notice) + '</div>' : '') + dialog();
}

root.addEventListener('click', async (event) => {
  const target = event.target.closest('[data-a]');
  if (!target) return;
  const [action, id] = target.dataset.a.split(':');
  notice = '';
  if (action === 'filter') {
    filter = id;
  } else if (action === 'close') {
    modal = '';
  } else if (action === 'due') {
    const input = root.querySelector('[name="due"]');
    if (input) input.value = days(Number(id));
    return;
  } else if (action === 'full') {
    const input = root.querySelector('[name="amount"]');
    if (input) input.value = bal(current());
    return;
  } else if (action === 'export') {
    const rows = [['Customer','Phone','Credit','Paid','Balance','Due date','Status']];
    for (const customer of db.customers) rows.push([
      customer.name, customer.phone, customer.credit, customer.paid, bal(customer),
      customer.due, status(customer)
    ]);
    const csv = rows.map(row => row.map(value => '"' + String(value ?? '').replace(/"/g, '""') + '"').join(',')).join('\\r\\n');
    const url = URL.createObjectURL(new Blob([csv], {type:'text/csv;charset=utf-8'}));
    const link = document.createElement('a');
    link.href = url; link.download = 'debt-tracker-report.csv'; link.click();
    URL.revokeObjectURL(url);
    notice = 'CSV report exported';
  } else if (action === 'print') {
    window.print();
    return;
  } else if (action === 'delete') {
    const customer = db.customers.find(c => c.id === id);
    if (!customer || !confirm('Delete ' + customer.name + ' and all their credit and payment history? This cannot be undone.')) return;
    try {
      const debtIds = customer.debts.map(debt => debt.id);
      if (debtIds.length) {
        const inList = '(' + debtIds.join(',') + ')';
        await request('/rest/v1/repayments?debt_id=in.' + encodeURIComponent(inList), 'DELETE');
        await request('/rest/v1/debts?id=in.' + encodeURIComponent(inList), 'DELETE');
      }
      await request('/rest/v1/customers?id=eq.' + encodeURIComponent(customer.id), 'DELETE');
      await load();
      selected = '';
      notice = 'Debtor and history deleted';
    } catch (error) {
      notice = 'Delete failed: ' + error.message;
      alert(notice);
    }
  } else if (action === 'remind') {
    const customer = current();
    try {
      await navigator.clipboard.writeText('Hello ' + customer.name + ', your outstanding balance is ' +
        money(bal(customer)) + '. Thank you.');
      notice = 'Reminder copied';
    } catch {
      notice = 'Could not copy reminder';
    }
  } else {
    if (id) selected = id;
    modal = action;
  }
  render();
});

root.addEventListener('input', (event) => {
  if (event.target.id !== 'search') return;
  q = event.target.value;
  const position = event.target.selectionStart;
  render();
  const search = root.querySelector('#search');
  if (search) {
    search.focus();
    search.setSelectionRange(position, position);
  }
});

root.addEventListener('submit', async (event) => {
  if (event.target.id !== 'editor') return;
  event.preventDefault();
  if (busy) return;
  const form = Object.fromEntries(new FormData(event.target));
  const amount = Number(form.amount || 0);
  const customer = current();
  if ((modal === 'new' || modal === 'credit' || modal === 'pay') && (!Number.isFinite(amount) || amount <= 0)) {
    alert('Enter an amount greater than zero.');
    return;
  }
  if (modal === 'pay' && (!customer || amount > bal(customer))) {
    alert('Enter an amount within the outstanding balance.');
    return;
  }
  if ((modal === 'new' || modal === 'edit') && !form.name?.trim()) {
    alert('Enter the customer name.');
    return;
  }
  if (modal === 'settings' && !form.shop?.trim()) {
    alert('Enter the shop name.');
    return;
  }
  busy = true;
  render();
  try {
    const wasNew = modal === 'new';
    await persist(form);
    modal = '';
    notice = 'Saved to cloud';
    if (wasNew) {
      filter = 'All';
      q = '';
    }
  } catch (error) {
    notice = 'Save failed: ' + error.message;
    alert(notice);
  } finally {
    busy = false;
    render();
  }
});

async function init() {
  try {
    await load();
  } catch (error) {
    notice = 'Could not load cloud records: ' + error.message;
    db = { shop: 'Debt Tracker', customers: [], payments: [] };
  }
  ready = true;
  render();
}

init();
