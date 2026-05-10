create extension if not exists pgcrypto;

create type payment_status as enum ('Unpaid', 'Paid', 'Payment Verification Pending');
create type order_status as enum ('Pending', 'Printing', 'Ready for Pickup', 'Completed');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  role text not null default 'customer' check (role in ('customer', 'admin')),
  created_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null,
  contact_number text not null,
  file_name text not null,
  file_type text not null check (file_type in ('JPG', 'PNG', 'PDF', 'DOCX')),
  file_path text not null,
  proof_path text,
  color_mode text not null check (color_mode in ('Black and white', 'Colored')),
  paper_size text not null check (paper_size in ('Short bond', 'Long bond')),
  pages integer not null default 1 check (pages > 0),
  copies integer not null default 1 check (copies > 0),
  special_instructions text,
  payment_method text not null,
  payment_status payment_status not null default 'Unpaid',
  order_status order_status not null default 'Pending',
  estimated_cost numeric(10,2) not null default 0,
  reference_number text not null unique,
  auto_delete_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index orders_created_at_idx on public.orders (created_at desc);
create index orders_reference_number_idx on public.orders (reference_number);
create index orders_file_type_idx on public.orders (file_type);
create index orders_payment_status_idx on public.orders (payment_status);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger orders_touch_updated_at
before update on public.orders
for each row execute function public.touch_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

create or replace function public.get_order_status(lookup_reference text)
returns table (
  reference_number text,
  order_status order_status,
  payment_status payment_status,
  estimated_cost numeric,
  created_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select o.reference_number, o.order_status, o.payment_status, o.estimated_cost, o.created_at
  from public.orders o
  where o.reference_number = lookup_reference
  limit 1;
$$;

alter table public.profiles enable row level security;
alter table public.orders enable row level security;

create policy "Users can read their own profile"
on public.profiles for select
to authenticated
using (id = auth.uid());

create policy "Admins can read profiles"
on public.profiles for select
to authenticated
using (public.is_admin());

create policy "Admins can update profiles"
on public.profiles for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy "Public can create print orders"
on public.orders for insert
to anon, authenticated
with check (true);

create policy "Admins can read all orders"
on public.orders for select
to authenticated
using (public.is_admin());

create policy "Admins can update all orders"
on public.orders for update
to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy "Admins can delete completed orders"
on public.orders for delete
to authenticated
using (public.is_admin() and order_status = 'Completed');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'print-files',
  'print-files',
  false,
  52428800,
  array[
    'image/jpeg',
    'image/png',
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do update set
  public = false,
  file_size_limit = 52428800,
  allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'payment-proofs',
  'payment-proofs',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'application/pdf']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 10485760,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Public can upload print files"
on storage.objects for insert
to anon, authenticated
with check (bucket_id = 'print-files');

create policy "Public can upload payment proofs"
on storage.objects for insert
to anon, authenticated
with check (bucket_id = 'payment-proofs');

create policy "Admins can read print files"
on storage.objects for select
to authenticated
using (bucket_id = 'print-files' and public.is_admin());

create policy "Admins can read payment proofs"
on storage.objects for select
to authenticated
using (bucket_id = 'payment-proofs' and public.is_admin());

create policy "Admins can delete stored files"
on storage.objects for delete
to authenticated
using (bucket_id in ('print-files', 'payment-proofs') and public.is_admin());
