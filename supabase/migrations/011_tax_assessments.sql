-- ============================================================
-- 011 — SARS assessments (ITR14) per entity per tax year
-- Run in Supabase SQL Editor. Safe to re-run.
-- Used for the IRP6 "basic amount" (latest preceding assessment).
-- Locked like every other table since 009: RLS on, no policies.
-- ============================================================

CREATE TABLE IF NOT EXISTS tax_assessments (
  id                       UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  entity_id                UUID NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  tax_year                 INTEGER NOT NULL,              -- 2027 = 1 Mar 2026 – 28 Feb 2027
  assessed_taxable_income  DECIMAL(15,2) NOT NULL,        -- negative = assessed loss
  normal_tax               DECIMAL(15,2),
  assessment_date          DATE NOT NULL,                 -- date SARS issued the assessment
  reference                TEXT,
  notes                    TEXT,
  created_at               TIMESTAMPTZ DEFAULT now(),
  UNIQUE (entity_id, tax_year)
);

ALTER TABLE tax_assessments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON tax_assessments FROM anon, authenticated;

-- provisional_tax: one row per entity/year/period is already enforced by
-- UNIQUE(entity_id, tax_year, period) from migration 003; the app creates rows on demand.
