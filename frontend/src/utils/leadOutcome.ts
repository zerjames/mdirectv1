import type { Lead, LeadActivity } from '../api';

export type ClosedOutcomeType = 'won' | 'lost' | 'system' | 'neutral';

export interface ClosedOutcomeInfo {
  type: ClosedOutcomeType;
  isWon: boolean;
  label: string;
  resultDetail: string;
}

const SYSTEM_REGEX = /(closed\s*by\s*system|auto\s*close|system\s*close|expired)/i;
const TIDAK_TERTARIK_REGEX = /(tidak\s*tertarik|not\s*interested)/i;
const TIDAK_ELIGIBLE_REGEX = /(tidak\s*eligible|out\s*of\s*coverage)/i;
const BATAL_REGEX = /(batal|cancel|tolak|reject|gagal)/i;
const LOST_OTHER_REGEX =
  /(tidak\s*bisa\s*dihubungi|nomor\s*invalid|tulalit|salah\s*sambung|sudah\s*punya\s*produk|tidak\s*lanjut|closed\s*lost|\blost\b)/i;
const WON_REGEX =
  /(closing|booking\s*pembiayaan|akad\s*pks|akad\s*pembiayaan|pendaftaran\s*pks\s*berhasil|submit\s*form\s*keikutsertaan|pencairan|disburse|berhasil\s*closing|produk\s*terjual|\bsold\b|\bwon\b)/i;

export function extractLeadActivityResult(lead: Lead, explicitResult?: string | null): string {
  if (explicitResult && explicitResult.trim()) {
    return explicitResult.trim();
  }
  if (lead.closedResult && lead.closedResult.trim()) {
    return lead.closedResult.trim();
  }
  if (lead.statusName && lead.statusName.trim() && (lead.status || '').toLowerCase() === 'closed') {
    return lead.statusName.trim();
  }
  const summary = (lead.lastActivitySummary || '').trim();
  if (!summary) return '';
  if (summary.includes(' — ')) {
    const parts = summary.split(' — ');
    return parts.slice(1).join(' — ').trim() || summary;
  }
  if (summary.includes(' - ')) {
    const parts = summary.split(' - ');
    return parts.slice(1).join(' - ').trim() || summary;
  }
  return summary;
}

export function classifyClosedOutcome(lead: Lead, explicitResult?: string | null): ClosedOutcomeInfo {
  const resultDetail = extractLeadActivityResult(lead, explicitResult);
  const text = `${resultDetail} ${lead.statusCode || ''} ${lead.lastActivitySummary || ''}`.trim();

  if (SYSTEM_REGEX.test(text)) {
    return {
      type: 'system',
      isWon: false,
      label: 'Closed By System',
      resultDetail: resultDetail || 'Closed By System',
    };
  }

  if (TIDAK_TERTARIK_REGEX.test(text)) {
    return {
      type: 'lost',
      isWon: false,
      label: 'Tidak Tertarik',
      resultDetail: resultDetail || 'Tidak Tertarik',
    };
  }

  if (TIDAK_ELIGIBLE_REGEX.test(text)) {
    return {
      type: 'lost',
      isWon: false,
      label: 'Tidak Eligible',
      resultDetail: resultDetail || 'Tidak Eligible',
    };
  }

  if (BATAL_REGEX.test(text)) {
    return {
      type: 'lost',
      isWon: false,
      label: 'Batal',
      resultDetail: resultDetail || 'Batal',
    };
  }

  if (LOST_OTHER_REGEX.test(text)) {
    return {
      type: 'lost',
      isWon: false,
      label: 'Tidak Lanjut',
      resultDetail: resultDetail || 'Tidak Lanjut',
    };
  }

  if (WON_REGEX.test(text)) {
    return {
      type: 'won',
      isWon: true,
      label: 'Berhasil Closing',
      resultDetail: resultDetail || 'Berhasil Closing',
    };
  }

  return {
    type: 'neutral',
    isWon: false,
    label: 'Tidak Lanjut',
    resultDetail: resultDetail || 'Selesai Aktivitas',
  };
}

export function isClosedBySystemLead(lead: Lead, explicitResult?: string | null): boolean {
  if (lead.isClosedBySystem) return true;
  if ((lead.status || '').trim().toLowerCase() !== 'closed') return false;
  return classifyClosedOutcome(lead, explicitResult).type === 'system';
}

export function isClosedWonLead(lead: Lead, explicitResult?: string | null): boolean {
  if (lead.isClosedBySystem) return false;
  if ((lead.status || '').trim().toLowerCase() !== 'closed') return false;
  return classifyClosedOutcome(lead, explicitResult).isWon;
}

export function buildClosingResultMap(activities: LeadActivity[]): Map<string, string> {
  const map = new Map<string, string>();
  const sorted = [...activities].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  for (const act of sorted) {
    if ((act.statusAfter || '').trim().toLowerCase() === 'closed' && !map.has(act.leadId)) {
      if (act.activityResult && act.activityResult.trim()) {
        map.set(act.leadId, act.activityResult.trim());
      }
    }
  }
  return map;
}
