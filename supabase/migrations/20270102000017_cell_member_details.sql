-- ============================================================================
-- Oreyo Church Admin Hub - Migration 0017: Cell member details
-- Adds optional birthday, sex, category and occupation fields to cell member
-- records so cell leaders and the Super Administrator can keep fuller member
-- profiles. Existing records remain valid because every new column is nullable.
-- ============================================================================

alter table public.cell_members
  add column birthday date,
  add column sex text,
  add column category text,
  add column occupation text;

alter table public.cell_members
  add constraint cell_members_birthday_reasonable check (
    birthday is null or birthday >= date '1900-01-01'
  ),
  add constraint cell_members_sex_check check (
    sex is null or sex in ('male', 'female')
  ),
  add constraint cell_members_category_check check (
    category is null
    or category in ('children', 'teen', 'youth', 'adult')
  ),
  add constraint cell_members_occupation_length check (
    occupation is null or length(occupation) <= 120
  );
