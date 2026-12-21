-- Kartla otomatik yenilenen abonelik (iyzico)

create table if not exists subscriptions (
  company_id uuid primary key references companies(id) on delete cascade,
  provider text not null default 'iyzico',
  plan text,                    -- monthly | yearly
  status text,                  -- ACTIVE | PENDING | UNPAID | CANCELED | EXPIRED | UPGRADED
  sub_ref text unique,          -- iyzico abonelik referansı
  customer_ref text,
  pricing_ref text,
  period_end timestamptz,
  last_error text,
  updated_at timestamptz not null default now()
);
alter table subscriptions enable row level security;
revoke all on subscriptions from anon, authenticated;
grant select on subscriptions to authenticated;
grant all on subscriptions to service_role;
drop policy if exists subs_read on subscriptions;
create policy subs_read on subscriptions for select to authenticated using (company_id = my_company_id());

-- Ödeme kayıtlarında iyzico sipariş referansı (aynı ödeme iki kez yazılmasın)
alter table payments add column if not exists ext_ref text;
create unique index if not exists payments_ext_ref on payments(ext_ref) where ext_ref is not null;

-- Firma alanlarını koruyan tetikleyici: abonelik işlemi (td.allow_billing) süreyi uzatabilir
create or replace function protect_company_fields() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if is_platform_admin() or current_setting('td.allow_username', true) = '1' or current_setting('td.allow_billing', true) = '1' then
    return new;
  end if;
  new.plan := old.plan; new.status := old.status;
  new.trial_ends_at := old.trial_ends_at; new.paid_until := old.paid_until;
  new.username := old.username;
  return new;
end $$;

-- iyzico'dan doğrulanan bilgiyi uygular (yalnızca sunucu fonksiyonu çağırır)
create or replace function sub_apply(
  p_company uuid, p_plan text, p_status text, p_sub_ref text, p_customer_ref text, p_pricing_ref text,
  p_period_end timestamptz, p_order_ref text, p_amount numeric, p_error text
) returns jsonb language plpgsql security definer set search_path = public as $$
declare c companies%rowtype; bonus interval := interval '0'; newend timestamptz;
begin
  select * into c from companies where id = p_company for update;
  if not found then raise exception 'company not found'; end if;

  insert into subscriptions(company_id, plan, status, sub_ref, customer_ref, pricing_ref, period_end, last_error, updated_at)
  values (p_company, p_plan, p_status, p_sub_ref, p_customer_ref, p_pricing_ref, p_period_end, p_error, now())
  on conflict (company_id) do update set
    plan = coalesce(excluded.plan, subscriptions.plan), status = coalesce(excluded.status, subscriptions.status),
    sub_ref = coalesce(excluded.sub_ref, subscriptions.sub_ref), customer_ref = coalesce(excluded.customer_ref, subscriptions.customer_ref),
    pricing_ref = coalesce(excluded.pricing_ref, subscriptions.pricing_ref),
    period_end = greatest(coalesce(excluded.period_end, subscriptions.period_end), subscriptions.period_end),
    last_error = excluded.last_error, updated_at = now();

  -- başarılı ödeme: süreyi uzat (aynı sipariş iki kez sayılmaz)
  if p_status = 'ACTIVE' and p_period_end is not null and p_plan in ('monthly','yearly') then
    if p_order_ref is not null and exists (select 1 from payments where ext_ref = p_order_ref) then
      return jsonb_build_object('ok', true, 'dup', true);
    end if;
    -- deneme süresi içinde abone olan, kalan deneme günlerini kaybetmez (ilk ödeme)
    if c.plan = 'trial' and c.trial_ends_at > now() then bonus := c.trial_ends_at - now(); end if;
    newend := greatest(coalesce(c.paid_until, now()), p_period_end + bonus);
    perform set_config('td.allow_billing', '1', true);
    update companies set plan = p_plan, paid_until = newend, status = 'active' where id = p_company;
    perform set_config('td.allow_billing', '0', true);
    insert into payments(company_id, amount, currency, plan, months, period_start, period_end, note, ext_ref)
    values (p_company, coalesce(p_amount,0), 'TRY', p_plan, case when p_plan = 'yearly' then 12 else 1 end,
            now(), newend, 'iyzico abonelik', p_order_ref);
    return jsonb_build_object('ok', true, 'paid_until', newend);
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function sub_apply(uuid,text,text,text,text,text,timestamptz,text,numeric,text) from public, anon, authenticated;
grant execute on function sub_apply(uuid,text,text,text,text,text,timestamptz,text,numeric,text) to service_role;

-- iyzico plan referansları (kurulumda doldurulur)
insert into platform_settings(key, value) values ('iyzico_product',''),('iyzico_plan_monthly',''),('iyzico_plan_yearly','')
on conflict (key) do nothing;

select 'ok' as durum;
