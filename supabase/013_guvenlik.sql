-- 013 Güvenlik sertleştirme (4 Aralık 2026)
-- 1) IP bazlı hız sınırı: herkese açık müşteri formu ve kendi kendine üyelik
-- 2) Üyelikte şifre en az 8 karakter
-- 3) Herkese açık fonksiyonlarda varsayılan PUBLIC yetkisinin kaldırılması

-- ---------- 1) Hız sınırı altyapısı ----------
create table if not exists rate_hits (
  k  text not null,
  at timestamptz not null default now()
);
create index if not exists rate_hits_k_at on rate_hits (k, at);
alter table rate_hits enable row level security;
revoke all on rate_hits from public, anon, authenticated;

-- İsteği yapanın IP adresi (Supabase/PostgREST istek başlıklarından)
create or replace function req_ip() returns text language sql stable set search_path = public as $$
  select coalesce(
    nullif(h->>'cf-connecting-ip',''),
    nullif(h->>'x-real-ip',''),
    nullif(trim(split_part(coalesce(h->>'x-forwarded-for',''), ',', 1)),''),
    'bilinmiyor')
  from (select coalesce(nullif(current_setting('request.headers', true),''),'{}')::json as h) s
$$;
revoke all on function req_ip() from public, anon, authenticated;

-- p_key için p_window içinde p_max'tan fazla istek varsa durdurur
create or replace function rl_hit(p_key text, p_max int, p_window interval, p_msg text)
returns void language plpgsql security definer set search_path = public as $$
begin
  -- eski kayıtları ara ara temizle
  if random() < 0.02 then delete from rate_hits where at < now() - interval '2 days'; end if;
  if (select count(*) from rate_hits where k = p_key and at > now() - p_window) >= p_max then
    raise exception '%', p_msg using errcode = 'P0429';
  end if;
  insert into rate_hits(k) values (p_key);
end $$;
revoke all on function rl_hit(text, int, interval, text) from public, anon, authenticated;

-- ---------- Müşteri formu (link ile gelen rezervasyon) ----------
-- submit_booking gövdesine dokunmadan, ziyaretçi (anon) eklemelerinde tetiklenir
create or replace function bookings_rate_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare ip text := req_ip(); r text := coalesce(current_setting('request.jwt.claims', true)::json->>'role', '');
begin
  if r = 'anon' and new.source = 'link' then
    perform rl_hit('bk:ip:' || ip, 8, interval '10 minutes', 'Çok fazla rezervasyon gönderildi, lütfen birkaç dakika sonra tekrar deneyin / Too many requests, please try again in a few minutes');
    perform rl_hit('bk:ipd:' || ip, 40, interval '1 day', 'Günlük sınır aşıldı / Daily limit reached');
    perform rl_hit('bk:co:' || new.company_id::text, 120, interval '1 hour', 'Firma şu an çok fazla istek alıyor, lütfen biraz sonra tekrar deneyin / Please try again later');
  end if;
  return new;
end $$;
revoke all on function bookings_rate_guard() from public, anon, authenticated;
drop trigger if exists bookings_rate_guard on bookings;
create trigger bookings_rate_guard before insert on bookings for each row execute function bookings_rate_guard();

-- ---------- 2) Kendi kendine üyelik ----------
create or replace function public_signup(p jsonb) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare uid uuid; em text; un text; cid uuid; ph text; co text; ip text := req_ip();
begin
  -- kötüye kullanıma karşı: aynı IP'den 10 dakikada 3, günde 6 kayıt; genel sınır saatte 60
  perform rl_hit('su:ip:' || ip, 3, interval '10 minutes', 'Çok fazla deneme yapıldı, lütfen biraz sonra tekrar deneyin');
  perform rl_hit('su:ipd:' || ip, 6, interval '1 day', 'Bu bağlantıdan bugün çok fazla kayıt yapıldı. Yardım için WhatsApp''tan yazın');
  if (select count(*) from companies where created_at > now() - interval '1 hour') >= 60 then
    raise exception 'Şu an çok fazla kayıt var, lütfen biraz sonra tekrar deneyin';
  end if;
  co := left(trim(coalesce(p->>'company','')), 80);
  ph := left(trim(coalesce(p->>'whatsapp','')), 25);
  if length(co) < 2 then raise exception 'Firma adı gerekli'; end if;
  if length(regexp_replace(ph, '[^0-9]', '', 'g')) < 10 then raise exception 'Geçerli bir WhatsApp numarası yazın'; end if;
  un := lower(regexp_replace(translate(coalesce(p->>'username',''), 'çğıöşüÇĞİÖŞÜ ', 'cgiosucgiosu'), '[^A-Za-z0-9._-]', '', 'g'));
  if length(un) < 3 or length(un) > 30 then raise exception 'Kullanıcı adı 3–30 karakter olmalı (harf, rakam)'; end if;
  if length(coalesce(p->>'password','')) < 8 then raise exception 'Şifre en az 8 karakter olmalı'; end if;
  if length(p->>'password') > 72 then raise exception 'Şifre en fazla 72 karakter olabilir'; end if;
  em := username_email(un);
  if exists (select 1 from auth.users where email = em) or exists (select 1 from companies where username = un) then
    raise exception 'Bu kullanıcı adı alınmış, başka bir tane deneyin';
  end if;
  uid := gen_random_uuid();
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', em, extensions.crypt(p->>'password', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('username', un, 'company', co, 'contact', nullif(left(trim(coalesce(p->>'contact','')),80),''), 'whatsapp', ph,
                       'contact_email', nullif(left(trim(coalesce(p->>'email','')),120),''), 'self_signup', true),
    now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid, uid::text, 'email', jsonb_build_object('sub', uid::text, 'email', em, 'email_verified', true), now(), now(), now());
  select company_id into cid from members where user_id = uid;
  update companies set notes = trim(coalesce(notes,'') || ' [siteden kayıt]') where id = cid;
  return jsonb_build_object('username', un, 'login_email', em);
end $$;
revoke all on function public_signup(jsonb) from public;
grant execute on function public_signup(jsonb) to anon, authenticated;

-- ---------- 3) Varsayılan PUBLIC yetkileri ----------
-- Yalnızca giriş yapmış firmanın kullanacağı fonksiyonlar ziyaretçiye kapalı olsun
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('admin_overview','admin_payments','admin_create_company','admin_set_password','admin_set_company',
                        'admin_add_payment','admin_delete_company','admin_set_setting','admin_settings','my_access',
                        'is_platform_admin','company_can_write','my_company_id','change_username','uetds_save')
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end $$;

select 'ok' as durum;
