-- Şoför ekranı: şoföre özel link, iş listesi, "yola çıktım / aldım / bıraktım"

alter table bookings add column if not exists trip_state text not null default '';      -- '' | onway | picked | dropped (geliş)
alter table bookings add column if not exists ret_trip_state text not null default '';  -- dönüş bacağı
alter table bookings add column if not exists trip_at timestamptz;
alter table bookings add column if not exists ret_trip_at timestamptz;

create table if not exists driver_links (
  token text primary key,
  company_id uuid not null references companies(id) on delete cascade,
  driver_name text not null,
  created_at timestamptz not null default now(),
  revoked boolean not null default false
);
create index if not exists driver_links_company on driver_links(company_id, driver_name);
alter table driver_links enable row level security;
revoke all on driver_links from anon, authenticated;
grant all on driver_links to service_role;

-- Firma: şoför linki al (varsa aynısı, p_new = true ise eskisini iptal edip yenisi)
create or replace function driver_link(p_name text, p_new boolean default false) returns text
language plpgsql security definer set search_path = public as $$
declare cid uuid := my_company_id(); t text;
begin
  if cid is null then raise exception 'Oturum yok'; end if;
  if coalesce(trim(p_name),'') = '' then raise exception 'Şoför adı gerekli'; end if;
  if p_new then update driver_links set revoked = true where company_id = cid and driver_name = trim(p_name); end if;
  select token into t from driver_links where company_id = cid and driver_name = trim(p_name) and not revoked order by created_at desc limit 1;
  if t is null then
    t := substr(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 1, 32);
    insert into driver_links(token, company_id, driver_name) values (t, cid, trim(p_name));
  end if;
  return t;
end $$;
revoke all on function driver_link(text, boolean) from public, anon;
grant execute on function driver_link(text, boolean) to authenticated;

-- Şoför: işlerini getir (dün → 3 gün sonrası)
create or replace function driver_jobs(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare l driver_links%rowtype; co companies%rowtype; res jsonb;
begin
  select * into l from driver_links where token = p_token and not revoked;
  if not found then raise exception 'Link geçersiz'; end if;
  select * into co from companies where id = l.company_id;
  select coalesce(jsonb_agg(j order by j->>'date', j->>'time'), '[]'::jsonb) into res from (
    select jsonb_build_object('id', b.id, 'leg', 'arr', 'date', b.date, 'time', to_char(b.time,'HH24:MI'), 'flight', b.flight,
      'name', trim(coalesce(b.first_name,'')||' '||coalesce(b.last_name,'')), 'phone', b.phone, 'lang', b.language,
      'adults', b.adults, 'children', b.children, 'infants', b.infants, 'baby_seat', b.baby_seat, 'booster', b.booster, 'luggage', b.luggage,
      'from', coalesce(nullif(b.from_place,''),'Havalimanı'), 'to', coalesce(nullif(trim(both ', ' from coalesce(b.hotel,'')||', '||coalesce(b.area,'')),''), nullif(b.to_place,''), '-'),
      'hotel', b.hotel, 'area', b.area, 'note', b.note, 'customer_note', b.customer_note, 'vehicle', b.vehicle, 'plate', b.plate,
      'collect', case when b.bill_to = 'customer' and not coalesce(b.received,false) and coalesce(b.receive_amount,0) > 0 then b.receive_amount end,
      'collect_cur', b.receive_cur, 'state', b.trip_state, 'status', b.status) j
    from bookings b
    where b.company_id = l.company_id and b.deleted_at is null and b.status <> 'cancelled' and b.driver_name = l.driver_name
      and b.date between current_date - 1 and current_date + 3
    union all
    select jsonb_build_object('id', b.id, 'leg', 'ret', 'date', b.return_date, 'time', to_char(b.return_time,'HH24:MI'), 'flight', b.return_flight,
      'name', trim(coalesce(b.first_name,'')||' '||coalesce(b.last_name,'')), 'phone', b.phone, 'lang', b.language,
      'adults', b.adults, 'children', b.children, 'infants', b.infants, 'baby_seat', b.baby_seat, 'booster', b.booster, 'luggage', b.luggage,
      'from', coalesce(nullif(trim(both ', ' from coalesce(b.hotel,'')||', '||coalesce(b.area,'')),''), nullif(b.to_place,''), '-'), 'to', coalesce(nullif(b.from_place,''),'Havalimanı'),
      'hotel', b.hotel, 'area', b.area, 'note', b.note, 'customer_note', b.customer_note, 'vehicle', b.vehicle, 'plate', b.plate,
      'collect', case when b.bill_to = 'customer' and not coalesce(b.ret_received,false) and coalesce(b.ret_receive_amount,0) > 0 then b.ret_receive_amount end,
      'collect_cur', coalesce(b.ret_receive_cur, b.receive_cur), 'state', b.ret_trip_state, 'status', b.status) j
    from bookings b
    where b.company_id = l.company_id and b.deleted_at is null and b.status <> 'cancelled' and b.driver_name = l.driver_name
      and b.return_date is not null and b.return_date between current_date - 1 and current_date + 3
  ) x;
  return jsonb_build_object('driver', l.driver_name, 'company', co.name, 'logo', co.logo_url, 'whatsapp', co.whatsapp, 'jobs', res);
end $$;
revoke all on function driver_jobs(text) from public;
grant execute on function driver_jobs(text) to anon, authenticated;

-- Şoför: durum işaretle
create or replace function driver_set_state(p_token text, p_id uuid, p_leg text, p_state text) returns boolean
language plpgsql security definer set search_path = public as $$
declare l driver_links%rowtype;
begin
  select * into l from driver_links where token = p_token and not revoked;
  if not found then raise exception 'Link geçersiz'; end if;
  if p_state not in ('', 'onway', 'picked', 'dropped') then raise exception 'Geçersiz durum'; end if;
  if p_leg = 'ret' then
    update bookings set ret_trip_state = p_state, ret_trip_at = now()
      where id = p_id and company_id = l.company_id and driver_name = l.driver_name and deleted_at is null;
  else
    update bookings set trip_state = p_state, trip_at = now(),
      status = case when p_state = 'dropped' and return_date is null and status = 'confirmed' then 'done' else status end
      where id = p_id and company_id = l.company_id and driver_name = l.driver_name and deleted_at is null;
  end if;
  return found;
end $$;
revoke all on function driver_set_state(text, uuid, text, text) from public;
grant execute on function driver_set_state(text, uuid, text, text) to anon, authenticated;

select 'ok' as durum;
