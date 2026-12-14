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

DO $$
DECLARE co uuid; v_deleted int; v_bank numeric;
BEGIN
  SELECT id INTO co FROM entities WHERE name = 'tenbucks-mobile (Pty) Ltd';
  IF co IS NULL THEN RAISE EXCEPTION 'Entity tenbucks-mobile (Pty) Ltd not found'; END IF;

  DELETE FROM journal_entries WHERE entity_id = co AND entry_date BETWEEN '2026-03-01' AND '2026-11-30';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RAISE NOTICE 'Removed % existing journal entries (Mar–Nov 2026)', v_deleted;

  INSERT INTO accounts (entity_id, code, name, type, category, normal_balance)
  SELECT co, x.code, x.name, x.type, x.category, x.nb FROM (VALUES
    ('1110', 'Due from M. Bonthuys (over-reimbursed)', 'asset', 'Receivables', 'debit'),
    ('2010', 'Expense Claims Payable — M. Bonthuys', 'liability', 'Payables', 'credit'),
    ('3010', 'Owner Capital Contributions', 'equity', 'Capital', 'credit'),
    ('5050', 'Advertising & Marketing', 'expense', 'Marketing', 'debit'),
    ('5060', 'Software, AI & Development Tools', 'expense', 'Operating', 'debit'),
    ('5070', 'Hosting & Domains', 'expense', 'Operating', 'debit'),
    ('5080', 'Developer Accounts & App Store Fees', 'expense', 'Operating', 'debit'),
    ('5090', 'Company Formation Costs', 'expense', 'Admin', 'debit'),
    ('5410', 'Office Refurbishment', 'expense', 'Admin', 'debit')
  ) AS x(code, name, type, category, nb)
  WHERE NOT EXISTS (SELECT 1 FROM accounts a WHERE a.entity_id = co AND a.code = x.code);


  -- ══ 2026-03 ══
  PERFORM pg_temp.je(co, '2026-03-31', 'Bank account opening deposit — Maria J. Bonthuys', 'DEP-2026-001', '[["1000", 50.0, 0.0, "FNB App Transfer From Marie"], ["3000", 0.0, 50.0, "Share capital — opening deposit"]]');
  PERFORM pg_temp.je(co, '2026-03-31', 'Expense claim — costs paid personally by M. Bonthuys (March 2026)', 'EC-2026-03', '[["5080", 1699.99, 0.0, "2026-02-26 Apple — Apple Developer Program (annual) [pre-incorporation, s11A]"], ["5060", 406.0, 0.0, "2026-02-28 Anthropic — Claude Pro monthly (USD 23.00, ZAR est.) [pre-incorporation, s11A]"], ["5090", 175.0, 0.0, "2026-03-10 CIPC (via online banking) — Company registration (Ref Tenbucks) [pre-incorporation, s11A]"], ["5060", 101.49, 0.0, "2026-03-11 Anthropic — Prepaid extra usage (USD 5.75, ZAR est.) [pre-incorporation, s11A]"], ["5070", 70.32, 0.0, "2026-03-12 Domains.co.za — Hosting tenbucks-mobile.co.za 12-31 Mar (domain free)"], ["5060", 328.71, 0.0, "2026-03-17 Expo (650 Industries) — EAS subscription"], ["5070", 109.0, 0.0, "2026-03-26 Domains.co.za — Hosting tenbucks-mobile.co.za"], ["5080", 441.61, 0.0, "2026-03-29 Google Play — Developer registration fee US$25"], ["5060", 406.02, 0.0, "2026-03-31 Anthropic — Claude Pro monthly"], ["2010", 0.0, 3738.14, "Expense claim March 2026 — M. Bonthuys"]]');
  PERFORM pg_temp.je(co, '2026-03-31', 'Bank service fees — March 2026', 'BF-2026-03', '[["5000", 29.39, 0.0, "Statement service fees"], ["1000", 0.0, 29.39, "Bank deduction"]]');
  PERFORM pg_temp.je(co, '2026-03-31', 'Month-end closing entry — March 2026 (IAS 1)', 'CLOSE-2026-03', '[["3100", 3767.53, 0.0, "Net loss March 2026"], ["5080", 0.0, 2141.6, "Close: Developer Accounts & App Store Fees"], ["5060", 0.0, 1242.22, "Close: Software, AI & Development Tools"], ["5090", 0.0, 175.0, "Close: Company Formation Costs"], ["5070", 0.0, 179.32, "Close: Hosting & Domains"], ["5000", 0.0, 29.39, "Close: Bank Charges"]]');

  -- ══ 2026-04 ══
  PERFORM pg_temp.je(co, '2026-04-02', 'Owner capital contribution 1 — R9,800 (Maria J. Bonthuys)', 'EQ-2026-01', '[["1000", 5000.0, 0.0, "Deposit R5,000 (bank narrative mislabelled)"], ["1000", 4800.0, 0.0, "Deposit R4,800 (bank narrative mislabelled)"], ["3010", 0.0, 9800.0, "Owner capital contribution — Maria J. Bonthuys"]]');
  PERFORM pg_temp.je(co, '2026-04-25', 'Owner capital contribution 2 — part 1 of 2', 'EQ-2026-02A', '[["1000", 5000.0, 0.0, "Deposit R5,000 (bank narrative mislabelled)"], ["3010", 0.0, 5000.0, "Owner capital contribution — Maria J. Bonthuys"]]');
  PERFORM pg_temp.je(co, '2026-04-30', 'Expense claim — costs paid personally by M. Bonthuys (April 2026)', 'EC-2026-04', '[["5070", 99.0, 0.0, "2026-04-11 Domains.co.za — Domain registration indabacares (app setup)"], ["5070", 99.0, 0.0, "2026-04-21 Domains.co.za — Domain registration fizzog.co.za"], ["5060", 406.0, 0.0, "2026-04-30 Anthropic — Claude Pro monthly (USD 23.00, ZAR est.)"], ["2010", 0.0, 604.0, "Expense claim April 2026 — M. Bonthuys"]]');
  PERFORM pg_temp.je(co, '2026-04-30', 'Bank service fees — April 2026', 'BF-2026-04', '[["5000", 49.0, 0.0, "Statement service fees"], ["1000", 0.0, 49.0, "Bank deduction"]]');
  PERFORM pg_temp.je(co, '2026-04-30', 'Month-end closing entry — April 2026 (IAS 1)', 'CLOSE-2026-04', '[["3100", 653.0, 0.0, "Net loss April 2026"], ["5070", 0.0, 198.0, "Close: Hosting & Domains"], ["5060", 0.0, 406.0, "Close: Software, AI & Development Tools"], ["5000", 0.0, 49.0, "Close: Bank Charges"]]');

  -- ══ 2026-05 ══
  PERFORM pg_temp.je(co, '2026-05-13', 'Owner capital contribution 2 — part 2 of 2', 'EQ-2026-02B', '[["1000", 4800.0, 0.0, "Deposit R4,800 (bank narrative mislabelled)"], ["3010", 0.0, 4800.0, "Owner capital contribution — Maria J. Bonthuys"]]');
  PERFORM pg_temp.je(co, '2026-05-23', 'Owner capital contribution 3 — part 1 of 2', 'EQ-2026-03A', '[["1000", 5000.0, 0.0, "Deposit R5,000 (bank narrative mislabelled)"], ["3010", 0.0, 5000.0, "Owner capital contribution — Maria J. Bonthuys"]]');
  PERFORM pg_temp.je(co, '2026-05-25', 'Owner capital contribution 3 — part 2 of 2', 'EQ-2026-03B', '[["1000", 4800.0, 0.0, "Deposit R4,800 (bank narrative mislabelled)"], ["3010", 0.0, 4800.0, "Owner capital contribution — Maria J. Bonthuys"]]');
  PERFORM pg_temp.je(co, '2026-05-28', 'Reimbursement of expense claims — M. Bonthuys (1 of 7)', 'RB-2026-01', '[["2010", 3500.0, 0.0, "Reimbursement — bank ref says ''consulting'' (mislabelled)"], ["1000", 0.0, 3500.0, "FNB App Payment To Consultingfees May26"]]');
  PERFORM pg_temp.je(co, '2026-05-31', 'Expense claim — costs paid personally by M. Bonthuys (May 2026)', 'EC-2026-05', '[["5060", 101.49, 0.0, "2026-05-03 Anthropic — Prepaid extra usage (USD 5.75, ZAR est.)"], ["5070", 109.0, 0.0, "2026-05-05 Domains.co.za — Hosting fizzog.co.za"], ["5060", 101.49, 0.0, "2026-05-15 Anthropic — One-time credit purchase (USD 5.75, ZAR est.)"], ["5060", 1128.27, 0.0, "2026-05-17 Expo (650 Industries) — EAS usage"], ["5060", 169.25, 0.0, "2026-05-23 Replicate — AI model usage"], ["5060", 511.85, 0.0, "2026-05-24 HeyGen — Creator plan (USD 29.00, ZAR est.)"], ["5060", 118.87, 0.0, "2026-05-27 Kling AI — Standard monthly subscription US$6.99"], ["5060", 406.0, 0.0, "2026-05-31 Anthropic — Claude Pro monthly (USD 23.00, ZAR est.)"], ["2010", 0.0, 2646.22, "Expense claim May 2026 — M. Bonthuys"]]');
  PERFORM pg_temp.je(co, '2026-05-31', 'Bank service fees — May 2026', 'BF-2026-05', '[["5000", 54.0, 0.0, "Statement service fees"], ["1000", 0.0, 54.0, "Bank deduction"]]');
  PERFORM pg_temp.je(co, '2026-05-31', 'Month-end closing entry — May 2026 (IAS 1)', 'CLOSE-2026-05', '[["3100", 2700.22, 0.0, "Net loss May 2026"], ["5060", 0.0, 2537.22, "Close: Software, AI & Development Tools"], ["5070", 0.0, 109.0, "Close: Hosting & Domains"], ["5000", 0.0, 54.0, "Close: Bank Charges"]]');

  -- ══ 2026-06 ══
  PERFORM pg_temp.je(co, '2026-06-25', 'Owner capital contribution 4 — R9,800 (Maria J. Bonthuys)', 'EQ-2026-04', '[["1000", 9800.0, 0.0, "Deposit R9,800 (bank narrative mislabelled)"], ["3010", 0.0, 9800.0, "Owner capital contribution — Maria J. Bonthuys"]]');
  PERFORM pg_temp.je(co, '2026-06-30', 'Expense claim — costs paid personally by M. Bonthuys (June 2026)', 'EC-2026-06', '[["5070", 182.5, 0.0, "2026-06-02 Hetzner — Server hosting"], ["5070", 109.0, 0.0, "2026-06-03 Domains.co.za — Hosting fizzog.co.za"], ["5070", 109.0, 0.0, "2026-06-23 Domains.co.za — Hosting fizzog.co.za"], ["5060", 101.49, 0.0, "2026-06-24 Kling AI — Credits top-up 330 (purchase 898810236998389842) (USD 5.75, ZAR est.)"], ["5060", 101.49, 0.0, "2026-06-27 Kling AI — Credits top-up 330 (purchase 899719657484714082) (USD 5.75, ZAR est.)"], ["5060", 406.0, 0.0, "2026-06-30 Anthropic — Claude Pro monthly (USD 23.00, ZAR est.)"], ["2010", 0.0, 1009.48, "Expense claim June 2026 — M. Bonthuys"]]');
  PERFORM pg_temp.je(co, '2026-06-30', 'Bank service fees — June 2026', 'BF-2026-06', '[["5000", 49.0, 0.0, "Statement service fees"], ["1000", 0.0, 49.0, "Bank deduction"]]');
  PERFORM pg_temp.je(co, '2026-06-30', 'Month-end closing entry — June 2026 (IAS 1)', 'CLOSE-2026-06', '[["3100", 1058.48, 0.0, "Net loss June 2026"], ["5070", 0.0, 400.5, "Close: Hosting & Domains"], ["5060", 0.0, 608.98, "Close: Software, AI & Development Tools"], ["5000", 0.0, 49.0, "Close: Bank Charges"]]');

  -- ══ 2026-07 ══
  PERFORM pg_temp.je(co, '2026-07-02', 'Reimbursement of expense claims — M. Bonthuys (2 of 7)', 'RB-2026-02', '[["2010", 3500.0, 0.0, "Reimbursement — bank ref says ''consulting'' (mislabelled)"], ["1000", 0.0, 3500.0, "FNB App Payment To Consulting June26"]]');
  PERFORM pg_temp.je(co, '2026-07-25', 'Owner capital contribution 5 — R9,800 (Maria J. Bonthuys)', 'EQ-2026-05', '[["1000", 9800.0, 0.0, "Deposit R9,800 (bank narrative mislabelled)"], ["3010", 0.0, 9800.0, "Owner capital contribution — Maria J. Bonthuys"]]');
  PERFORM pg_temp.je(co, '2026-07-27', 'Reimbursement of expense claims — M. Bonthuys (3 of 7)', 'RB-2026-03', '[["2010", 3500.0, 0.0, "Reimbursement — bank ref says ''consulting'' (mislabelled)"], ["1000", 0.0, 3500.0, "FNB App Payment To Consulting July26"]]');
  PERFORM pg_temp.je(co, '2026-07-28', 'Facebook advertising — July 2026 (card 5585)', 'ADV-2026-07', '[["5050", 37.95, 0.0, "Facebk *Vlrqu 01 Jul"], ["5050", 37.95, 0.0, "Facebk *Esulp 02 Jul"], ["5050", 37.95, 0.0, "Facebk *2U2Bw 02 Jul"], ["5050", 66.7, 0.0, "Facebk *Mtm5F 04 Jul"], ["5050", 74.75, 0.0, "Facebk *Y95Sz 05 Jul"], ["5050", 71.3, 0.0, "Facebk *Tmkyl 06 Jul"], ["5050", 86.25, 0.0, "Facebk *Jltkl 15 Jul"], ["5050", 86.25, 0.0, "Facebk *Vb96M 16 Jul"], ["5050", 181.7, 0.0, "Facebk *Nj4E 18 Jul"], ["5050", 200.1, 0.0, "Facebk *Zfqk 21 Jul"], ["5050", 92.02, 0.0, "Facebk *Khrzf 26 Jul"], ["1000", 0.0, 972.92, "Card purchases — Facebook ads"]]');
  PERFORM pg_temp.je(co, '2026-07-31', 'Expense claim — costs paid personally by M. Bonthuys (July 2026)', 'EC-2026-07', '[["5070", 204.74, 0.0, "2026-07-01 Hetzner — Server hosting (USD 11.60, ZAR est.)"], ["5060", 101.49, 0.0, "2026-07-09 Kling AI — Credits top-up 330 (purchase 904131980966240334) (USD 5.75, ZAR est.)"], ["5070", 109.0, 0.0, "2026-07-28 Domains.co.za — Hosting fizzog.co.za"], ["5060", 406.0, 0.0, "2026-07-31 Anthropic — Claude Pro monthly (USD 23.00, ZAR est.)"], ["2010", 0.0, 821.23, "Expense claim July 2026 — M. Bonthuys"]]');
  PERFORM pg_temp.je(co, '2026-07-31', 'Bank service fees — July 2026', 'BF-2026-07', '[["5000", 125.03, 0.0, "Statement service fees"], ["1000", 0.0, 125.03, "Bank deduction"]]');
  PERFORM pg_temp.je(co, '2026-07-31', 'Month-end closing entry — July 2026 (IAS 1)', 'CLOSE-2026-07', '[["3100", 1919.18, 0.0, "Net loss July 2026"], ["5070", 0.0, 313.74, "Close: Hosting & Domains"], ["5060", 0.0, 507.49, "Close: Software, AI & Development Tools"], ["5050", 0.0, 972.92, "Close: Advertising & Marketing"], ["5000", 0.0, 125.03, "Close: Bank Charges"]]');

  -- ══ 2026-08 ══
  PERFORM pg_temp.je(co, '2026-08-25', 'Owner capital contribution 6 — R9,800 (Maria J. Bonthuys)', 'EQ-2026-06', '[["1000", 9800.0, 0.0, "Deposit R9,800 (bank narrative mislabelled)"], ["3010", 0.0, 9800.0, "Owner capital contribution — Maria J. Bonthuys"]]');
  PERFORM pg_temp.je(co, '2026-08-28', 'Reimbursement of expense claims — M. Bonthuys (4 of 7)', 'RB-2026-04', '[["2010", 3500.0, 0.0, "Reimbursement — bank ref says ''consulting'' (mislabelled)"], ["1000", 0.0, 3500.0, "FNB App Payment To Consultingfees July"]]');
  PERFORM pg_temp.je(co, '2026-08-31', 'Expense claim — costs paid personally by M. Bonthuys (August 2026)', 'EC-2026-08', '[["5070", 204.74, 0.0, "2026-08-01 Hetzner — Server hosting (USD 11.60, ZAR est.)"], ["5060", 202.97, 0.0, "2026-08-08 Kling AI — Credits top-up 660 (purchase 915078758959288343) (USD 11.50, ZAR est.)"], ["5060", 319.82, 0.0, "2026-08-17 Expo (650 Industries) — EAS usage"], ["5070", 109.0, 0.0, "2026-08-26 Domains.co.za — Hosting fizzog.co.za"], ["5060", 406.0, 0.0, "2026-08-31 Anthropic — Claude Pro monthly (USD 23.00, ZAR est.)"], ["2010", 0.0, 1242.53, "Expense claim August 2026 — M. Bonthuys"]]');
  PERFORM pg_temp.je(co, '2026-08-31', 'Bank service fees — August 2026', 'BF-2026-08', '[["5000", 56.3, 0.0, "Statement service fees"], ["1000", 0.0, 56.3, "Bank deduction"]]');
  PERFORM pg_temp.je(co, '2026-08-31', 'Month-end closing entry — August 2026 (IAS 1)', 'CLOSE-2026-08', '[["3100", 1298.83, 0.0, "Net loss August 2026"], ["5070", 0.0, 313.74, "Close: Hosting & Domains"], ["5060", 0.0, 928.79, "Close: Software, AI & Development Tools"], ["5000", 0.0, 56.3, "Close: Bank Charges"]]');

  -- ══ 2026-09 ══
  PERFORM pg_temp.je(co, '2026-09-25', 'Owner capital contribution 7 — R9,800 (Maria J. Bonthuys)', 'EQ-2026-07', '[["1000", 9800.0, 0.0, "FNB App Payment From Equity"], ["3010", 0.0, 9800.0, "Owner capital contribution — Maria J. Bonthuys"]]');
  PERFORM pg_temp.je(co, '2026-09-28', 'Reimbursement of expense claims — M. Bonthuys (5 of 7)', 'RB-2026-05', '[["2010", 3500.0, 0.0, "Reimbursement — bank ref says ''consulting'' (mislabelled)"], ["1000", 0.0, 3500.0, "FNB App Payment To Consultingfees Sep26"]]');
  PERFORM pg_temp.je(co, '2026-09-30', 'Expense claim — costs paid personally by M. Bonthuys (September 2026)', 'EC-2026-09', '[["5070", 204.74, 0.0, "2026-09-01 Hetzner — Server hosting (USD 11.60, ZAR est.)"], ["5070", 436.13, 0.0, "2026-09-15 Domains.co.za — Hosting + domain farmfurygames.com"], ["5060", 178.62, 0.0, "2026-09-15 Kling AI — Standard monthly subscription (purchase 928861933950861348) (USD 10.12, ZAR est.)"], ["5070", 109.0, 0.0, "2026-09-26 Domains.co.za — Hosting fizzog.co.za"], ["5060", 406.0, 0.0, "2026-09-30 Anthropic — Claude Pro monthly (USD 23.00, ZAR est.)"], ["2010", 0.0, 1334.49, "Expense claim September 2026 — M. Bonthuys"]]');
  PERFORM pg_temp.je(co, '2026-09-30', 'Bank service fees — September 2026', 'BF-2026-09', '[["5000", 54.0, 0.0, "Statement service fees"], ["1000", 0.0, 54.0, "Bank deduction"]]');
  PERFORM pg_temp.je(co, '2026-09-30', 'Month-end closing entry — September 2026 (IAS 1)', 'CLOSE-2026-09', '[["3100", 1388.49, 0.0, "Net loss September 2026"], ["5070", 0.0, 749.87, "Close: Hosting & Domains"], ["5060", 0.0, 584.62, "Close: Software, AI & Development Tools"], ["5000", 0.0, 54.0, "Close: Bank Charges"]]');

  -- ══ 2026-10 ══
  PERFORM pg_temp.je(co, '2026-10-21', 'Office refurbishment — materials (company card 5585)', 'REF-2026-10', '[["5410", 2636.0, 0.0, "Builders Warehouse Erasmus Park — 16 Oct"], ["5410", 393.0, 0.0, "Builders Warehouse Erasmus Park — 17 Oct"], ["5410", 897.0, 0.0, "Leroy Merlin Fourways — 16 Oct"], ["5410", 1305.1, 0.0, "Chamberlain Waterkloof — 17 Oct"], ["1000", 0.0, 5231.1, "Card purchases — office refurbishment"]]');
  PERFORM pg_temp.je(co, '2026-10-26', 'Owner capital contribution 8 — R9,800 (Maria J. Bonthuys)', 'EQ-2026-08', '[["1000", 9800.0, 0.0, "FNB OB Pmt Equity"], ["3010", 0.0, 9800.0, "Owner capital contribution — Maria J. Bonthuys"]]');
  PERFORM pg_temp.je(co, '2026-10-27', 'Reimbursement of expense claims — M. Bonthuys (6 of 7)', 'RB-2026-06', '[["2010", 3500.0, 0.0, "Reimbursement — bank ref says ''consulting'' (mislabelled)"], ["1000", 0.0, 3500.0, "FNB App Payment To Consultingfees Oct26"]]');
  PERFORM pg_temp.je(co, '2026-10-31', 'Expense claim — costs paid personally by M. Bonthuys (October 2026)', 'EC-2026-10', '[["5060", 20.3, 0.0, "2026-10-16 ElevenLabs — Usage (USD 1.15, ZAR est.)"], ["5060", 173.02, 0.0, "2026-10-16 Kling AI — Standard monthly subscription US$10.12"], ["5410", 304.9, 0.0, "2026-10-17 CTM Menlyn — Tiles/materials — office refurbishment"], ["5410", 3000.0, 0.0, "2026-10-19 Brian Mugombi (Smartapp) — Labour — office refurbishment"], ["5060", 202.97, 0.0, "2026-10-19 Kling AI — Credits top-up 660 (purchase 941068602315259967) (USD 11.50, ZAR est.)"], ["5070", 195.96, 0.0, "2026-10-22 Hetzner — Server hosting"], ["5070", 218.0, 0.0, "2026-10-27 Domains.co.za — Hosting farmfurygames.com + fizzog.co.za (Nov)"], ["5060", 406.0, 0.0, "2026-10-31 Anthropic — Claude Pro monthly (USD 23.00, ZAR est.)"], ["2010", 0.0, 4521.15, "Expense claim October 2026 — M. Bonthuys"]]');
  PERFORM pg_temp.je(co, '2026-10-31', 'Bank service fees — October 2026', 'BF-2026-10', '[["5000", 70.0, 0.0, "Statement service fees"], ["1000", 0.0, 70.0, "Bank deduction"]]');
  PERFORM pg_temp.je(co, '2026-10-31', 'Month-end closing entry — October 2026 (IAS 1)', 'CLOSE-2026-10', '[["3100", 9822.25, 0.0, "Net loss October 2026"], ["5060", 0.0, 802.29, "Close: Software, AI & Development Tools"], ["5410", 0.0, 8536.0, "Close: Office Refurbishment"], ["5070", 0.0, 413.96, "Close: Hosting & Domains"], ["5000", 0.0, 70.0, "Close: Bank Charges"]]');

  -- ══ 2026-11 ══
  PERFORM pg_temp.je(co, '2026-11-17', 'Office refurbishment — materials (company card 5585)', 'REF-2026-11', '[["5410", 4404.2, 0.0, "Builders Warehouse Erasmus Park — 01 Nov"], ["5410", 652.0, 0.0, "Builders Warehouse Erasmus Park — 04 Nov"], ["5410", 952.9, 0.0, "F H Chamberlain — 06 Nov"], ["5410", 363.2, 0.0, "Builders Warehouse Erasmus Park — 10 Nov"], ["5410", 536.0, 0.0, "Builders Warehouse Erasmus Park — 14 Nov"], ["5410", 1902.0, 0.0, "CTM Menlyn — 14 Nov"], ["1000", 0.0, 8810.3, "Card purchases — office refurbishment"]]');
  PERFORM pg_temp.je(co, '2026-11-25', 'Owner capital contribution 9 — R9,800 (Maria J. Bonthuys)', 'EQ-2026-09', '[["1000", 9800.0, 0.0, "FNB App Payment From Equity"], ["3010", 0.0, 9800.0, "Owner capital contribution — Maria J. Bonthuys"]]');
  PERFORM pg_temp.je(co, '2026-11-27', 'Reimbursement of expense claims — M. Bonthuys (7 of 7)', 'RB-2026-07', '[["2010", 3500.0, 0.0, "Reimbursement — bank ref says ''consulting'' (mislabelled)"], ["1000", 0.0, 3500.0, "FNB App Payment To Consultingfees Nov26"]]');
  PERFORM pg_temp.je(co, '2026-11-27', 'Office refurbishment — labour (paid from company account)', 'REF-2026-11L', '[["5410", 5000.0, 0.0, "Refurbishment labour"], ["1000", 0.0, 5000.0, "FNB App Payment To Labour_Refurb"]]');
  PERFORM pg_temp.je(co, '2026-11-30', 'Expense claim — costs paid personally by M. Bonthuys (November 2026)', 'EC-2026-11', '[["5060", 396.66, 0.0, "2026-11-02 Kling AI — Card purchase Klingai.com"], ["5060", 176.5, 0.0, "2026-11-04 Suno — Suno Pro monthly (USD 10.00, ZAR est.)"], ["5060", 118.13, 0.0, "2026-11-16 ElevenLabs — Starter monthly US$6.90"], ["5060", 16.06, 0.0, "2026-11-16 Unity — Invoice INZ03365201 (USD 0.91, ZAR est.)"], ["5070", 218.0, 0.0, "2026-11-26 Domains.co.za — Hosting farmfurygames.com + fizzog.co.za (Dec)"], ["5060", 406.0, 0.0, "2026-11-30 Anthropic — Claude Pro monthly (USD 23.00, ZAR est.)"], ["2010", 0.0, 1331.35, "Expense claim November 2026 — M. Bonthuys"]]');
  PERFORM pg_temp.je(co, '2026-11-30', 'Bank service fees — November 2026', 'BF-2026-11', '[["5000", 83.0, 0.0, "Statement service fees"], ["1000", 0.0, 83.0, "Bank deduction"]]');
  PERFORM pg_temp.je(co, '2026-11-30', 'Month-end closing entry — November 2026 (IAS 1)', 'CLOSE-2026-11', '[["3100", 15224.65, 0.0, "Net loss November 2026"], ["5060", 0.0, 1113.35, "Close: Software, AI & Development Tools"], ["5070", 0.0, 218.0, "Close: Hosting & Domains"], ["5410", 0.0, 13810.3, "Close: Office Refurbishment"], ["5000", 0.0, 83.0, "Close: Bank Charges"]]');

  SELECT COALESCE(SUM(jl.debit),0) - COALESCE(SUM(jl.credit),0) INTO v_bank
  FROM journal_lines jl JOIN journal_entries je ON je.id = jl.entry_id JOIN accounts a ON a.id = jl.account_id
  WHERE je.entity_id = co AND a.code = '1000' AND je.entry_date <= '2026-11-30';
  IF v_bank <> 43165.96 THEN
    RAISE EXCEPTION 'Bank does not reconcile: ledger R% vs FNB R43,165.96 — rolled back', v_bank;
  END IF;
  RAISE NOTICE '✓ Bank reconciles to FNB 30 Nov 2026: R43,165.96 (50 entries posted)';
END $$;
