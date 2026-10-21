-- Jalankan di Supabase: SQL Editor > New query
create table public.profiles(id uuid primary key references auth.users on delete cascade, email text, full_name text default '', role text not null default 'user' check(role in('admin','user')), active boolean not null default true, created_at timestamptz default now());
create table public.printers(id bigint generated always as identity primary key, name text not null unique, created_at timestamptz default now());
create table public.ink_codes(id bigint generated always as identity primary key, code text not null, color text, created_at timestamptz default now(), unique(code,color));
create table public.ink_stocks(id bigint generated always as identity primary key,
  printer_id bigint not null references printers(id) on delete restrict,
  ink_code_id bigint not null references ink_codes(id) on delete restrict,
  min_stock int not null check(min_stock>=0), max_stock int not null check(max_stock>=0),
  current_stock int not null check(current_stock>=0),
  selisih int generated always as (current_stock-min_stock) stored,
  created_by uuid default auth.uid(), created_at timestamptz default now(), updated_at timestamptz default now(),
  unique(printer_id,ink_code_id), check(min_stock<=max_stock));
create table public.pickups(id bigint generated always as identity primary key, taken_on date not null default current_date,
  name text not null, division text not null,
  ink_code_id bigint not null references ink_codes(id) on delete restrict,
  stock_id bigint references ink_stocks(id) on delete set null,
  qty int not null check(qty>0), note text, created_by uuid default auth.uid(), created_at timestamptz default now(), updated_at timestamptz default now());
create table public.app_settings(id int primary key check(id=1), auto_deduct boolean not null default false);
insert into app_settings values(1,false);

create function public.touch() returns trigger language plpgsql as $$ begin new.updated_at=now(); return new; end $$;
create trigger t1 before update on ink_stocks for each row execute function touch();
create trigger t2 before update on pickups for each row execute function touch();

create function public.is_admin() returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from profiles where id=auth.uid() and role='admin' and active) $$;
create function public.is_active() returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from profiles where id=auth.uid() and active) $$;
-- Pengguna pertama yang mendaftar otomatis menjadi Admin
create function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into profiles(id,email,role) values(new.id,new.email,case when exists(select 1 from profiles) then 'user' else 'admin' end); return new; end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

alter table profiles enable row level security; alter table printers enable row level security; alter table ink_codes enable row level security;
alter table ink_stocks enable row level security; alter table pickups enable row level security; alter table app_settings enable row level security;
create policy p_sel on profiles for select using(id=auth.uid() or is_admin());
create policy p_upd on profiles for update using(is_admin()) with check(is_admin());
create policy r1 on printers for select using(is_active()); create policy w1 on printers for all using(is_admin()) with check(is_admin());
create policy r2 on ink_codes for select using(is_active()); create policy w2 on ink_codes for all using(is_admin()) with check(is_admin());
create policy r3 on ink_stocks for select using(is_active()); create policy w3 on ink_stocks for all using(is_admin()) with check(is_admin());
create policy r4 on pickups for select using(is_active()); create policy w4 on pickups for all using(is_admin()) with check(is_admin());
create policy r5 on app_settings for select using(is_active()); create policy w5 on app_settings for update using(is_admin()) with check(is_admin());

-- Pencatatan pengambilan (atomik). Pengguna biasa hanya lewat fungsi ini.
create function public.catat_pengambilan(p_date date,p_name text,p_division text,p_stock_id bigint,p_qty int,p_note text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare s ink_stocks; v_auto boolean; v_before int;
begin
  if not is_active() then raise exception 'Akses ditolak.'; end if;
  if p_qty is null or p_qty<=0 then raise exception 'Jumlah harus bilangan bulat lebih dari nol.'; end if;
  if coalesce(trim(p_name),'')='' or coalesce(trim(p_division),'')='' then raise exception 'Nama dan divisi wajib diisi.'; end if;
  select * into s from ink_stocks where id=p_stock_id for update;
  if not found then raise exception 'Data stok tidak ditemukan.'; end if;
  select auto_deduct into v_auto from app_settings where id=1;
  v_before:=s.current_stock;
  if v_auto then
    if s.current_stock<p_qty then raise exception 'Stok tidak mencukupi (tersedia %).',s.current_stock; end if;
    update ink_stocks set current_stock=current_stock-p_qty where id=s.id;
  end if;
  insert into pickups(taken_on,name,division,ink_code_id,stock_id,qty,note)
  values(case when is_admin() then coalesce(p_date,current_date) else current_date end,trim(p_name),trim(p_division),s.ink_code_id,s.id,p_qty,nullif(trim(p_note),''));
  return jsonb_build_object('deducted',v_auto,'before',v_before,'after',case when v_auto then v_before-p_qty else v_before end);
end $$;
grant execute on function public.catat_pengambilan to authenticated;

-- Data contoh
insert into printers(name) values('Epson L3210/3150/3250'),('Epson L120'),('Canon G2020'),('Canon G2010');
insert into ink_codes(code,color) select c,k from (values('003'),('664'),('G71')) a(c), (values('Black'),('Magenta'),('Yellow'),('Cyan')) b(k);
insert into ink_codes(code,color) values('790','Black');
insert into ink_stocks(printer_id,ink_code_id,min_stock,max_stock,current_stock)
select p.id,c.id,v.mn,v.mx,v.cu from (values
('Epson L3210/3150/3250','003','Black',3,15,11),('Epson L3210/3150/3250','003','Magenta',3,15,7),('Epson L3210/3150/3250','003','Yellow',3,15,8),('Epson L3210/3150/3250','003','Cyan',3,15,12),
('Epson L120','664','Black',3,10,7),('Epson L120','664','Magenta',3,10,9),('Epson L120','664','Yellow',3,10,9),('Epson L120','664','Cyan',3,10,9),
('Canon G2020','G71','Black',1,5,4),('Canon G2020','G71','Magenta',1,5,4),('Canon G2020','G71','Yellow',1,5,4),('Canon G2020','G71','Cyan',1,5,4),
('Canon G2010','790','Black',1,5,0)) v(pn,code,color,mn,mx,cu)
join printers p on p.name=v.pn join ink_codes c on c.code=v.code and c.color=v.color;
