-- ============================================================
-- 010 — Record IRP6 submissions separately from payments
-- Run in Supabase SQL Editor. Safe to re-run.
--
-- A nil IRP6 return is submitted but nothing is paid, so "amount paid = 0" can no
-- longer mean "not done". Adds the submission date and SARS reference.
-- Also removes the placeholder 2025/26 rows: tenbucks-mobile was incorporated on
-- 12 March 2026, so its first year of assessment is 2026/27 (tax year 2027).
-- ============================================================

ALTER TABLE provisional_tax ADD COLUMN IF NOT EXISTS submitted_date DATE;
ALTER TABLE provisional_tax ADD COLUMN IF NOT EXISTS submission_reference TEXT;

DELETE FROM provisional_tax pt
USING entities e
WHERE pt.entity_id = e.id
  AND e.name = 'tenbucks-mobile (Pty) Ltd'
  AND pt.tax_year < 2027
  AND COALESCE(pt.amount_paid, 0) = 0
  AND pt.submitted_date IS NULL;

SELECT tax_year, period, due_date, submitted_date, amount_paid FROM provisional_tax ORDER BY tax_year, period;
