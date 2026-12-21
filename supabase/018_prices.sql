-- Fiyat listesi: bölge × araç tipi
alter table settings add column if not exists prices jsonb not null default '[]'::jsonb;
select 'ok' as durum;
