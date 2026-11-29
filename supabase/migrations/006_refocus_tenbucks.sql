-- ============================================================
-- 006 — Refocus on tenbucks-mobile + Maria's personal investments
-- Run in Supabase SQL Editor. Safe to re-run.
--
-- The Bonthuys Family Trust was never formed (deferred until tenbucks-mobile
-- earns revenue) and Bonthuys Developments was never incorporated.
-- Both are DEACTIVATED, not deleted: their tables and rows stay intact so the
-- trust work can be picked up later by setting is_active = true again.
-- ============================================================

UPDATE entities
SET is_active = false,
    notes = trim(both ' ' from coalesce(notes, '') || ' [Deactivated 29 Nov 2026 — not formed; deferred]'),
    updated_at = now()
WHERE name IN ('Bonthuys Family Trust', 'Bonthuys Developments (Pty) Ltd')
  AND is_active = true;

-- S7C loans only applied to the trust structure
UPDATE section7c_loans SET is_active = false WHERE is_active = true;

-- Remaining active entities should be tenbucks-mobile and Maria (Personal)
SELECT name, type, is_active FROM entities ORDER BY is_active DESC, name;
