// Simple-interest loan calculator.
// Interest accrues daily on the OUTSTANDING PRINCIPAL only (never on unpaid interest):
//   daily interest = principal outstanding × annual rate ÷ 365   (actual/365)
// Repayments settle accrued unpaid interest first, then reduce principal.

export interface Loan {
  id: string;
  borrower_name: string;
  principal: number;
  annual_rate: number; // 0.07 = 7%
  start_date: string;  // YYYY-MM-DD, interest runs from this day
  notes: string | null;
}

export interface Repayment {
  id: string;
  payment_date: string;
  amount: number;
  notes: string | null;
}

export interface YearRow {
  taxYear: number;          // 2027 = 1 Mar 2026 – 28/29 Feb 2027
  from: string;
  to: string;
  days: number;
  interest: number;         // accrued in this tax year (Maria's interest income)
  repaid: number;
  principalEnd: number;
  unpaidInterestEnd: number;
  partial: boolean;         // year not complete yet (as-at date inside it)
}

export interface LoanPosition {
  asAt: string;
  principalOutstanding: number;
  unpaidInterest: number;
  totalOwed: number;
  totalInterest: number;
  totalRepaid: number;
  dailyInterest: number;
  years: YearRow[];
}

const DAY = 86_400_000;
const d = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const r2 = (n: number) => Math.round(n * 100) / 100;

/** SA tax year containing a date (Mar–Feb, named by the year it ends in). */
export const taxYearOf = (s: string) => (+s.slice(5, 7) >= 3 ? +s.slice(0, 4) + 1 : +s.slice(0, 4));

/**
 * Position of the loan at the END of `asAt` (interest for that day included).
 * Repayments dated on a day count at the end of that day.
 */
export function loanPosition(loan: Loan, repayments: Repayment[], asAt: string): LoanPosition {
  const rate = Number(loan.annual_rate);
  let principal = Number(loan.principal);
  let unpaid = 0;
  let totalInterest = 0;
  let totalRepaid = 0;

  const pays = [...repayments]
    .filter((p) => p.payment_date >= loan.start_date && p.payment_date <= asAt)
    .sort((a, b) => a.payment_date.localeCompare(b.payment_date));

  const years: YearRow[] = [];
  const endT = d(asAt);
  let t = d(loan.start_date);
  let pi = 0;

  while (t <= endT) {
    const ty = taxYearOf(iso(t));
    const tyEnd = Math.min(d(`${ty}-03-01`) - DAY, endT); // last day of Feb, or as-at
    const row: YearRow = {
      taxYear: ty, from: iso(t), to: iso(tyEnd), days: 0, interest: 0, repaid: 0,
      principalEnd: 0, unpaidInterestEnd: 0, partial: tyEnd === endT && iso(endT).slice(5) !== `02-${new Date(d(`${ty}-03-01`) - DAY).getUTCDate()}`,
    };

    // Walk day-blocks within this tax year, stopping at each repayment date
    while (t <= tyEnd) {
      const nextPay = pi < pays.length ? d(pays[pi].payment_date) : Infinity;
      const blockEnd = Math.min(tyEnd, nextPay);       // accrue up to and including this day
      const days = Math.round((blockEnd - t) / DAY) + 1;
      const interest = (principal * rate * days) / 365;
      row.days += days; row.interest += interest; unpaid += interest; totalInterest += interest;
      t = blockEnd + DAY;

      while (pi < pays.length && d(pays[pi].payment_date) === blockEnd) {
        let amt = Number(pays[pi].amount);
        row.repaid += amt; totalRepaid += amt;
        const toInterest = Math.min(amt, unpaid);
        unpaid -= toInterest; amt -= toInterest;
        principal = Math.max(0, principal - amt);
        pi++;
      }
    }

    row.interest = r2(row.interest);
    row.principalEnd = r2(principal);
    row.unpaidInterestEnd = r2(unpaid);
    years.push(row);
  }

  return {
    asAt,
    principalOutstanding: r2(principal),
    unpaidInterest: r2(unpaid),
    totalOwed: r2(principal + unpaid),
    totalInterest: r2(totalInterest),
    totalRepaid: r2(totalRepaid),
    dailyInterest: r2((principal * rate) / 365),
    years,
  };
}
