"""Single source of truth for tenbucks-mobile books 13 Mar – 30 Nov 2026.
Emits Accounts/post-restated-mar-nov-2026.sql and Accounts/Month-End-Close-*-2026.html.
Usage: python -I gen_books.py <repo_root>
"""
import csv, os, re, sys, json
from decimal import Decimal as D
from collections import defaultdict, OrderedDict

ROOT = sys.argv[1]
ACC = os.path.join(ROOT, "Accounts")

ACCOUNTS = OrderedDict([
    ("1000", "Bank — Current Account"), ("1110", "Due from M. Bonthuys (over-reimbursed)"),
    ("2010", "Expense Claims Payable — M. Bonthuys"),
    ("3000", "Share Capital"), ("3010", "Owner Capital Contributions"), ("3100", "Retained Earnings"),
    ("5000", "Bank Charges"), ("5050", "Advertising & Marketing"),
    ("5060", "Software, AI & Development Tools"), ("5070", "Hosting & Domains"),
    ("5080", "Developer Accounts & App Store Fees"), ("5090", "Company Formation Costs"),
    ("5410", "Office Refurbishment"),
])
NEW_ACCOUNTS = [  # code, name, type, category, normal balance
    ("1110", ACCOUNTS["1110"], "asset", "Receivables", "debit"),
    ("2010", ACCOUNTS["2010"], "liability", "Payables", "credit"),
    ("3010", ACCOUNTS["3010"], "equity", "Capital", "credit"),
    ("5050", ACCOUNTS["5050"], "expense", "Marketing", "debit"),
    ("5060", ACCOUNTS["5060"], "expense", "Operating", "debit"),
    ("5070", ACCOUNTS["5070"], "expense", "Operating", "debit"),
    ("5080", ACCOUNTS["5080"], "expense", "Operating", "debit"),
    ("5090", ACCOUNTS["5090"], "expense", "Admin", "debit"),
    ("5410", ACCOUNTS["5410"], "expense", "Admin", "debit"),
]
EXPENSE_CODES = ["5000", "5050", "5060", "5070", "5080", "5090", "5410"]

def cat(supplier):
    s = supplier.lower()
    if s.startswith(("apple", "google play")): return "5080"
    if s.startswith(("domains", "hetzner")): return "5070"
    if s.startswith("cipc"): return "5090"
    if s.startswith(("brian", "ctm")): return "5410"
    return "5060"  # Anthropic, Expo, Replicate, HeyGen, Kling, ElevenLabs

MONTHS = [("03", "March", 31), ("04", "April", 30), ("05", "May", 31), ("06", "June", 30),
          ("07", "July", 31), ("08", "August", 31), ("09", "September", 30), ("10", "October", 31),
          ("11", "November", 30)]
FNB = {  # statement no, period, opening, closing
    "03": (1, "13 March – 31 March 2026", D("0"), D("20.61")),
    "04": (2, "31 March – 30 April 2026", D("20.61"), D("14771.61")),
    "05": (3, "30 April – 31 May 2026", D("14771.61"), D("25817.61")),
    "06": (4, "31 May – 30 June 2026", D("25817.61"), D("35568.61")),
    "07": (5, "30 June – 31 July 2026", D("35568.61"), D("37270.66")),
    "08": (6, "31 July – 31 August 2026", D("37270.66"), D("43514.36")),
    "09": (7, "31 August – 30 September 2026", D("43514.36"), D("49760.36")),
    "10": (8, "30 September – 31 October 2026", D("49760.36"), D("50759.26")),
    "11": (9, "31 October – 30 November 2026", D("50759.26"), D("43165.96")),
}
LAST_DAY = "2026-11-30"

# ── Journal entries: (date, ref, description, [(code, dr, cr, line desc)]) ────
E = []
def je(date, ref, desc, lines): E.append((date, ref, desc, [(c, D(str(d)), D(str(k)), t) for c, d, k, t in lines]))
def bank_in(date, ref, desc, amt, narr, code="3010", cdesc="Owner capital contribution — Maria J. Bonthuys"):
    je(date, ref, desc, [("1000", amt, 0, narr), (code, 0, amt, cdesc)])

# Equity
je("2026-03-31", "DEP-2026-001", "Bank account opening deposit — Maria J. Bonthuys",
   [("1000", 50, 0, "FNB App Transfer From Marie"), ("3000", 0, 50, "Share capital — opening deposit")])
je("2026-04-02", "EQ-2026-01", "Owner capital contribution 1 — R9,800 (Maria J. Bonthuys)",
   [("1000", 5000, 0, "Deposit R5,000 (bank narrative mislabelled)"), ("1000", 4800, 0, "Deposit R4,800 (bank narrative mislabelled)"),
    ("3010", 0, 9800, "Owner capital contribution — Maria J. Bonthuys")])
bank_in("2026-04-25", "EQ-2026-02A", "Owner capital contribution 2 — part 1 of 2", 5000, "Deposit R5,000 (bank narrative mislabelled)")
bank_in("2026-05-13", "EQ-2026-02B", "Owner capital contribution 2 — part 2 of 2", 4800, "Deposit R4,800 (bank narrative mislabelled)")
bank_in("2026-05-23", "EQ-2026-03A", "Owner capital contribution 3 — part 1 of 2", 5000, "Deposit R5,000 (bank narrative mislabelled)")
bank_in("2026-05-25", "EQ-2026-03B", "Owner capital contribution 3 — part 2 of 2", 4800, "Deposit R4,800 (bank narrative mislabelled)")
for d, n, narr in [("2026-06-25", 4, "Deposit R9,800 (bank narrative mislabelled)"), ("2026-07-25", 5, "Deposit R9,800 (bank narrative mislabelled)"),
                   ("2026-08-25", 6, "Deposit R9,800 (bank narrative mislabelled)"), ("2026-09-25", 7, "FNB App Payment From Equity"),
                   ("2026-10-26", 8, "FNB OB Pmt Equity"), ("2026-11-25", 9, "FNB App Payment From Equity")]:
    bank_in(d, f"EQ-2026-{n:02d}", f"Owner capital contribution {n} — R9,800 (Maria J. Bonthuys)", 9800, narr)

# Expense claims (paid personally by M. Bonthuys on the company's behalf)
claims = list(csv.DictReader(open(os.path.join(ROOT, "statements", "marius-expense-claims-draft.csv"), encoding="utf8")))
by_month = defaultdict(list)
for c in claims:
    key = "03" if c["period"] == "pre-incorporation" else c["period"][5:7]
    by_month[key].append(c)
for key, name, last in MONTHS:
    items = by_month.get(key, [])
    if not items: continue
    lines = []
    for c in items:
        pre = " [pre-incorporation, s11A]" if c["period"] == "pre-incorporation" else ""
        est = " (USD %s, ZAR est.)" % c["amount"] if c["currency"] == "USD" else ""
        lines.append((cat(c["supplier"]), D(c["zar"]), D(0), f"{c['date']} {c['supplier']} — {c['description']}{est}{pre}"))
    total = sum(l[1] for l in lines)
    lines.append(("2010", D(0), total, f"Expense claim {name} 2026 — M. Bonthuys"))
    E.append((f"2026-{key}-{last}", f"EC-2026-{key}", f"Expense claim — costs paid personally by M. Bonthuys ({name} 2026)", lines))

# Reimbursements of expense claims (R3,500 payments)
REIMB = [("2026-05-28", 1, "FNB App Payment To Consultingfees May26"), ("2026-07-02", 2, "FNB App Payment To Consulting June26"),
                   ("2026-07-27", 3, "FNB App Payment To Consulting July26"), ("2026-08-28", 4, "FNB App Payment To Consultingfees July"),
                   ("2026-09-28", 5, "FNB App Payment To Consultingfees Sep26"), ("2026-10-27", 6, "FNB App Payment To Consultingfees Oct26"),
         ("2026-11-27", 7, "FNB App Payment To Consultingfees Nov26")]
for d, n, narr in REIMB:
    je(d, f"RB-2026-{n:02d}", f"Reimbursement of expense claims — M. Bonthuys ({n} of {len(REIMB)})",
       [("2010", 3500, 0, "Reimbursement — bank ref says 'consulting' (mislabelled)"), ("1000", 0, 3500, narr)])

# Company-card and bank items (FNB statement)
je("2026-07-28", "ADV-2026-07", "Facebook advertising — July 2026 (card 5585)",
   [("5050", v, 0, t) for v, t in [(37.95, "Facebk *Vlrqu 01 Jul"), (37.95, "Facebk *Esulp 02 Jul"), (37.95, "Facebk *2U2Bw 02 Jul"),
    (66.70, "Facebk *Mtm5F 04 Jul"), (74.75, "Facebk *Y95Sz 05 Jul"), (71.30, "Facebk *Tmkyl 06 Jul"), (86.25, "Facebk *Jltkl 15 Jul"),
    (86.25, "Facebk *Vb96M 16 Jul"), (181.70, "Facebk *Nj4E 18 Jul"), (200.10, "Facebk *Zfqk 21 Jul"), (92.02, "Facebk *Khrzf 26 Jul")]]
   + [("1000", 0, 972.92, "Card purchases — Facebook ads")])
je("2026-10-21", "REF-2026-10", "Office refurbishment — materials (company card 5585)",
   [("5410", 2636.00, 0, "Builders Warehouse Erasmus Park — 16 Oct"), ("5410", 393.00, 0, "Builders Warehouse Erasmus Park — 17 Oct"),
    ("5410", 897.00, 0, "Leroy Merlin Fourways — 16 Oct"), ("5410", 1305.10, 0, "Chamberlain Waterkloof — 17 Oct"),
    ("1000", 0, 5231.10, "Card purchases — office refurbishment")])
je("2026-11-17", "REF-2026-11", "Office refurbishment — materials (company card 5585)",
   [("5410", 4404.20, 0, "Builders Warehouse Erasmus Park — 01 Nov"), ("5410", 652.00, 0, "Builders Warehouse Erasmus Park — 04 Nov"),
    ("5410", 952.90, 0, "F H Chamberlain — 06 Nov"), ("5410", 363.20, 0, "Builders Warehouse Erasmus Park — 10 Nov"),
    ("5410", 536.00, 0, "Builders Warehouse Erasmus Park — 14 Nov"), ("5410", 1902.00, 0, "CTM Menlyn — 14 Nov"),
    ("1000", 0, 8810.30, "Card purchases — office refurbishment")])
je("2026-11-27", "REF-2026-11L", "Office refurbishment — labour (paid from company account)",
   [("5410", 5000.00, 0, "Refurbishment labour"), ("1000", 0, 5000.00, "FNB App Payment To Labour_Refurb")])
for key, name, last in MONTHS:
    fee = {"03": 29.39, "04": 49, "05": 54, "06": 49, "07": 125.03, "08": 56.30, "09": 54, "10": 70, "11": 83}[key]
    je(f"2026-{key}-{last}", f"BF-2026-{key}", f"Bank service fees — {name} 2026", [("5000", fee, 0, "Statement service fees"), ("1000", 0, fee, "Bank deduction")])

# Month-end closes + optional reclass of over-reimbursement
def bal(code, upto):
    return sum(d - k for date, _, _, L in E if date <= upto for c, d, k, _ in L if c == code)
month_pl = {}
for key, name, last in MONTHS:
    end = f"2026-{key}-{last}"
    start = f"2026-{key}-01"
    exp = OrderedDict()
    for date, ref, _, L in E:
        if start <= date <= end and not ref.startswith("CLOSE"):
            for c, d, k, _ in L:
                if c in EXPENSE_CODES: exp[c] = exp.get(c, D(0)) + d - k
    exp = OrderedDict((c, v) for c, v in exp.items() if v)
    total = sum(exp.values())
    month_pl[key] = exp
    E.append((end, f"CLOSE-2026-{key}", f"Month-end closing entry — {name} 2026 (IAS 1)",
              [("3100", total, D(0), f"Net loss {name} 2026")] + [(c, D(0), v, f"Close: {ACCOUNTS[c]}") for c, v in exp.items()]))

# Sort entries by date then a stable order (closes last within a day)
E.sort(key=lambda e: (e[0], e[1].startswith("CLOSE")))

# ── Checks ────────────────────────────────────────────────────────────────
for date, ref, _, L in E:
    assert sum(l[1] for l in L) == sum(l[2] for l in L), ref
for key, name, last in MONTHS:
    end = f"2026-{key}-{last}"
    assert bal("1000", end) == FNB[key][3], (name, bal("1000", end), FNB[key][3])
    assert sum(bal(c, end) for c in EXPENSE_CODES) == 0, name
    assert sum(bal(c, end) for c in ACCOUNTS) == 0, name  # trial balance

# ── SQL ───────────────────────────────────────────────────────────────────
def q(s): return s.replace("'", "''")
sql = [open(os.path.join(os.path.dirname(__file__), "sql_header.sql"), encoding="utf8").read()]
sql.append("""DO $$
DECLARE co uuid; v_deleted int; v_bank numeric;
BEGIN
  SELECT id INTO co FROM entities WHERE name = 'tenbucks-mobile (Pty) Ltd';
  IF co IS NULL THEN RAISE EXCEPTION 'Entity tenbucks-mobile (Pty) Ltd not found'; END IF;

  DELETE FROM journal_entries WHERE entity_id = co AND entry_date BETWEEN '2026-03-01' AND '%s';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RAISE NOTICE 'Removed % existing journal entries (Mar–Nov 2026)', v_deleted;

  INSERT INTO accounts (entity_id, code, name, type, category, normal_balance)
  SELECT co, x.code, x.name, x.type, x.category, x.nb FROM (VALUES""")
sql.append(",\n".join(f"    ('{c}', '{q(n)}', '{t}', '{g}', '{nb}')" for c, n, t, g, nb in NEW_ACCOUNTS))
sql.append("""  ) AS x(code, name, type, category, nb)
  WHERE NOT EXISTS (SELECT 1 FROM accounts a WHERE a.entity_id = co AND a.code = x.code);
""")
sql[1] = sql[1].replace("%s", LAST_DAY)
cur = None
for date, ref, desc, L in E:
    if date[:7] != cur:
        cur = date[:7]; sql.append(f"\n  -- ══ {cur} ══")
    arr = json.dumps([[c, float(d), float(k), t] for c, d, k, t in L], ensure_ascii=False)
    sql.append(f"  PERFORM pg_temp.je(co, '{date}', '{q(desc)}', '{ref}', '{q(arr)}');")
sql.append("""
  SELECT COALESCE(SUM(jl.debit),0) - COALESCE(SUM(jl.credit),0) INTO v_bank
  FROM journal_lines jl JOIN journal_entries je ON je.id = jl.entry_id JOIN accounts a ON a.id = jl.account_id
  WHERE je.entity_id = co AND a.code = '1000' AND je.entry_date <= '@LAST';
  IF v_bank <> @BANK THEN
    RAISE EXCEPTION 'Bank does not reconcile: ledger R% vs FNB R@FBANK — rolled back', v_bank;
  END IF;
  RAISE NOTICE '✓ Bank reconciles to FNB 30 Nov 2026: R@FBANK (%s entries posted)';
END $$;
""".replace("%s entries", f"{len(E)} entries").replace("@LAST", LAST_DAY)
   .replace("@FBANK", f"{FNB[MONTHS[-1][0]][3]:,.2f}").replace("@BANK", str(FNB[MONTHS[-1][0]][3])))
open(os.path.join(ACC, "post-restated-mar-nov-2026.sql"), "w", encoding="utf8", newline="\n").write("\n".join(sql))

# ── HTML month-end closes ─────────────────────────────────────────────────
style = re.search(r"<style>(.*?)</style>", open(os.path.join(ACC, "Month-End-Close-May-2026.html"), encoding="utf8").read(), re.S).group(1)
def f(x): return f"{x:,.2f}"
def neg(x): return f"({f(x)})"
ytd = []
for key, name, last in MONTHS:
    end = f"2026-{key}-{last}"; start = f"2026-{key}-01"
    no, period, opening, closing = FNB[key]
    restated = True
    exp = month_pl[key]; total = sum(exp.values())
    month_entries = [e for e in E if start <= e[0] <= end]
    eq_lines = [(e[0], e[2], e[1], sum(l[2] for l in e[3] if l[0] in ("3000", "3010"))) for e in month_entries
                if any(l[0] in ("3000", "3010") for l in e[3])]
    eq_in = sum(x[3] for x in eq_lines)
    claim = next((e for e in month_entries if e[1].startswith("EC-")), None)
    reimb = [e for e in month_entries if e[1].startswith("RB-")]
    reimb_total = sum(l[1] for e in reimb for l in e[3] if l[0] == "2010")
    claim_total = sum(l[2] for l in claim[3] if l[0] == "2010") if claim else D(0)
    ytd.append((name, eq_in, total))
    # balance sheet
    share, contrib = -bal("3000", end), -bal("3010", end)
    re_bal = bal("3100", end)  # debit = accumulated loss
    claims_bal = -bal("2010", end)  # credit = owed to Marius
    bank = bal("1000", end)
    liab_row = (f'<tr><td colspan="2">Expense claims payable — M. Bonthuys</td><td>{f(claims_bal)}</td></tr>' if claims_bal > 0 else
                '<tr><td colspan="2">Liabilities</td><td>—</td></tr>')
    asset_extra = (f'<tr><td colspan="2">Due from M. Bonthuys — reimbursed ahead of claims <span style="color:#92400e;font-size:11px;">(pending Kling usage invoices)</span></td><td>{f(-claims_bal)}</td></tr>'
                   if claims_bal < 0 else "")
    total_assets = bank + (-claims_bal if claims_bal < 0 else 0)
    equity_total = share + contrib - re_bal
    assert total_assets == equity_total + max(claims_bal, D(0)), name

    exp_rows = "\n".join(f'<tr><td>{ACCOUNTS[c]}</td><td style="color:#888;font-size:12px;">{c}</td><td class="expense-val">{neg(v)}</td></tr>' for c, v in exp.items())
    close_rows = "\n".join(f'<tr><td>{c} {ACCOUNTS[c]}</td><td style="color:#888;font-size:11px;">Expense</td><td>—</td><td>{f(v)}</td></tr>' for c, v in exp.items())
    eq_html = "".join(f'<div class="s-row"><span>{d[8:]}/{d[5:7]} · {t} <span style="color:#888;font-size:11px;">{r}</span></span><span>R {f(a)}</span></div>' for d, t, r, a in eq_lines) \
        or '<div class="s-row"><span>No owner contributions this month</span><span>R 0.00</span></div>'
    claim_html = ""
    if claim:
        rows = "\n".join(f'<tr><td style="font-size:12px;">{t}</td><td style="color:#888;font-size:11px;">{c}</td><td>{f(d)}</td></tr>' for c, d, k, t in claim[3] if c != "2010")
        claim_html = f"""  <div class="section">
    <div class="section-title">Expense Claim {claim[1]} — company costs paid personally by M. Bonthuys</div>
    <table><thead><tr><th>Item</th><th>Account</th><th style="text-align:right">ZAR</th></tr></thead><tbody>
{rows}
<tr class="subtotal-row"><td colspan="2">Total claim (Cr 2010 Expense Claims Payable)</td><td>{f(claim_total)}</td></tr>
</tbody></table>
    <p style="font-size:11px;color:#888;margin-top:8px;">Supporting invoices and card notifications: bonti27 mailbox, label &ldquo;tenbucks&rdquo;. USD items at estimated R17.65/USD — replace with card-statement ZAR.</p>
  </div>
"""
    recon = [("Opening balance per FNB statement", f(opening))]
    if eq_in: recon.append(("Add: owner equity received", f(eq_in)))
    if reimb_total: recon.append(("Less: reimbursement of expense claims — M. Bonthuys", neg(reimb_total)))
    for c, v in exp.items():
        ref_bank = sum(l[2] for e in month_entries if e[1].startswith("REF-") for l in e[3] if l[0] == "1000")
        if c in ("5000", "5050") or (c == "5410" and ref_bank):
            amt = v if c != "5410" else ref_bank
            recon.append((f"Less: {ACCOUNTS[c].lower()}{' (paid from company account)' if c == '5410' else ''}", neg(amt)))
    recon_rows = "\n".join(f'<tr><td colspan="2">{a}</td><td>{b}</td></tr>' for a, b in recon)
    ytd_rows = "\n".join(f'<tr><td>{n} 2026</td><td class="num">{f(c)}</td><td class="num" style="color:#991b1b;">{f(x)}</td><td class="num loss">{neg(x)}</td></tr>' for n, c, x in ytd)
    ytd_c = sum(r[1] for r in ytd); ytd_x = sum(r[2] for r in ytd)
    pre_note = " Includes pre-incorporation costs (26 Feb – 11 Mar 2026) adopted by the company on incorporation (Companies Act s21; Income Tax Act s11A)." if key == "03" else ""
    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Month-End Close — {name} 2026 — tenbucks-mobile</title>
<style>{style}</style>
</head>
<body>
<div class="page">
  <div class="header">
    <div>
      <div class="company-name">tenbucks-mobile (Pty) Ltd</div>
      <div class="company-sub">Management Accounts — Internal Use Only</div>
      <div class="company-sub">FNB Gold Business 63201256533 · Statement {no} ({period})</div>
    </div>
    <div class="doc-label">
      <h1>Month-End Close <span class="badge">IFRS</span> <span class="badge restated">Restated</span></h1>
      <div class="period">{name} 2026</div>
      <div class="ref">Period ended {last} {name} 2026 &nbsp;·&nbsp; Ref: CLOSE-2026-{key}</div>
    </div>
  </div>

  <div class="restate-note"><strong>Restated 29 November 2026.</strong> R9,800 monthly payments are owner capital contributions by Maria J. Bonthuys (sole shareholder), not revenue.
  R3,500 payments to M. Bonthuys are reimbursements of company costs he paid personally (expense claims), not consulting fees.
  INV-2026-001/002/003 are cancelled.{pre_note}</div>

  <div class="section">
    <div class="section-title">Income Statement — Month ended {last} {name} 2026</div>
    <table>
      <thead><tr><th>Account</th><th>Code</th><th style="text-align:right">Amount (ZAR)</th></tr></thead>
      <tbody>
        <tr><td colspan="3" style="font-weight:600;color:#888;font-size:11px;padding-top:10px;">REVENUE</td></tr>
        <tr><td>Revenue</td><td style="color:#888;font-size:12px;">—</td><td>0.00</td></tr>
        <tr><td colspan="3" style="font-weight:600;color:#888;font-size:11px;padding-top:10px;">EXPENSES</td></tr>
{exp_rows}
        <tr class="subtotal-row"><td colspan="2">Total Expenses</td><td class="expense-val">{neg(total)}</td></tr>
        <tr class="total-row"><td colspan="2">Net Loss before tax</td><td class="loss">{neg(total)}</td></tr>
      </tbody>
    </table>
  </div>

{claim_html}  <div class="section">
    <div class="section-title">Equity Received — Statement of Changes in Equity (not income)</div>
    <div class="equity-box">{eq_html}<div class="s-row total"><span>Equity received this month</span><span>R {f(eq_in)}</span></div></div>
  </div>

  <div class="section">
    <div class="section-title">Closing Journal Entry — CLOSE-2026-{key}</div>
    <table class="closing-table">
      <thead><tr><th>Account</th><th>Type</th><th>Debit (ZAR)</th><th>Credit (ZAR)</th></tr></thead>
      <tbody>
        <tr><td>3100 Retained Earnings</td><td style="color:#888;font-size:11px;">Equity</td><td>{f(total)}</td><td>—</td></tr>
{close_rows}
        <tr style="font-weight:600;background:#f9f9f9;"><td colspan="2">Totals</td><td>{f(total)}</td><td>{f(total)}</td></tr>
      </tbody>
    </table>
  </div>

  <div class="section">
    <div class="section-title">Bank Reconciliation — FNB 63201256533</div>
    <table><tbody>
{recon_rows}
        <tr class="total-row"><td colspan="2">Closing balance per ledger (1000) = FNB statement</td><td>{f(bank)}</td></tr>
    </tbody></table>
  </div>

  <div class="section">
    <div class="section-title">Statement of Financial Position — {last} {name} 2026</div>
    <table><tbody>
        <tr><td colspan="3" style="font-weight:600;color:#888;font-size:11px;">ASSETS</td></tr>
        <tr><td colspan="2">Bank — Current Account</td><td>{f(bank)}</td></tr>
        {asset_extra}
        <tr class="subtotal-row"><td colspan="2">Total Assets</td><td>{f(total_assets)}</td></tr>
        <tr><td colspan="3" style="font-weight:600;color:#888;font-size:11px;padding-top:10px;">LIABILITIES</td></tr>
        {liab_row}
        <tr><td colspan="3" style="font-weight:600;color:#888;font-size:11px;padding-top:10px;">EQUITY</td></tr>
        <tr><td colspan="2">Share Capital</td><td>{f(share)}</td></tr>
        <tr><td colspan="2">Owner Capital Contributions — Maria J. Bonthuys</td><td>{f(contrib)}</td></tr>
        <tr><td colspan="2">Retained Earnings (accumulated loss)</td><td class="expense-val">{neg(re_bal)}</td></tr>
        <tr class="subtotal-row"><td colspan="2">Total Equity</td><td>{f(equity_total)}</td></tr>
        <tr class="total-row"><td colspan="2">Total Liabilities &amp; Equity</td><td>{f(equity_total + max(claims_bal, D(0)))}</td></tr>
    </tbody></table>
  </div>

  <div class="section">
    <div class="section-title">Monthly Breakdown — Tax Year to Date (1 March – {last} {name} 2026)</div>
    <table>
      <thead><tr><th>Month</th><th style="text-align:right">Equity received</th><th style="text-align:right">Expenses</th><th style="text-align:right">Net Loss</th></tr></thead>
      <tbody>
{ytd_rows}
        <tr class="total-row"><td>Year to date</td><td class="num">{f(ytd_c)}</td><td class="num" style="color:#991b1b;">{f(ytd_x)}</td><td class="num loss">{neg(ytd_x)}</td></tr>
      </tbody>
    </table>
  </div>

  <div class="ifrs-note">
    <strong>IFRS basis:</strong> No revenue recognised (IFRS 15). Owner payments recorded directly in equity (IAS 1.106, IAS 32).
    Costs paid personally by M. Bonthuys on the company's behalf are company expenses recognised when incurred, with a matching expense-claims liability; R3,500 transfers settle that liability.
    Closing entries per IAS 1.106(d). No current tax: assessed loss of R{f(ytd_x)} for the 2027 tax year to date (IAS 12). Not VAT-registered; costs VAT-inclusive.
  </div>

  <div class="sig-section">
    <div class="sig-block"><div class="sig-label">Prepared by</div><div class="sig-name">Marius Bonthuys</div><div class="sig-label" style="margin-top:4px;">Date: _______________</div></div>
    <div class="sig-block"><div class="sig-label">Reviewed &amp; Approved — Director</div><div class="sig-name">Maria J. Bonthuys</div><div class="sig-label" style="margin-top:4px;">Date: _______________</div></div>
  </div>
</div>
</body>
</html>
"""
    open(os.path.join(ACC, f"Month-End-Close-{name}-2026.html"), "w", encoding="utf8", newline="\n").write(html)
    print(f"{name:<10} expenses {f(total):>10}  equity {f(eq_in):>10}  claims {f(claim_total):>9}  reimb {f(reimb_total):>9}  bank {f(bank):>10}  2010 bal {f(claims_bal):>10}")
print(f"{len(E)} entries · YTD loss {f(sum(r[2] for r in ytd))}")
