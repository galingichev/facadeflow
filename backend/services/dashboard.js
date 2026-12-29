// Sum only known amounts. Empty pipeline stages have no sales; missing prices are unknown.
function sum(rows, key) {
  const values = rows.map(row => row[key]).filter(Number.isFinite);
  return values.length ? values.reduce((n, v) => n + Math.round(v * 100), 0) / 100 : null;
}

function result(rows, costKey) {
  const paired = rows.filter(row => Number.isFinite(row.contract_value) && Number.isFinite(row[costKey]));
  const revenue = sum(paired, 'contract_value');
  const cost = sum(paired, costKey);
  const profit = paired.length ? Math.round((revenue - cost) * 100) / 100 : null;
  return { revenue, cost, profit, margin: revenue > 0 ? profit / revenue : null, paired };
}

module.exports = function summarize(projects) {
  const stage = (...statuses) => projects.filter(p => statuses.includes(p.status)).map(p => p.financials || {});
  const pipeline = rows => rows.length ? sum(rows, 'contract_value') : 0;
  const portfolio = projects.map(p => p.financials || {});
  const inquiries = stage('draft', 'inquired');
  const quotes = stage('quoted');
  const active = stage('approved', 'in_progress');
  const forecast = result(active, 'budgeted_cost');
  const actual = result(stage('completed').filter(row => row.expense_count > 0), 'actual_cost');
  return {
    inquiry_pipeline: pipeline(inquiries),
    quoted_pipeline: pipeline(quotes),
    revenue_pipeline: pipeline([...inquiries, ...quotes]),
    active_projects: active.length,
    // Portfolio totals are not the inputs to either margin.
    total_contract_value: sum(portfolio, 'contract_value'),
    total_budgeted_cost: sum(portfolio, 'budgeted_cost'),
    total_actual_cost: sum(portfolio.filter(row => row.expense_count > 0), 'actual_cost'),
    active_contract_value: sum(active, 'contract_value'),
    active_budgeted_cost: sum(active, 'budgeted_cost'),
    projected_profit: forecast.profit,
    projected_margin: forecast.margin,
    completed_contract_value: actual.revenue,
    completed_actual_cost: actual.cost,
    total_actual_profit: actual.profit,
    actual_margin: actual.margin,
    total_expenses: projects.reduce((n, p) => n + (p.financials?.expense_count || 0), 0),
    profitable_projects: actual.paired.filter(r => r.contract_value > r.actual_cost).length,
    loss_projects: actual.paired.filter(r => r.contract_value < r.actual_cost).length,
  };
};
