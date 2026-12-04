-- 014 Supabase Güvenlik Danışmanı uyarılarının giderilmesi (4 Aralık 2026)

-- 1) Arama yolu sabitlenmemiş fonksiyonlar
alter function public.set_updated_at() set search_path = public;
alter function public.username_email(text) set search_path = public;

-- 2) Yalnızca veritabanının kendisinin çağırdığı tetikleyici fonksiyonlar dışarıya kapalı
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.protect_company_fields() from public, anon, authenticated;
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
revoke execute on function public.username_email(text) from public, anon;

-- 3) Medya deposu: dosyalar herkese açık bağlantıyla görünmeye devam eder,
--    ama ziyaretçi depodaki dosyaların listesini çekemez; firma yalnızca kendi klasörünü görür
drop policy if exists media_read on storage.objects;
create policy media_read on storage.objects for select to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = my_company_id()::text);

select 'ok' as durum;
