-- ============================================================
-- 008 — Wealth Builder: loans receivable (simple interest)
-- Run in Supabase SQL Editor. Safe to re-run.
-- Loan terms are entered as data (app or SQL), never committed to this repo.
-- ============================================================

CREATE TABLE IF NOT EXISTS loans (
  id            UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  entity_id     UUID NOT NULL REFERENCES entities(id) ON DELETE CASCADE,  -- lender (Wealth Builder)
  borrower_name TEXT NOT NULL,
  principal     DECIMAL(15,2) NOT NULL CHECK (principal > 0),
  annual_rate   DECIMAL(7,5)  NOT NULL CHECK (annual_rate >= 0),          -- 0.07 = 7%
  interest_type TEXT NOT NULL DEFAULT 'simple' CHECK (interest_type IN ('simple')),
  start_date    DATE NOT NULL,
  notes         TEXT,
  is_active     BOOLEAN NOT NULL DEFAULT true,
  created_at    TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS loan_repayments (
  id            UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  loan_id       UUID NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  payment_date  DATE NOT NULL,
  amount        DECIMAL(15,2) NOT NULL CHECK (amount > 0),
  notes         TEXT,
  created_at    TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS loan_repayments_loan_idx ON loan_repayments(loan_id, payment_date);

ALTER TABLE loans           ENABLE ROW LEVEL SECURITY;
ALTER TABLE loan_repayments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "dev_all" ON loans;
DROP POLICY IF EXISTS "dev_all" ON loan_repayments;
CREATE POLICY "dev_all" ON loans           FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "dev_all" ON loan_repayments FOR ALL USING (true) WITH CHECK (true);
