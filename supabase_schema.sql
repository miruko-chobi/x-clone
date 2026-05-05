-- posts テーブル作成
create table public.posts (
  id          uuid default gen_random_uuid() primary key,
  user_id     uuid references auth.users(id) on delete cascade not null,
  user_email  text not null,
  content     text not null check (char_length(content) <= 280),
  created_at  timestamptz default now() not null
);

-- インデックス（新着順取得を高速化）
create index posts_created_at_idx on public.posts (created_at desc);

-- RLS 有効化
alter table public.posts enable row level security;

-- 誰でも読める
create policy "posts_select_all"
  on public.posts for select
  using (true);

-- ログイン済みユーザーのみ投稿可能
create policy "posts_insert_authenticated"
  on public.posts for insert
  to authenticated
  with check (auth.uid() = user_id);

-- 自分の投稿のみ削除可能
create policy "posts_delete_own"
  on public.posts for delete
  to authenticated
  using (auth.uid() = user_id);

-- Realtime 有効化
alter publication supabase_realtime add table public.posts;
