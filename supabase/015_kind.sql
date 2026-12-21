-- Hesap türü: solo (kendi aracıyla çalışan) / firma (şoför, acente, cari kullanan)
alter table companies add column if not exists kind text not null default 'firma';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'companies_kind_chk') then
    alter table companies add constraint companies_kind_chk check (kind in ('solo','firma'));
  end if;
end $$;
select kind, count(*) from companies group by kind;
