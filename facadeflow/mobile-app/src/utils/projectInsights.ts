import type { Project, ProjectExpense } from '../types';

export type InsightTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'purple';

export type JobHealth = {
  label: string;
  tone: InsightTone;
  reason: string;
};

export type StageAwareFinancialDisplay = {
  label: string;
  profit: number | null;
  margin: number | null;
  isActual: boolean;
};

export const getIndustryStageLabel = (status: string): string => {
  const labels: Record<string, string> = {
    draft: 'Lead / Inquiry',
    inquired: 'Survey / Measurement',
    quoted: 'Quote Sent',
    approved: 'Approved / Ordered',
    in_progress: 'Fabrication / Installation',
    on_hold: 'Waiting / On Hold',
    completed: 'Handover Complete',
    cancelled: 'Cancelled',
  };
  return labels[status] || status;
};

export function getWarnings(project: Project): JobHealth[] {
  const f = project.financials;
  const budget = f?.budgeted_cost ?? project.budget;
  const contract = f?.contract_value ?? project.contract_value;
  const cost = f?.actual_cost;
  const recorded = cost != null && (cost > 0 || (f?.expense_count ?? 0) > 0);
  const display = getStageAwareFinancialDisplay(project);
  const warnings: JobHealth[] = [];
  if (recorded && contract != null && cost > contract) {
    warnings.push(project.status === 'completed'
      ? { label: 'Completed but unprofitable', tone: 'danger', reason: 'Finished job closed below zero profit.' }
      : { label: 'Loss', tone: 'danger', reason: 'This project is currently losing money.' });
  } else if (display.profit != null && display.profit < 0) {
    warnings.push({ label: 'Projected loss', tone: 'danger', reason: 'Budget exceeds contract value.' });
  }
  if (getBudgetProgress(project).overrun) {
    warnings.push({ label: 'Over budget', tone: 'danger', reason: 'Actual cost is above budget.' });
  }
  const currentMargin = recorded && contract != null && contract > 0 ? (contract - cost) / contract : null;
  if ([display.margin, currentMargin].some(value => value != null && value >= 0 && value < 0.18)) {
    warnings.push({ label: 'Low margin', tone: 'warning', reason: 'Margin is below the demo target.' });
  }
  if (budget == null) warnings.push({ label: 'Missing budget', tone: 'warning', reason: 'Add budget to see margin risk.' });
  if (contract == null) warnings.push({ label: 'Missing contract', tone: 'warning', reason: 'Add the contract value.' });
  if (project.status === 'on_hold' || project.status === 'cancelled') {
    warnings.push({ label: 'Watch', tone: 'warning', reason: 'Status needs owner follow-up.' });
  }
  if (!recorded && ['approved', 'in_progress', 'completed'].includes(project.status)) {
    warnings.push({ label: 'No expenses yet', tone: project.status === 'completed' ? 'warning' : 'info', reason: 'No expenses recorded yet.' });
  }
  return warnings;
}

export function getJobHealth(project: Project): JobHealth {
  return getWarnings(project)[0] ?? { label: 'Healthy', tone: 'success', reason: 'Budget, costs and margin are under control.' };
}

export function warningText(project: Project, t: (key: string) => string) {
  return getWarnings(project).map(w => t(w.label) + ': ' + t(w.reason)).join(' • ');
}

export const getStageAwareFinancialDisplay = (project: Project): StageAwareFinancialDisplay => {
  const financials = project.financials;
  const contract = financials?.contract_value ?? project.contract_value ?? null;
  const budget = financials?.budgeted_cost ?? project.budget ?? null;
  const actualCost = financials?.actual_cost ?? 0;
  const expenseCount = financials?.expense_count ?? project.expenses?.length ?? 0;
  const hasActualExpenses = expenseCount > 0 || actualCost > 0;

  if (project.status === 'completed' && (!hasActualExpenses || financials?.actual_cost == null)) {
    return { label: 'Actual profit unavailable', profit: null, margin: null, isActual: false };
  }
  if (project.status === 'completed') {
    const profit = financials?.actual_profit ?? (contract == null ? null : contract - actualCost);
    const margin = financials?.actual_margin ?? (profit == null || contract == null || contract <= 0 ? null : profit / contract);
    return { label: 'Actual profit / margin', profit, margin, isActual: true };
  }

  const projectedProfit = contract == null || budget == null ? null : contract - budget;
  const projectedMargin = projectedProfit == null || contract == null || contract <= 0 ? null : projectedProfit / contract;
  const label = projectedProfit == null ? 'Actual profit unavailable' : 'Projected profit / margin';

  return { label, profit: projectedProfit, margin: projectedMargin, isActual: false };
};

export const getPaymentReadiness = (project: Project): { label: string; tone: InsightTone } => {
  const health = getJobHealth(project);
  if (health.label === 'Missing budget') return { label: 'Missing budget', tone: 'warning' };
  if (health.tone === 'danger' || health.tone === 'warning') return { label: 'Check costs before invoicing', tone: 'warning' };
  if (project.status === 'completed') return { label: 'Ready for final invoice', tone: 'success' };
  if (project.status === 'in_progress' || project.status === 'approved') return { label: 'Ready for progress claim', tone: 'success' };
  return { label: 'Review after quote approval', tone: 'info' };
};

export function getBudgetProgress(project: Project) {
  const budget = project.financials?.budgeted_cost ?? project.budget;
  const cost = project.financials?.actual_cost;
  const percent = budget != null && budget > 0 && cost != null
    ? Math.round(cost / budget * 1000) / 10 : null;
  const overrun = budget != null && cost != null
    ? Math.max(0, Math.round((cost - budget) * 100) / 100) : null;
  return { percent, overrun, width: Math.min(100, percent ?? 0) };
}

export const getLastExpense = (project: Project): ProjectExpense | null => {
  const expenses = project.expenses || [];
  if (expenses.length === 0) return null;
  return [...expenses].sort((a, b) => new Date(b.expense_date).getTime() - new Date(a.expense_date).getTime())[0];
};

export const formatMarginPercent = (value: number | null | undefined): string => {
  if (value == null) return '—';
  return `${Math.round(value * 1000) / 10}%`;
};
