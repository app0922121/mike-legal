-- Migration date: 2026-12-16

-- Human review of tabular cells: a reviewer can mark a cell verified (which
-- also protects it from being cleared or regenerated) or flagged, replace the
-- model's answer with their own text, and comment. The current state lives in
-- tabular_cell_reviews, one row per cell; every change is appended to
-- tabular_cell_review_events, which is never updated.
--
-- Kept apart from tabular_cells so the generation pipeline, its cache
-- revisions and its leases do not need to know about review state.

create table if not exists public.tabular_cell_reviews (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.tabular_reviews(id) on delete cascade,
  row_id uuid not null references public.tabular_review_rows(id) on delete cascade,
  column_index integer not null,
  state text not null default 'unreviewed'
    check (state in ('unreviewed', 'verified', 'flagged')),
  manual_content text,
  note text,
  prompt_snapshot text,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (review_id, row_id, column_index)
);

create index if not exists tabular_cell_reviews_row_idx
  on public.tabular_cell_reviews(row_id);

create table if not exists public.tabular_cell_review_events (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.tabular_reviews(id) on delete cascade,
  row_id uuid not null references public.tabular_review_rows(id) on delete cascade,
  column_index integer not null,
  action text not null
    check (action in ('verify', 'unverify', 'flag', 'edit', 'comment')),
  from_state text,
  to_state text,
  note text,
  content text,
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists tabular_cell_review_events_cell_idx
  on public.tabular_cell_review_events(review_id, row_id, column_index, created_at);
create index if not exists tabular_cell_review_events_row_idx
  on public.tabular_cell_review_events(row_id);

alter table public.tabular_cell_reviews enable row level security;
alter table public.tabular_cell_review_events enable row level security;
revoke all on public.tabular_cell_reviews from anon, authenticated;
revoke all on public.tabular_cell_review_events from anon, authenticated;
