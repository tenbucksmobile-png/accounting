-- ═══════════════════════════════════════════════════════════════════════════
-- tenbucks-mobile (Pty) Ltd — RESTATED BOOKS, 13 March – 30 November 2026
-- FNB Gold Business 63201256533 · statements 1–9
-- GENERATED — do not hand-edit. Source data: FNB statements + expense claims
-- (statements/marius-expense-claims-draft.csv). Prepared 29 Nov 2026.
--
-- Treatment (owner decisions, 29 Nov 2026):
--   • Every R9,800 payment        → 3010 Owner Capital Contributions — Maria J. Bonthuys
--     (bank narratives "Licensefee_Ic…"/"Rental…" are wrong). INV-2026-001/2/3 cancelled.
--   • R50 opening deposit          → 3000 Share Capital
--   • Company costs paid personally by M. Bonthuys → expense accounts / Cr 2010
--     Expense Claims Payable (monthly claim EC-2026-MM; pre-incorporation costs from
--     26 Feb 2026 adopted on incorporation in March, s11A)
--   • R3,500 payments to M. Bonthuys → Dr 2010 (reimbursement, NOT consulting fees)
--   • Company card: Facebook ads → 5050; refurbishment materials and labour → 5410
--   • Statement service fees       → 5000 Bank Charges
--   USD items without card-SMS ZAR are at an estimated R17.65/USD — replace with
--   M. Bonthuys card-statement amounts when available.
--
-- Deletes all tenbucks-mobile journal entries dated 1 Mar – 30 Nov 2026 and reposts.
-- Safe to re-run. Rolls back unless ledger bank = FNB R43,165.96 (30 Nov 2026).
-- Run in Supabase SQL Editor.
-- ═══════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION pg_temp.je(p_entity uuid, p_date date, p_desc text, p_ref text, p_lines jsonb)
RETURNS void LANGUAGE plpgsql AS $f$
DECLARE v_e uuid; l jsonb; v_acct uuid; v_dr numeric := 0; v_cr numeric := 0;
BEGIN
  INSERT INTO journal_entries (entity_id, entry_date, description, reference, source, is_reconciled)
  VALUES (p_entity, p_date, p_desc, p_ref, 'manual', true) RETURNING id INTO v_e;
  FOR l IN SELECT * FROM jsonb_array_elements(p_lines) LOOP
    SELECT id INTO v_acct FROM accounts WHERE entity_id = p_entity AND code = l->>0;
    IF v_acct IS NULL THEN RAISE EXCEPTION 'Account % not found (%)', l->>0, p_ref; END IF;
    INSERT INTO journal_lines (entry_id, account_id, debit, credit, description)
    VALUES (v_e, v_acct, (l->>1)::numeric, (l->>2)::numeric, l->>3);
    v_dr := v_dr + (l->>1)::numeric; v_cr := v_cr + (l->>2)::numeric;
  END LOOP;
  IF round(v_dr, 2) <> round(v_cr, 2) THEN RAISE EXCEPTION 'Entry % unbalanced: Dr % / Cr %', p_ref, v_dr, v_cr; END IF;
END $f$;
