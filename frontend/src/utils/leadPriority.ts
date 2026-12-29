import type { Lead, MasterData } from '../api';
import { isClosedBySystemLead } from './leadOutcome';

export type MyLeadsQuickFilter = 'all' | 'follow-up' | 'overdue' | 'priority';

const PRIORITY_KEYWORD_REGEX = /(prioritas|priority)/i;

/**
 * Extracts dynamic priority tokens from PostgreSQL master data (m_products, m_segments)
 * so detection stays database-centric while also matching customerCategory / leadsType.
 */
export function getMasterPriorityTokens(master?: MasterData | null): string[] {
  if (!master) return [];
  const tokens: string[] = [];
  for (const p of master.products || []) {
    if (PRIORITY_KEYWORD_REGEX.test(p)) tokens.push(p.trim().toLowerCase());
  }
  for (const s of master.segments || []) {
    if (PRIORITY_KEYWORD_REGEX.test(s)) tokens.push(s.trim().toLowerCase());
  }
  return tokens;
}

/**
 * Detects whether a lead belongs to a Muamalat Prioritas / Priority customer
 * based on customerCategory, product, segment, leadsType, and dynamic master tokens.
 */
export function isPriorityCustomer(lead: Lead, masterTokens?: string[]): boolean {
  const fields = [lead.customerCategory, lead.product, lead.segment, lead.leadsType]
    .filter((v): v is string => Boolean(v && v.trim()))
    .map((v) => v.trim().toLowerCase());

  for (const f of fields) {
    if (PRIORITY_KEYWORD_REGEX.test(f)) return true;
    if (masterTokens && masterTokens.some((tok) => f === tok || f.includes(tok))) {
      return true;
    }
  }
  return false;
}

export function isLeadOverdue(lead: Lead, todayKey: string): boolean {
  if ((lead.status || '').trim().toLowerCase() === 'closed') return false;
  if (isClosedBySystemLead(lead)) return false;
  return lead.isOverdue ?? (!!lead.dueDate && lead.dueDate.slice(0, 10) < todayKey);
}

/**
 * Computes composite priority tier (lower number = higher priority):
 * 0 = Muamalat Prioritas + Overdue
 * 1 = Overdue (regular)
 * 2 = Muamalat Prioritas + Belum Action (Pending Today)
 * 3 = Belum Action (regular)
 * 4 = Muamalat Prioritas + Actioned
 * 5 = Actioned (regular)
 */
export function getLeadPriorityScore(lead: Lead, todayKey: string, masterTokens?: string[]): number {
  const isPriority = isPriorityCustomer(lead, masterTokens);
  const overdue = isLeadOverdue(lead, todayKey);
  if (overdue) return isPriority ? 0 : 1;
  if (!lead.actionedToday) return isPriority ? 2 : 3;
  return isPriority ? 4 : 5;
}
