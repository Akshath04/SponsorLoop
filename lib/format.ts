/** Indian notation for display. Exact rupees stay in records; show them with exact(). */
export function inr(n: number): string {
  const sign = n < 0 ? '−' : '';
  const a = Math.abs(n);
  const trim = (x: number) => x.toFixed(2).replace(/\.?0+$/, '');
  if (a >= 1e7) return `${sign}₹${(a / 1e7).toFixed(2)}Cr`;
  if (a >= 1e5) return `${sign}₹${trim(a / 1e5)}L`;
  if (a >= 1e3) return `${sign}₹${trim(a / 1e3)}k`;
  return `${sign}₹${a}`;
}
export const exact = (n: number) => `₹${n.toLocaleString('en-IN')}`;
export const pct = (num: number, den: number) => (den ? `${Math.round((num / den) * 1000) / 10}%` : '—');

export const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 864e5);
/** Calendar date in India for a timestamp. */
export const istDate = (ts: string) => new Date(Date.parse(ts) + 19800e3).toISOString().slice(0, 10);
export const niceDate = (d: string | null) =>
  d ? new Date((d.length === 10 ? d : istDate(d)) + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit', timeZone: 'UTC' }) : '—';

export const STAGE_LABEL: Record<string, string> = {
  prospect: 'Prospect', contacted: 'Contacted', conversation: 'Conversation', proposal_sent: 'Proposal sent',
  verbal_agreement: 'Verbal / email agreement', mou_in_progress: 'MoU in progress', signed: 'Signed MoU',
  paused: 'Paused', lost: 'Lost', cancelled: 'Cancelled',
};
export const PARTY_LABEL: Record<string, string> = {
  sponsor_legal: 'Sponsor legal review', sponsor_signatory: 'Sponsor signatory', dean_students: 'IITM Dean of Students',
  cocurricular_advisor: 'IITM Co-curricular Advisor', cocurricular_secretary: 'IITM Co-curricular Secretary',
};
export const PARTIES = Object.keys(PARTY_LABEL);
export const MOTIVATIONS = ['Hiring', 'Brand visibility', 'Event ownership', 'Student engagement', 'Product launch', 'Account openings or loans', 'Institutional association', 'Relevant research topic'];
