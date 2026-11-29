-- ============================================================
-- 007 — Remove the trust and Bonthuys Developments; rename Maria's entity to "Wealth Builder"
-- Run in Supabase SQL Editor. Safe to re-run.
--
-- ⚠ PERMANENT. This deletes data that cannot be recovered from the app:
--   • Entities "Bonthuys Family Trust" and "Bonthuys Developments (Pty) Ltd",
--     and (by cascade) their charts of accounts — 29 + 18 accounts, all unused
--     (no journal entries, assets or tax records were found on 29 Nov 2026).
--   • Tables trust_trustees, trust_beneficiaries, trust_life_policies
--     (incl. the record of Marius's R10m policy), trust_distribution_resolutions.
--   • Section 7C tables section7c_payments, section7c_loans, official_rates
--     (S7C only applied to the trust structure; the Loan to Marius gets its own table).
--   • Unused S7C accounts on tenbucks-mobile: 1200, 5510 (only if no journal lines).
-- The trust can be set up again later from scratch; migrations 001–005 in git
-- history show the previous design.
-- ============================================================

BEGIN;

-- 1. Rename Maria's entity to "Wealth Builder" (covers both earlier names)
UPDATE entities
SET name = 'Wealth Builder', updated_at = now()
WHERE name IN ('Maria J. Bonthuys (Personal)', 'Maria J. Bonthuys — Wealth Builder');

-- 2. Delete the two entities (accounts cascade). Refuse if anything was posted to them.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM journal_entries je JOIN entities e ON e.id = je.entity_id
    WHERE e.name IN ('Bonthuys Family Trust', 'Bonthuys Developments (Pty) Ltd')
  ) OR EXISTS (
    SELECT 1 FROM assets a JOIN entities e ON e.id = a.entity_id
    WHERE e.name IN ('Bonthuys Family Trust', 'Bonthuys Developments (Pty) Ltd')
  ) THEN
    RAISE EXCEPTION 'Trust or Developments has journal entries or assets — not deleting';
  END IF;
END $$;

DELETE FROM entities WHERE name IN ('Bonthuys Family Trust', 'Bonthuys Developments (Pty) Ltd');

-- 3. Drop trust and Section 7C tables
DROP TABLE IF EXISTS trust_distribution_resolutions;
DROP TABLE IF EXISTS trust_life_policies;
DROP TABLE IF EXISTS trust_beneficiaries;
DROP TABLE IF EXISTS trust_trustees;
DROP TABLE IF EXISTS section7c_payments;
DROP TABLE IF EXISTS section7c_loans;
DROP TABLE IF EXISTS official_rates;

-- 4. Remove unused S7C accounts from tenbucks-mobile
DELETE FROM accounts a
USING entities e
WHERE a.entity_id = e.id
  AND e.name = 'tenbucks-mobile (Pty) Ltd'
  AND a.code IN ('1200', '5510')
  AND NOT EXISTS (SELECT 1 FROM journal_lines jl WHERE jl.account_id = a.id);

COMMIT;

SELECT name, type, is_active FROM entities ORDER BY name;
