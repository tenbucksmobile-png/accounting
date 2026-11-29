-- ═══════════════════════════════════════════════════════════════════════════
-- tenbucks-mobile (Pty) Ltd — RESTATED BOOKS, 13 March – 31 October 2026
-- FNB Gold Business 63201256533 · statements 1–8
-- Prepared 29 Nov 2026 · REPLACES the three earlier scripts:
--   post-journal-entries-indaba-cares.sql
--   post-bank-fees-and-opening-deposit.sql
--   post-consulting-fee-and-monthly-close.sql
--
-- CORRECTION (owner instruction): the R9,800 monthly payments are NOT revenue.
-- Every R9,800 is an owner capital contribution (equity). The bank narratives
-- ("Licensefee_Ic_…", "Rental…") are wrong and are not a basis for treatment.
-- INV-2026-001/002/003 are cancelled — no revenue, no debtors.
--
--   R9,800 payments (8)            → 3010 Owner Capital Contributions
--     Apr–May each arrived as two deposits (R5,000 + R4,800)
--   R50 opening deposit (31 Mar)   → 3000 Share Capital
--   R3,500 consulting payments (6) → 5120 Consulting Fees
--   Facebook card purchases (Jul)  → 5050 Advertising & Marketing
--   Builders/Leroy Merlin/Chamberlain (Oct) → 5410 Office Refurbishment
--   Statement "Service Fees"       → 5000 Bank Charges
--
-- WHAT THIS SCRIPT DOES
--   1. Deletes every existing tenbucks-mobile journal entry dated 1 Mar – 31 Oct
--      2026 (the old revenue-based postings). Lines cascade.
--   2. Creates accounts 3010 / 5050 / 5120 / 5410 if missing.
--   3. Reposts all bank activity + month-end closes, by explicit account code.
--   4. Checks ledger bank = FNB closing balance R50,759.26; rolls back if not.
-- Safe to re-run (step 1 clears its own previous run). Run in Supabase SQL Editor.
-- ═══════════════════════════════════════════════════════════════════════════

-- Helper: post one balanced journal entry; lines = [[code, debit, credit, description], …]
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
  IF v_dr <> v_cr THEN RAISE EXCEPTION 'Entry % unbalanced: Dr % / Cr %', p_ref, v_dr, v_cr; END IF;
END $f$;

DO $$
DECLARE
  co uuid;
  v_deleted int;
  v_bank numeric;
BEGIN
  SELECT id INTO co FROM entities WHERE name = 'tenbucks-mobile (Pty) Ltd';
  IF co IS NULL THEN RAISE EXCEPTION 'Entity tenbucks-mobile (Pty) Ltd not found'; END IF;

  -- ── 1. Remove old postings ────────────────────────────────────────────────
  DELETE FROM journal_entries
  WHERE entity_id = co AND entry_date BETWEEN '2026-03-01' AND '2026-10-31';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RAISE NOTICE 'Removed % existing journal entries (Mar–Oct 2026)', v_deleted;

  -- ── 2. Accounts ───────────────────────────────────────────────────────────
  INSERT INTO accounts (entity_id, code, name, type, category, normal_balance)
  SELECT co, x.code, x.name, x.type, x.category, x.nb
  FROM (VALUES
    ('3010', 'Owner Capital Contributions', 'equity',  'Capital',      'credit'),
    ('5050', 'Advertising & Marketing',     'expense', 'Marketing',    'debit'),
    ('5120', 'Consulting Fees',             'expense', 'Professional', 'debit'),
    ('5410', 'Office Refurbishment',        'expense', 'Admin',        'debit')
  ) AS x(code, name, type, category, nb)
  WHERE NOT EXISTS (SELECT 1 FROM accounts a WHERE a.entity_id = co AND a.code = x.code);

  -- ══ MARCH 2026 ════════════════════════════════════════════════════════════
  PERFORM pg_temp.je(co, '2026-03-31', 'Bank account opening deposit', 'DEP-2026-001',
    '[["1000",50,0,"FNB App Transfer From Marie"],["3000",0,50,"Share capital — opening deposit"]]');
  PERFORM pg_temp.je(co, '2026-03-31', 'Bank service fees — March 2026', 'BF-2026-03',
    '[["5000",29.39,0,"Pro-rata account fee"],["1000",0,29.39,"Bank deduction"]]');
  PERFORM pg_temp.je(co, '2026-03-31', 'Month-end closing entry — March 2026 (IAS 1)', 'CLOSE-2026-03',
    '[["3100",29.39,0,"Net loss March 2026"],["5000",0,29.39,"Close: bank charges"]]');

  -- ══ APRIL 2026 ════════════════════════════════════════════════════════════
  -- Contribution 1 of 8 — R9,800 received as R5,000 + R4,800 on 2 Apr
  PERFORM pg_temp.je(co, '2026-04-02', 'Owner capital contribution 1 — R9,800', 'EQ-2026-01',
    '[["1000",5000,0,"Deposit R5,000 (bank narrative mislabelled)"],["1000",4800,0,"Deposit R4,800 (bank narrative mislabelled)"],["3010",0,9800,"Owner capital contribution"]]');
  -- Contribution 2 — first half (R5,000, 25 Apr); second half 13 May
  PERFORM pg_temp.je(co, '2026-04-25', 'Owner capital contribution 2 — part 1 of 2', 'EQ-2026-02A',
    '[["1000",5000,0,"Deposit R5,000 (bank narrative mislabelled)"],["3010",0,5000,"Owner capital contribution"]]');
  PERFORM pg_temp.je(co, '2026-04-30', 'Bank service fees — April 2026', 'BF-2026-04',
    '[["5000",49,0,"Monthly account fee"],["1000",0,49,"Bank deduction"]]');
  PERFORM pg_temp.je(co, '2026-04-30', 'Month-end closing entry — April 2026 (IAS 1)', 'CLOSE-2026-04',
    '[["3100",49,0,"Net loss April 2026"],["5000",0,49,"Close: bank charges"]]');

  -- ══ MAY 2026 ══════════════════════════════════════════════════════════════
  PERFORM pg_temp.je(co, '2026-05-13', 'Owner capital contribution 2 — part 2 of 2', 'EQ-2026-02B',
    '[["1000",4800,0,"Deposit R4,800 (bank narrative mislabelled)"],["3010",0,4800,"Owner capital contribution"]]');
  PERFORM pg_temp.je(co, '2026-05-23', 'Owner capital contribution 3 — part 1 of 2', 'EQ-2026-03A',
    '[["1000",5000,0,"Deposit R5,000 (bank narrative mislabelled)"],["3010",0,5000,"Owner capital contribution"]]');
  PERFORM pg_temp.je(co, '2026-05-25', 'Owner capital contribution 3 — part 2 of 2', 'EQ-2026-03B',
    '[["1000",4800,0,"Deposit R4,800 (bank narrative mislabelled)"],["3010",0,4800,"Owner capital contribution"]]');
  PERFORM pg_temp.je(co, '2026-05-28', 'Consulting fee — May 2026', 'CF-2026-001',
    '[["5120",3500,0,"Consulting fee — May 2026"],["1000",0,3500,"FNB App Payment To Consultingfees May26"]]');
  PERFORM pg_temp.je(co, '2026-05-31', 'Bank service fees — May 2026', 'BF-2026-05',
    '[["5000",54,0,"Monthly fee R49 + R5 fee"],["1000",0,54,"Bank deduction"]]');
  PERFORM pg_temp.je(co, '2026-05-31', 'Month-end closing entry — May 2026 (IAS 1)', 'CLOSE-2026-05',
    '[["3100",3554,0,"Net loss May 2026"],["5120",0,3500,"Close: consulting fees"],["5000",0,54,"Close: bank charges"]]');

  -- ══ JUNE 2026 ═════════════════════════════════════════════════════════════
  PERFORM pg_temp.je(co, '2026-06-25', 'Owner capital contribution 4 — R9,800', 'EQ-2026-04',
    '[["1000",9800,0,"Deposit R9,800 (bank narrative mislabelled)"],["3010",0,9800,"Owner capital contribution"]]');
  -- June consulting fee paid 2 Jul (ref "June26") → accrued at 30 Jun
  PERFORM pg_temp.je(co, '2026-06-30', 'Consulting fee — June 2026 (accrued, paid 2 Jul)', 'CF-2026-002',
    '[["5120",3500,0,"Consulting fee — June 2026"],["2000",0,3500,"Accrued consulting fee"]]');
  PERFORM pg_temp.je(co, '2026-06-30', 'Bank service fees — June 2026', 'BF-2026-06',
    '[["5000",49,0,"Monthly account fee"],["1000",0,49,"Bank deduction"]]');
  PERFORM pg_temp.je(co, '2026-06-30', 'Month-end closing entry — June 2026 (IAS 1)', 'CLOSE-2026-06',
    '[["3100",3549,0,"Net loss June 2026"],["5120",0,3500,"Close: consulting fees"],["5000",0,49,"Close: bank charges"]]');

  -- ══ JULY 2026 ═════════════════════════════════════════════════════════════
  PERFORM pg_temp.je(co, '2026-07-02', 'Payment of accrued consulting fee — June 2026', 'CF-2026-002P',
    '[["2000",3500,0,"Settle June accrual"],["1000",0,3500,"FNB App Payment To Consulting June26"]]');
  PERFORM pg_temp.je(co, '2026-07-25', 'Owner capital contribution 5 — R9,800', 'EQ-2026-05',
    '[["1000",9800,0,"Deposit R9,800 (bank narrative mislabelled)"],["3010",0,9800,"Owner capital contribution"]]');
  PERFORM pg_temp.je(co, '2026-07-27', 'Consulting fee — July 2026', 'CF-2026-003',
    '[["5120",3500,0,"Consulting fee — July 2026"],["1000",0,3500,"FNB App Payment To Consulting July26"]]');
  PERFORM pg_temp.je(co, '2026-07-28', 'Facebook advertising — July 2026 (card 5585)', 'ADV-2026-07',
    '[["5050",37.95,0,"Facebk *Vlrqu 01 Jul"],["5050",37.95,0,"Facebk *Esulp 02 Jul"],["5050",37.95,0,"Facebk *2U2Bw 02 Jul"],
      ["5050",66.70,0,"Facebk *Mtm5F 04 Jul"],["5050",74.75,0,"Facebk *Y95Sz 05 Jul"],["5050",71.30,0,"Facebk *Tmkyl 06 Jul"],
      ["5050",86.25,0,"Facebk *Jltkl 15 Jul"],["5050",86.25,0,"Facebk *Vb96M 16 Jul"],["5050",181.70,0,"Facebk *Nj4E 18 Jul"],
      ["5050",200.10,0,"Facebk *Zfqk 21 Jul"],["5050",92.02,0,"Facebk *Khrzf 26 Jul"],["1000",0,972.92,"Card purchases — Facebook ads"]]');
  PERFORM pg_temp.je(co, '2026-07-31', 'Bank service fees — July 2026', 'BF-2026-07',
    '[["5000",103.00,0,"Monthly fee R49 + card fees R54"],["5000",22.03,0,"Intl. transaction fees on Facebook purchases + R5 fee"],["1000",0,125.03,"Bank deduction"]]');
  PERFORM pg_temp.je(co, '2026-07-31', 'Month-end closing entry — July 2026 (IAS 1)', 'CLOSE-2026-07',
    '[["3100",4597.95,0,"Net loss July 2026"],["5120",0,3500,"Close: consulting fees"],["5050",0,972.92,"Close: advertising"],["5000",0,125.03,"Close: bank charges"]]');

  -- ══ AUGUST 2026 ═══════════════════════════════════════════════════════════
  PERFORM pg_temp.je(co, '2026-08-25', 'Owner capital contribution 6 — R9,800', 'EQ-2026-06',
    '[["1000",9800,0,"Deposit R9,800 (bank narrative mislabelled)"],["3010",0,9800,"Owner capital contribution"]]');
  PERFORM pg_temp.je(co, '2026-08-28', 'Consulting fee — August 2026', 'CF-2026-004',
    '[["5120",3500,0,"Consulting fee — August 2026"],["1000",0,3500,"FNB App Payment To Consultingfees (ref says July)"]]');
  PERFORM pg_temp.je(co, '2026-08-31', 'Bank service fees — August 2026', 'BF-2026-08',
    '[["5000",56.30,0,"Monthly fee R49 + R5 fee + R2.30 intl. fee"],["1000",0,56.30,"Bank deduction"]]');
  PERFORM pg_temp.je(co, '2026-08-31', 'Month-end closing entry — August 2026 (IAS 1)', 'CLOSE-2026-08',
    '[["3100",3556.30,0,"Net loss August 2026"],["5120",0,3500,"Close: consulting fees"],["5000",0,56.30,"Close: bank charges"]]');

  -- ══ SEPTEMBER 2026 ════════════════════════════════════════════════════════
  PERFORM pg_temp.je(co, '2026-09-25', 'Owner capital contribution 7 — R9,800', 'EQ-2026-07',
    '[["1000",9800,0,"FNB App Payment From Equity"],["3010",0,9800,"Owner capital contribution"]]');
  PERFORM pg_temp.je(co, '2026-09-28', 'Consulting fee — September 2026', 'CF-2026-005',
    '[["5120",3500,0,"Consulting fee — September 2026"],["1000",0,3500,"FNB App Payment To Consultingfees Sep26"]]');
  PERFORM pg_temp.je(co, '2026-09-30', 'Bank service fees — September 2026', 'BF-2026-09',
    '[["5000",54,0,"Monthly fee R49 + R5 fee"],["1000",0,54,"Bank deduction"]]');
  PERFORM pg_temp.je(co, '2026-09-30', 'Month-end closing entry — September 2026 (IAS 1)', 'CLOSE-2026-09',
    '[["3100",3554,0,"Net loss September 2026"],["5120",0,3500,"Close: consulting fees"],["5000",0,54,"Close: bank charges"]]');

  -- ══ OCTOBER 2026 ══════════════════════════════════════════════════════════
  PERFORM pg_temp.je(co, '2026-10-21', 'Office refurbishment — materials (card 5585)', 'REF-2026-10',
    '[["5410",2636.00,0,"Builders Warehouse Erasmus Park — 16 Oct"],["5410",393.00,0,"Builders Warehouse Erasmus Park — 17 Oct"],
      ["5410",897.00,0,"Leroy Merlin Fourways — 16 Oct"],["5410",1305.10,0,"Chamberlain Waterkloof — 17 Oct"],
      ["1000",0,5231.10,"Card purchases — office refurbishment"]]');
  PERFORM pg_temp.je(co, '2026-10-26', 'Owner capital contribution 8 — R9,800', 'EQ-2026-08',
    '[["1000",9800,0,"FNB OB Pmt Equity"],["3010",0,9800,"Owner capital contribution"]]');
  PERFORM pg_temp.je(co, '2026-10-27', 'Consulting fee — October 2026', 'CF-2026-006',
    '[["5120",3500,0,"Consulting fee — October 2026"],["1000",0,3500,"FNB App Payment To Consultingfees Oct26"]]');
  PERFORM pg_temp.je(co, '2026-10-31', 'Bank service fees — October 2026', 'BF-2026-10',
    '[["5000",70,0,"Monthly fee R49 + card fees R21"],["1000",0,70,"Bank deduction"]]');
  PERFORM pg_temp.je(co, '2026-10-31', 'Month-end closing entry — October 2026 (IAS 1)', 'CLOSE-2026-10',
    '[["3100",8801.10,0,"Net loss October 2026"],["5120",0,3500,"Close: consulting fees"],["5410",0,5231.10,"Close: office refurbishment"],["5000",0,70,"Close: bank charges"]]');

  -- ── 4. Reconciliation check ───────────────────────────────────────────────
  SELECT COALESCE(SUM(jl.debit),0) - COALESCE(SUM(jl.credit),0) INTO v_bank
  FROM journal_lines jl JOIN journal_entries je ON je.id = jl.entry_id
  JOIN accounts a ON a.id = jl.account_id
  WHERE je.entity_id = co AND a.code = '1000' AND je.entry_date <= '2026-10-31';

  IF v_bank <> 50759.26 THEN
    RAISE EXCEPTION 'Bank does not reconcile: ledger R% vs FNB R50,759.26 — rolled back', v_bank;
  END IF;

  RAISE NOTICE '✓ Bank reconciles to FNB 31 Oct 2026: R50,759.26';
  RAISE NOTICE 'Share capital R50.00 | Owner contributions R78,400.00 (8 × R9,800)';
  RAISE NOTICE 'Expenses Mar–Oct R27,690.74 → accumulated loss (no CIT payable)';
END $$;
