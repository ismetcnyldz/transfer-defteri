-- Acente cari hesabı ve şoför hakedişi
-- bill_to: ücreti kim ödeyecek (customer = müşteri, agent = acente / otel, cariye yazılır)
alter table bookings add column if not exists bill_to text not null default 'customer';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'bookings_bill_to_chk') then
    alter table bookings add constraint bookings_bill_to_chk check (bill_to in ('customer','agent'));
  end if;
end $$;
-- Acente listesi (ad, WhatsApp) — ekstre göndermek için
alter table settings add column if not exists agents jsonb not null default '[]'::jsonb;
select 'ok' as durum;
