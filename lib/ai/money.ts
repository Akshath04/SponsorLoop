// Two guards against the model mangling rupee units (seen in testing: ₹22.4L written as ₹2.24Cr).
import { inr } from '../format.ts';

const MONEY_KEY = /value|cash|received|receipt|projection|signed|gap|amount|outstanding|unpaid|paid|overdue|proposed|stake|budget|spend|invoiced|in_?kind|change|effect|planned|upgrade|estimated|contract|before|after|scheduled|flagged|^sum_|target/i;

/** Before a result reaches the model, rupee numbers get a ready-made label to copy. Counts stay below 1,000. */
export function labelMoney(x: unknown, key = ''): unknown {
  if (typeof x === 'number') return Math.abs(x) >= 1000 && MONEY_KEY.test(key) ? `${inr(x)} (${x} rupees)` : x;
  if (Array.isArray(x)) return x.map(v => labelMoney(v, key));
  if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, labelMoney(v, /effect|totals|before|after/i.test(key) ? key : k)]));
  return x;
}

const UNIT: Record<string, number> = { cr: 1e7, crore: 1e7, l: 1e5, lakh: 1e5, lakhs: 1e5, k: 1e3 };
const AMOUNT = /₹\s?(\d[\d,]*(?:\.\d+)?)\s?(crores?|cr|lakhs?|l|k)?(?![a-z])/gi;
const parse = (m: RegExpMatchArray) => {
  const unit = (m[2] ?? '').toLowerCase().replace('crores', 'crore');
  return { value: Number(m[1].replaceAll(',', '')) * (UNIT[unit] ?? 1), decimals: m[1].split('.')[1]?.length ?? 0, scale: UNIT[unit] ?? 1 };
};

/** Rupee figures in the answer that match nothing in the looked-up data (within display rounding). */
export function unverifiedAmounts(answer: string, sources: unknown): string[] {
  const known = new Set<number>();
  const text = JSON.stringify(sources) ?? '';
  for (const m of text.matchAll(/-?\d+(?:\.\d+)?/g)) known.add(Math.abs(Number(m[0])));
  for (const m of text.matchAll(AMOUNT)) known.add(parse(m).value);
  const values = [...known];
  return [...new Set([...answer.matchAll(AMOUNT)].filter(m => {
    const a = parse(m);
    const tolerance = a.scale === 1 ? 0.5 : (a.scale * 10 ** -a.decimals) / 2;
    return a.value !== 0 && !values.some(v => Math.abs(v - a.value) <= tolerance + 1e-6);
  }).map(m => m[0].trim()))];
}
