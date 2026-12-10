-- Each user's own books. Row-level security keeps every library private to its owner.
create table public.books (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  isbn text,
  title text not null,
  author text not null default '',
  pages integer check (pages > 0),
  format text not null default 'paperback' check (format in ('hardcover', 'cloth', 'paperback', 'mass-market')),
  genre text not null default 'Unsorted',
  spine_color text,
  cover_url text,
  status text not null default 'unread' check (status in ('unread', 'reading', 'read')),
  notes text,
  shelf_slot integer,          -- manual placement from Arrange mode; null = automatic
  shelf_position real,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index books_user_id_idx on public.books (user_id);

alter table public.books enable row level security;

create policy "Users read their own books" on public.books
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users add their own books" on public.books
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users update their own books" on public.books
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users delete their own books" on public.books
  for delete to authenticated using ((select auth.uid()) = user_id);
