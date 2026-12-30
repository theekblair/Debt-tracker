export function accountSummary(account, transactions, today, soon) {
  let credit = 0, paid = 0;
  for (const t of transactions) {
    if (t.account !== account.id) continue;
    if (t.type === 'credit') credit += Number(t.amount);
    else if (t.type === 'payment') paid += Number(t.amount);
  }
  const balance = credit - paid;
  const status = balance <= 0 ? 'Cleared' : account.due && account.due < today ? 'Overdue' : account.due && account.due <= soon ? 'Due Soon' : 'Active';
  return { credit, paid, balance, status };
}
