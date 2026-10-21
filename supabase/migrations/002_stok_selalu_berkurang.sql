-- Hanya untuk database yang sudah menjalankan 001 versi lama
create or replace function public.catat_pengambilan(p_date date,p_name text,p_division text,p_stock_id bigint,p_qty int,p_note text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare s ink_stocks; v_before int;
begin
  if not is_active() then raise exception 'Akses ditolak.'; end if;
  if p_qty is null or p_qty<=0 then raise exception 'Jumlah harus bilangan bulat lebih dari nol.'; end if;
  if coalesce(trim(p_name),'')='' or coalesce(trim(p_division),'')='' then raise exception 'Nama dan divisi wajib diisi.'; end if;
  select * into s from ink_stocks where id=p_stock_id for update;
  if not found then raise exception 'Data stok tidak ditemukan.'; end if;
  v_before:=s.current_stock;
  if s.current_stock<p_qty then raise exception 'Stok tidak mencukupi (tersedia %).',s.current_stock; end if;
    update ink_stocks set current_stock=current_stock-p_qty where id=s.id;
  insert into pickups(taken_on,name,division,ink_code_id,stock_id,qty,note)
  values(case when is_admin() then coalesce(p_date,current_date) else current_date end,trim(p_name),trim(p_division),s.ink_code_id,s.id,p_qty,nullif(trim(p_note),''));
  return jsonb_build_object('before',v_before,'after',v_before-p_qty);
end $$;
drop table if exists public.app_settings;
