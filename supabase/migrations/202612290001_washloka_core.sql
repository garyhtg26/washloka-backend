-- Washloka V1: tenant-scoped API tables. Execute on a NEW Supabase project first.
-- Public and authenticated clients deliberately have no direct table/RPC grants.
-- The Worker verifies Supabase Auth access tokens and is the sole service-role caller.
begin;
create table public.businesses (
 id uuid primary key default gen_random_uuid(),
 name text not null check(char_length(name) between 2 and 100),
 category text not null check(category in ('laundry','shoe-care','car-wash','home-cleaning')),
 slug text not null unique, phone text not null, address text not null,
 city text not null, logo_url text,
 plan text not null default 'free' check(plan in ('free','business')),
 created_at timestamptz not null default now()
);
create table public.memberships (
 user_id uuid not null references auth.users(id) on delete restrict,
 business_id uuid not null references public.businesses(id) on delete restrict,
 role text not null check(role in ('owner','staff')),
 created_at timestamptz not null default now(),
 primary key(user_id,business_id), unique(user_id)
);
create index memberships_business on public.memberships(business_id);
create table public.services (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.businesses(id) on delete restrict,
 name text not null check(char_length(name) between 2 and 100),
 unit text not null check(unit in ('kg','item','vehicle','visit')),
 price integer not null check(price between 100 and 100000000),
 active boolean not null default true, created_at timestamptz not null default now(),
 unique(id,business_id)
);
create index services_business on public.services(business_id,active);
create table public.orders (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.businesses(id) on delete restrict,
 code text not null unique,
 client_request_id uuid not null,
 tracking_token text not null unique,
 customer_name text not null, customer_phone text,
 source text not null check(source in ('pos','online')),
 status text not null check(status in ('pending','received','processing','ready','completed','cancelled')),
 paid_amount bigint not null default 0,
 total bigint not null check(total between 0 and 1000000000),
 note text not null default '',
 created_by uuid references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(paid_amount between 0 and total),
 unique(business_id,client_request_id), unique(id,business_id)
);
create index orders_business_created on public.orders(business_id,created_at desc);
create index orders_business_status on public.orders(business_id,status);
create table public.order_items (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null,
 business_id uuid not null,
 service_id uuid not null,
 name text not null, unit text not null, quantity numeric(10,3) not null check(quantity>0 and quantity<=1000),
 unit_price integer not null check(unit_price>0),
 subtotal bigint not null check(subtotal>=0),
 foreign key(order_id,business_id) references public.orders(id,business_id) on delete restrict,
 foreign key(service_id,business_id) references public.services(id,business_id) on delete restrict
);
create index order_items_order on public.order_items(order_id);
create table public.staff_invites (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.businesses(id) on delete restrict,
 name text not null, token_hash bytea not null unique, expires_at timestamptz not null,
 used_at timestamptz, created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now()
);
-- Defense in depth: tables are not exposed to mobile/public clients.
alter table public.businesses enable row level security;
alter table public.memberships enable row level security;
alter table public.services enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.staff_invites enable row level security;
revoke all on public.businesses,public.memberships,public.services,public.orders,public.order_items,public.staff_invites from public,anon,authenticated;
-- Explicit RLS policies for authenticated users if read-only grants are introduced later.
create policy member_business_read on public.businesses for select to authenticated
 using (exists(select 1 from public.memberships m where m.business_id=businesses.id and m.user_id=auth.uid()));
create policy member_self_read on public.memberships for select to authenticated using (user_id=auth.uid());
create policy member_service_read on public.services for select to authenticated
 using(exists(select 1 from public.memberships m where m.business_id=services.business_id and m.user_id=auth.uid()));
create policy member_order_read on public.orders for select to authenticated
 using(exists(select 1 from public.memberships m where m.business_id=orders.business_id and m.user_id=auth.uid()));
create policy member_items_read on public.order_items for select to authenticated
 using(exists(select 1 from public.memberships m where m.business_id=order_items.business_id and m.user_id=auth.uid()));
-- Serialization helpers intentionally private.
create function public.wl_business(b public.businesses) returns jsonb language sql stable set search_path=public,pg_temp as $$
 select jsonb_build_object('id',b.id,'name',b.name,'category',b.category,'slug',b.slug,'phone',b.phone,
 'address',b.address,'city',b.city,'logoUrl',b.logo_url,'plan',b.plan,'createdAt',b.created_at)
$$;
create function public.wl_service(s public.services) returns jsonb language sql stable set search_path=public,pg_temp as $$
 select jsonb_build_object('id',s.id,'businessId',s.business_id,'name',s.name,'unit',s.unit,'price',s.price,'active',s.active)
$$;
create function public.wl_order(o public.orders) returns jsonb language sql stable set search_path=public,pg_temp as $$
 select jsonb_build_object('id',o.id,'businessId',o.business_id,'code',o.code,'customerName',o.customer_name,
 'customerPhone',o.customer_phone,'source',o.source,'status',o.status,
 'paymentStatus',case when o.paid_amount=o.total then 'paid' when o.paid_amount>0 then 'partial' else 'unpaid' end,
 'paidAmount',o.paid_amount,'total',o.total,'note',o.note,'createdAt',o.created_at,'updatedAt',o.updated_at,
 'items',coalesce((select jsonb_agg(jsonb_build_object('serviceId',i.service_id,'name',i.name,'unit',i.unit,'quantity',i.quantity,
 'unitPrice',i.unit_price,'subtotal',i.subtotal) order by i.id) from public.order_items i where i.order_id=o.id and i.business_id=o.business_id),'[]'::jsonb))
$$;
create function public.washloka_dispatch(p_action text,p_uid uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
 b public.businesses%rowtype; s public.services%rowtype; o public.orders%rowtype;
 m public.memberships%rowtype; inv public.staff_invites%rowtype;
 uid uuid; bid uuid; request_id uuid; item jsonb; item_rows jsonb:='[]'::jsonb;
 qty numeric; total bigint:=0; subtotal bigint; paid bigint; target_status text; v_source text;
 token text; exp timestamptz; slug_base text; result jsonb; staff_count int;
begin
 -- Only explicit published/read actions accept no identity.
 if p_action not in ('public.profile','public.order','public.track') then
   if p_uid is null or not exists(select 1 from auth.users u where u.id=p_uid) then raise exception 'WL_401: Sesi tidak valid.'; end if;
 end if;
 if p_action='me' then
   return jsonb_build_object('user',(select jsonb_build_object('id',u.id,'email',coalesce(u.email,''),'name',coalesce(u.raw_user_meta_data->>'name',split_part(u.email,'@',1),'Pengguna')) from auth.users u where u.id=p_uid),
     'memberships',coalesce((select jsonb_agg(jsonb_build_object('business',public.wl_business(bb),'role',mm.role))
       from public.memberships mm join public.businesses bb on bb.id=mm.business_id where mm.user_id=p_uid),'[]'::jsonb));
 end if;
 if p_action='business.create' then
   perform pg_advisory_xact_lock(hashtextextended(p_uid::text,0));
   if exists(select 1 from public.memberships mm where mm.user_id=p_uid) then raise exception 'WL_409: Akun telah tergabung dengan usaha.'; end if;
   bid:=gen_random_uuid();
   slug_base:=trim(both '-' from regexp_replace(lower(p_data->>'name'),'[^a-z0-9]+','-','g'));
   slug_base:=coalesce(nullif(left(slug_base,55),''),'usaha');
   insert into public.businesses(id,name,category,slug,phone,address,city,logo_url)
     values(bid,p_data->>'name',p_data->>'category',slug_base||'-'||left(bid::text,6),p_data->>'phone',p_data->>'address',p_data->>'city',p_data->>'logoUrl') returning * into b;
   insert into public.memberships(user_id,business_id,role) values(p_uid,b.id,'owner');
   return jsonb_build_object('business',public.wl_business(b),'role','owner');
 end if;
 if p_action='team.join' then
   perform pg_advisory_xact_lock(hashtextextended(p_uid::text,0));
   select * into inv from public.staff_invites i where i.token_hash=sha256(convert_to(p_data->>'code','UTF8')) and i.used_at is null and i.expires_at>now() for update;
   if not found then raise exception 'WL_404: Kode undangan tidak valid atau sudah kedaluwarsa.'; end if;
   if exists(select 1 from public.memberships mm where mm.user_id=p_uid) then raise exception 'WL_409: Akun telah tergabung dengan usaha.'; end if;
   select * into b from public.businesses bb where bb.id=inv.business_id for update;
   select count(*) into staff_count from public.memberships mm where mm.business_id=b.id and mm.role='staff';
   if staff_count >= (case when b.plan='free' then 1 else 5 end) then raise exception 'WL_409: Kapasitas karyawan telah tercapai.'; end if;
   insert into public.memberships(user_id,business_id,role) values(p_uid,b.id,'staff');
   update public.staff_invites set used_at=now() where id=inv.id;
   return jsonb_build_object('business',public.wl_business(b),'role','staff');
 end if;
 if p_action='public.track' then
   select * into o from public.orders oo where oo.tracking_token=p_data->>'token';
   if not found then raise exception 'WL_404: Pesanan tidak ditemukan.'; end if;
   select * into b from public.businesses bb where bb.id=o.business_id;
   return jsonb_build_object('code',o.code,'status',o.status,'total',o.total,'paymentStatus',case when o.paid_amount=o.total then 'paid' when o.paid_amount>0 then 'partial' else 'unpaid' end,'businessName',b.name,'updatedAt',o.updated_at);
 end if;
 if p_action in ('public.profile','public.order') then
   select * into b from public.businesses bb where bb.slug=p_data->>'slug';
   if not found then raise exception 'WL_404: Usaha tidak ditemukan.'; end if;
   if p_action='public.profile' then
     return jsonb_build_object('business',public.wl_business(b)-'plan'-'createdAt','services',
        coalesce((select jsonb_agg(public.wl_service(ss) order by ss.created_at) from public.services ss where ss.business_id=b.id and ss.active),'[]'::jsonb));
   end if;
 else
   bid:=(p_data->>'businessId')::uuid;
   select * into m from public.memberships mm where mm.user_id=p_uid and mm.business_id=bid;
   if not found then raise exception 'WL_403: Kamu tidak memiliki akses ke usaha ini.'; end if;
   if p_action in ('business.update','services.create','services.update','team.invite','team.list') and m.role<>'owner' then raise exception 'WL_403: Hanya pemilik usaha yang dapat melakukan tindakan ini.'; end if;
   select * into b from public.businesses bb where bb.id=bid;
   if not found then raise exception 'WL_404: Usaha tidak ditemukan.'; end if;
 end if;
 case p_action
 when 'business.update' then
   update public.businesses bb set name=coalesce(p_data->>'name',bb.name),phone=coalesce(p_data->>'phone',bb.phone),
     address=coalesce(p_data->>'address',bb.address),city=coalesce(p_data->>'city',bb.city),
     logo_url=case when p_data?'logoUrl' then p_data->>'logoUrl' else bb.logo_url end where bb.id=b.id returning * into b;
   return public.wl_business(b);
 when 'services.list' then
   return coalesce((select jsonb_agg(public.wl_service(ss) order by ss.created_at) from public.services ss where ss.business_id=b.id),'[]'::jsonb);
 when 'services.create' then
   insert into public.services(business_id,name,unit,price) values(b.id,p_data->>'name',p_data->>'unit',(p_data->>'price')::int) returning * into s;
   return public.wl_service(s);
 when 'services.update' then
   update public.services ss set name=coalesce(p_data->>'name',ss.name),unit=coalesce(p_data->>'unit',ss.unit),
     price=coalesce((p_data->>'price')::int,ss.price),active=coalesce((p_data->>'active')::boolean,ss.active)
     where ss.business_id=b.id and ss.id=(p_data->>'serviceId')::uuid returning * into s;
   if not found then raise exception 'WL_404: Layanan tidak ditemukan.'; end if;
   return public.wl_service(s);
 when 'orders.list' then
   return coalesce((select jsonb_agg(q.payload order by q.created_at desc) from (select public.wl_order(oo) as payload,oo.created_at from public.orders oo where oo.business_id=b.id order by oo.created_at desc limit 200) q),'[]'::jsonb);
 when 'orders.create', 'public.order' then
   v_source:=case when p_action='public.order' then 'online' else 'pos' end;
   request_id:=(p_data->>'clientRequestId')::uuid;
   perform pg_advisory_xact_lock(hashtextextended(b.id::text||request_id::text,0));
   select * into o from public.orders oo where oo.business_id=b.id and oo.client_request_id=request_id;
   if found then
     if o.source<>v_source then raise exception 'WL_409: ID permintaan sudah digunakan.'; end if;
   else
     if jsonb_array_length(p_data->'items') not between 1 and 30 then raise exception 'WL_422: Item pesanan tidak valid.'; end if;
     for item in select * from jsonb_array_elements(p_data->'items') loop
       select * into s from public.services ss where ss.id=(item->>'serviceId')::uuid and ss.business_id=b.id and ss.active for share;
       if not found then raise exception 'WL_422: Layanan tidak tersedia.'; end if;
       qty:=(item->>'quantity')::numeric;
       if qty<=0 or qty>1000 or (s.unit<>'kg' and qty<>trunc(qty)) or qty<>round(qty,3) then raise exception 'WL_422: Jumlah layanan tidak valid.'; end if;
       subtotal:=round(qty*s.price); total:=total+subtotal;
       item_rows:=item_rows||jsonb_build_array(jsonb_build_object('serviceId',s.id,'name',s.name,'unit',s.unit,'quantity',qty,'unitPrice',s.price,'subtotal',subtotal));
     end loop;
     paid:=case when v_source='online' then 0 else coalesce((p_data->>'paidAmount')::bigint,0) end;
     if paid<0 or paid>total or total>1000000000 then raise exception 'WL_422: Nominal pembayaran tidak valid.'; end if;
     uid:=gen_random_uuid();token:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
     insert into public.orders(id,business_id,code,client_request_id,tracking_token,customer_name,customer_phone,source,status,paid_amount,total,note,created_by)
       values(uid,b.id,'WL-'||upper(left(uid::text,8)),request_id,token,p_data->>'customerName',p_data->>'customerPhone',v_source,
       case when v_source='online' then 'pending' else 'received' end,paid,total,coalesce(p_data->>'note',''),p_uid) returning * into o;
     for item in select * from jsonb_array_elements(item_rows) loop
       insert into public.order_items(order_id,business_id,service_id,name,unit,quantity,unit_price,subtotal)
       values(o.id,b.id,(item->>'serviceId')::uuid,item->>'name',item->>'unit',(item->>'quantity')::numeric,(item->>'unitPrice')::int,(item->>'subtotal')::bigint);
     end loop;
   end if;
   if p_action='public.order' then return jsonb_build_object('code',o.code,'total',o.total,'status',o.status,'trackingToken',o.tracking_token);end if;
   return public.wl_order(o);
 when 'orders.status' then
   select * into o from public.orders oo where oo.id=(p_data->>'orderId')::uuid and oo.business_id=b.id for update;
   if not found then raise exception 'WL_404: Pesanan tidak ditemukan.';end if;
   target_status:=p_data->>'status';
   if not ((o.status='pending' and target_status in ('received','cancelled')) or (o.status='received' and target_status in ('processing','cancelled')) or (o.status='processing' and target_status='ready') or (o.status='ready' and target_status='completed')) then raise exception 'WL_409: Perubahan status tidak valid.';end if;
   if target_status='cancelled' and o.paid_amount>0 then raise exception 'WL_409: Pesanan telah memiliki pembayaran.';end if;
   update public.orders set status=target_status,updated_at=now() where id=o.id returning * into o;return public.wl_order(o);
 when 'orders.payment' then
   select * into o from public.orders oo where oo.id=(p_data->>'orderId')::uuid and oo.business_id=b.id for update;
   if not found then raise exception 'WL_404: Pesanan tidak ditemukan.';end if;
   paid:=(p_data->>'paidAmount')::bigint;
   if o.status='cancelled' or paid<o.paid_amount or paid>o.total then raise exception 'WL_422: Pembayaran tidak valid. Koreksi/refund belum didukung.';end if;
   update public.orders set paid_amount=paid,updated_at=now() where id=o.id returning * into o;return public.wl_order(o);
 when 'summary' then
   select jsonb_build_object('orderCount',count(*),'activeCount',count(*) filter(where status not in ('completed','cancelled')),
     'onlineCount',count(*) filter(where status='pending'),'readyCount',count(*) filter(where status='ready'),
     'todayCount',count(*) filter(where (created_at at time zone 'Asia/Jakarta')::date=(now() at time zone 'Asia/Jakarta')::date),
     'todayOrderValue',case when m.role='owner' then coalesce(sum(oo.total) filter(where (created_at at time zone 'Asia/Jakarta')::date=(now() at time zone 'Asia/Jakarta')::date),0) else null end)
   into result from public.orders oo where oo.business_id=b.id and oo.status<>'cancelled';return result;
 when 'team.list' then
   return coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'name',coalesce(u.raw_user_meta_data->>'name',split_part(u.email,'@',1),'Pengguna'),'email',u.email,'role',mm.role))
     from public.memberships mm join auth.users u on u.id=mm.user_id where mm.business_id=b.id),'[]'::jsonb);
 when 'team.invite' then
   perform 1 from public.businesses where id=b.id for update;
   select count(*) into staff_count from public.memberships mm where mm.business_id=b.id and mm.role='staff';
   if staff_count >= (case when b.plan='free' then 1 else 5 end) then raise exception 'WL_409: Kapasitas karyawan telah tercapai.';end if;
   token:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''); exp:=now()+interval '24 hours';
   insert into public.staff_invites(business_id,name,token_hash,expires_at,created_by) values(b.id,p_data->>'name',sha256(convert_to(token,'UTF8')),exp,p_uid);
   return jsonb_build_object('code',token,'expiresAt',exp);
 else raise exception 'WL_404: Aksi tidak ditemukan.';
 end case;
end
$$;
revoke execute on function public.wl_business(public.businesses),public.wl_service(public.services),public.wl_order(public.orders),public.washloka_dispatch(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.washloka_dispatch(text,uuid,jsonb) to service_role;
commit;
