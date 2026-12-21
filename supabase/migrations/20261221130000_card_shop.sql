-- ============================================================================
-- Card shop (central project): Velox sells NFC cards online.
--
-- Buyers sign in, choose cards and give a delivery address. They pay by UPI to
-- the shop's UPI ID and then enter the 12-digit UPI reference (UTR) from their
-- payment app. Velox staff check the payment in their bank app and move the
-- order on: paid, shipped, delivered (or cancelled). Prices and totals are worked
-- out on the server from this table, never taken from the browser.
-- ============================================================================

create sequence if not exists public.shop_order_seq start with 1001;

create table if not exists public.shop_settings (
  id boolean primary key default true check (id),
  is_open boolean not null default false,
  upi_id text check (upi_id is null or upi_id ~ '^[A-Za-z0-9._-]{2,64}@[A-Za-z][A-Za-z0-9.-]{1,63}$'),
  payee_name text check (payee_name is null or char_length(payee_name) between 2 and 60),
  delivery_fee numeric(10, 2) not null default 0 check (delivery_fee between 0 and 10000),
  delivery_note text check (delivery_note is null or char_length(delivery_note) <= 300),
  updated_at timestamptz not null default now()
);

insert into public.shop_settings (id) values (true) on conflict (id) do nothing;

create table if not exists public.shop_products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  description text check (description is null or char_length(description) <= 600),
  price numeric(10, 2) not null check (price > 0 and price <= 100000),
  image_url text check (image_url is null or image_url ~ '^https?://'),
  is_active boolean not null default true,
  sort_order integer not null default 0 check (sort_order between -1000 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_shop_products_active on public.shop_products (is_active, sort_order, created_at);

create table if not exists public.shop_orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique default ('VC-' || nextval('public.shop_order_seq')::text),
  user_id uuid references auth.users (id) on delete set null,
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 20),
  subtotal numeric(10, 2) not null check (subtotal > 0),
  delivery_fee numeric(10, 2) not null default 0 check (delivery_fee >= 0),
  total numeric(10, 2) not null check (total > 0 and total = subtotal + delivery_fee),
  status text not null default 'awaiting_payment'
    check (status in ('awaiting_payment', 'payment_submitted', 'paid', 'shipped', 'delivered', 'cancelled')),
  -- The UPI ID and name shown to the buyer when they ordered.
  upi_id text not null,
  payee_name text not null,
  contact_name text not null check (char_length(contact_name) between 2 and 80),
  contact_phone text not null check (contact_phone ~ '^[0-9+() -]{8,20}$'),
  contact_email text check (contact_email is null or char_length(contact_email) <= 254),
  ship_line1 text not null check (char_length(ship_line1) between 3 and 120),
  ship_line2 text check (ship_line2 is null or char_length(ship_line2) <= 120),
  ship_city text not null check (char_length(ship_city) between 2 and 60),
  ship_state text not null check (char_length(ship_state) between 2 and 60),
  ship_pincode text not null check (ship_pincode ~ '^[1-9][0-9]{5}$'),
  customer_note text check (customer_note is null or char_length(customer_note) <= 300),
  payment_reference text check (payment_reference is null or payment_reference ~ '^[0-9]{12}$'),
  tracking_note text check (tracking_note is null or char_length(tracking_note) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  payment_submitted_at timestamptz,
  paid_at timestamptz,
  shipped_at timestamptz,
  delivered_at timestamptz,
  cancelled_at timestamptz
);

create index if not exists idx_shop_orders_user on public.shop_orders (user_id, created_at desc);
create index if not exists idx_shop_orders_status on public.shop_orders (status, created_at desc);
-- One UPI payment can only pay for one order.
create unique index if not exists idx_shop_orders_payment_reference
  on public.shop_orders (payment_reference) where payment_reference is not null;

drop trigger if exists shop_settings_updated_at on public.shop_settings;
create trigger shop_settings_updated_at before update on public.shop_settings
  for each row execute function public.set_updated_at();
drop trigger if exists shop_products_updated_at on public.shop_products;
create trigger shop_products_updated_at before update on public.shop_products
  for each row execute function public.set_updated_at();
drop trigger if exists shop_orders_updated_at on public.shop_orders;
create trigger shop_orders_updated_at before update on public.shop_orders
  for each row execute function public.set_updated_at();

alter table public.shop_settings enable row level security;
alter table public.shop_products enable row level security;
alter table public.shop_orders enable row level security;
revoke all on public.shop_settings, public.shop_products, public.shop_orders from anon, authenticated;
grant all on public.shop_settings, public.shop_products, public.shop_orders to service_role;
revoke all on sequence public.shop_order_seq from anon, authenticated;
grant usage, select on sequence public.shop_order_seq to service_role;

notify pgrst, 'reload schema';
