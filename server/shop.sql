create table if not exists shop_customers (
  id uuid primary key,
  email text not null unique,
  password_hash text not null,
  profile jsonb not null,
  newsletter_requested_at timestamptz,
  newsletter_confirmed_at timestamptz,
  newsletter_token_hash text,
  newsletter_token_expires timestamptz
);

create table if not exists shop_sessions (
  token_hash text primary key,
  customer_id uuid not null references shop_customers(id) on delete cascade,
  expires_at timestamptz not null
);
create index if not exists shop_sessions_expiry on shop_sessions(expires_at);

create table if not exists shop_orders (
  id uuid primary key,
  customer_id uuid not null references shop_customers(id),
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  items jsonb not null,
  subtotal_cents int not null,
  total_cents int,
  checkout_attempt text unique,
  stripe_session text unique,
  stripe_invoice text
);
create index if not exists shop_orders_customer on shop_orders(customer_id, created_at desc);

create table if not exists shop_auth_limits (
  key text primary key,
  attempts int not null,
  expires_at timestamptz not null
);
