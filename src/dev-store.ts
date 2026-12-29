/** Local-only adapter. Never imported by Cloudflare Worker. */
import { randomUUID, randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { existsSync, readFileSync, mkdirSync, writeFileSync, renameSync } from 'node:fs';
import { dirname } from 'node:path';
import { ApiError, statusTransitions, todayInJakarta, type Auth, type Repository, type Action, type User, type Session, type Business, type Role, type Service, type Order, type Status, type LineItem, type Category, type Unit } from './contracts.ts';
type Account=User&{salt:string;hash:string};
type Member={userId:string;businessId:string;role:Role};
type SavedOrder=Order&{requestId:string;trackToken:string};
type Invite={businessId:string;name:string;hash:string;expiresAt:string;used:boolean};
type State={users:Account[];businesses:Business[];members:Member[];services:Service[];orders:SavedOrder[];invites:Invite[]};
const empty=():State=>({users:[],businesses:[],members:[],services:[],orders:[],invites:[]});
const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
const rand=()=>randomBytes(32).toString('base64url');
const now=()=>new Date().toISOString();
const publicUser=(u:Account):User=>({id:u.id,email:u.email,name:u.name});
const asOrder=({requestId,trackToken,...o}:SavedOrder):Order=>o;
const cleanSlug=(s:string)=>s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,55)||'usaha';
export class DevStore implements Auth,Repository {
 private state:State;
 private path?:string;
 private access=new Map<string,{userId:string;expires:number;refreshHash:string}>();
 private refreshTokens=new Map<string,{userId:string;expires:number}>();
 constructor(path?:string){this.path=path;this.state=path&&existsSync(path)?JSON.parse(readFileSync(path,'utf8')):empty()}
 private save(){if(!this.path)return;mkdirSync(dirname(this.path),{recursive:true});writeFileSync(this.path+'.tmp',JSON.stringify(this.state,null,2),{mode:0o600});renameSync(this.path+'.tmp',this.path)}
 private user(id:string){const u=this.state.users.find(x=>x.id===id);if(!u)throw new ApiError(401,'Sesi tidak valid.');return u}
 private session(user:Account):Session{
   const accessToken=rand(),refreshToken=rand(),refreshHash=hash(refreshToken),expiresIn=3600;
   this.access.set(hash(accessToken),{userId:user.id,expires:Date.now()+expiresIn*1000,refreshHash});
   this.refreshTokens.set(refreshHash,{userId:user.id,expires:Date.now()+7*86400000});
   return {accessToken,refreshToken,expiresIn,user:publicUser(user)}
 }
 async register(input:{email:string;name:string;password:string}){
  if(this.state.users.some(x=>x.email===input.email))throw new ApiError(409,'Email sudah terdaftar.');
  const salt=randomBytes(16).toString('hex');const u={id:randomUUID(),email:input.email,name:input.name,salt,hash:scryptSync(input.password,salt,64).toString('hex')};
  this.state.users.push(u);this.save();return {session:this.session(u),needsVerification:false}
 }
 async login(input:{email:string;password:string}){
  const u=this.state.users.find(x=>x.email===input.email);
  const salt=u?.salt||'dummy-local-salt';const b=scryptSync(input.password,salt,64);
  if(!u||!timingSafeEqual(b,Buffer.from(u.hash,'hex')))throw new ApiError(401,'Email atau password tidak sesuai.');
  return this.session(u)
 }
 async verify(t:string){const s=this.access.get(hash(t));if(!s||s.expires<Date.now())throw new ApiError(401,'Sesi telah berakhir. Silakan masuk kembali.');return publicUser(this.user(s.userId))}
 async refresh(t:string){const h=hash(t),s=this.refreshTokens.get(h);if(!s||s.expires<Date.now())throw new ApiError(401,'Sesi telah berakhir.');this.refreshTokens.delete(h);for(const [k,v] of this.access){if(v.refreshHash===h)this.access.delete(k)}return this.session(this.user(s.userId))}
 async logout(t:string){const k=hash(t),s=this.access.get(k);if(s)this.refreshTokens.delete(s.refreshHash);this.access.delete(k)}
 private business(id:string){const b=this.state.businesses.find(x=>x.id===id);if(!b)throw new ApiError(404,'Usaha tidak ditemukan.');return b}
 private membership(user:User|null,businessId:string,owner=false){
   if(!user)throw new ApiError(401,'Silakan masuk terlebih dahulu.');
   const m=this.state.members.find(x=>x.userId===user.id&&x.businessId===businessId);
   if(!m)throw new ApiError(403,'Kamu tidak memiliki akses ke usaha ini.');
   if(owner&&m.role!=='owner')throw new ApiError(403,'Hanya pemilik usaha yang dapat melakukan tindakan ini.');
   return m;
 }
 private createOrder(b:Business,d:Record<string,unknown>,source:'pos'|'online'){
  const requestId=String(d.clientRequestId);
  const previous=this.state.orders.find(x=>x.businessId===b.id&&x.requestId===requestId);
  if(previous){if(previous.source!==source)throw new ApiError(409,'ID permintaan sudah digunakan.');return previous}
  const li=(d.items as {serviceId:string;quantity:number}[]).map(({serviceId,quantity})=>{
    const s=this.state.services.find(x=>x.id===serviceId&&x.businessId===b.id&&x.active);
    if(!s)throw new ApiError(422,'Layanan tidak tersedia.');
    if(s.unit!=='kg'&&!Number.isInteger(quantity))throw new ApiError(422,'Jumlah layanan ini harus bilangan bulat.');
    return {serviceId:s.id,name:s.name,unit:s.unit,quantity,unitPrice:s.price,subtotal:Math.round(quantity*s.price)} satisfies LineItem;
  });
  const total=li.reduce((s,x)=>s+x.subtotal,0),paidAmount=source==='online'?0:Number(d.paidAmount||0);
  if(total>1000000000||paidAmount>total)throw new ApiError(422,'Nominal pembayaran tidak boleh melebihi total.');
  const id=randomUUID(),code='WL-'+id.slice(0,8).toUpperCase();
  const order:SavedOrder={id,businessId:b.id,requestId,trackToken:rand(),code,customerName:String(d.customerName),customerPhone:d.customerPhone?String(d.customerPhone):null,source,status:source==='online'?'pending':'received',paymentStatus:paidAmount===total?'paid':paidAmount>0?'partial':'unpaid',paidAmount,total,items:li,note:String(d.note||''),createdAt:now(),updatedAt:now()};
  this.state.orders.push(order);this.save();return order;
 }
 async dispatch(action:Action,user:User|null,d:Record<string,unknown>):Promise<unknown>{
  if(action==='public.profile'||action==='public.order'){
    const b=this.state.businesses.find(x=>x.slug===d.slug);if(!b)throw new ApiError(404,'Usaha tidak ditemukan.');
    if(action==='public.profile')return {business:{id:b.id,name:b.name,category:b.category,slug:b.slug,phone:b.phone,address:b.address,city:b.city,logoUrl:b.logoUrl},services:this.state.services.filter(x=>x.businessId===b.id&&x.active)};
    const o=this.createOrder(b,d,'online');return {code:o.code,total:o.total,status:o.status,trackingToken:o.trackToken};
  }
  if(action==='public.track'){
    const o=this.state.orders.find(x=>x.trackToken===d.token);if(!o)throw new ApiError(404,'Pesanan tidak ditemukan.');
    return {code:o.code,status:o.status,total:o.total,paymentStatus:o.paymentStatus,businessName:this.business(o.businessId).name,updatedAt:o.updatedAt}
  }
  if(!user)throw new ApiError(401,'Silakan masuk terlebih dahulu.');
  if(action==='me')return {user,memberships:this.state.members.filter(x=>x.userId===user.id).map(m=>({business:this.business(m.businessId),role:m.role}))};
  if(action==='business.create'){
    if(this.state.members.some(m=>m.userId===user.id))throw new ApiError(409,'Satu akun hanya dapat bergabung dengan satu usaha pada versi ini.');
    const id=randomUUID();const b:Business={id,name:String(d.name),category:d.category as Category,slug:cleanSlug(String(d.name))+'-'+id.slice(0,6),phone:String(d.phone),address:String(d.address),city:String(d.city),logoUrl:d.logoUrl?String(d.logoUrl):null,plan:'free',createdAt:now()};
    this.state.businesses.push(b);this.state.members.push({userId:user.id,businessId:id,role:'owner'});this.save();return {business:b,role:'owner'};
  }
  if(action==='team.join'){
    const inv=this.state.invites.find(i=>i.hash===hash(String(d.code))&&!i.used&&i.expiresAt>now());if(!inv)throw new ApiError(404,'Kode undangan tidak valid atau sudah kedaluwarsa.');
    if(this.state.members.some(x=>x.userId===user.id))throw new ApiError(409,'Akun telah tergabung dengan usaha.');
    const b=this.business(inv.businessId),count=this.state.members.filter(x=>x.businessId===b.id&&x.role==='staff').length;
    if(count>=(b.plan==='free'?1:5))throw new ApiError(409,'Kapasitas karyawan paket ini telah tercapai.');
    this.state.members.push({userId:user.id,businessId:b.id,role:'staff'});inv.used=true;this.save();return {business:b,role:'staff'};
  }
  const businessId=String(d.businessId);
  const member=this.membership(user,businessId,['business.update','services.create','services.update','team.invite','team.list'].includes(action));
  const b=this.business(businessId);
  switch(action){
   case 'business.update':{for(const k of ['name','phone','address','city','logoUrl'] as const)if(k in d)(b as unknown as Record<string,unknown>)[k]=d[k];this.save();return b}
   case 'services.list':return this.state.services.filter(x=>x.businessId===b.id);
   case 'services.create':{const s:Service={id:randomUUID(),businessId:b.id,name:String(d.name),unit:d.unit as Unit,price:Number(d.price),active:true};this.state.services.push(s);this.save();return s}
   case 'services.update':{const s=this.state.services.find(x=>x.businessId===b.id&&x.id===d.serviceId);if(!s)throw new ApiError(404,'Layanan tidak ditemukan.');for(const k of ['name','unit','price','active'] as const)if(k in d)(s as unknown as Record<string,unknown>)[k]=d[k];this.save();return s}
   case 'orders.list':return this.state.orders.filter(x=>x.businessId===b.id).sort((x,y)=>y.createdAt.localeCompare(x.createdAt)).slice(0,200).map(asOrder);
   case 'orders.create':return asOrder(this.createOrder(b,d,'pos'));
   case 'orders.status':{
    const o=this.state.orders.find(x=>x.businessId===b.id&&x.id===d.orderId);if(!o)throw new ApiError(404,'Pesanan tidak ditemukan.');
    const status=d.status as Status;if(!statusTransitions[o.status].includes(status))throw new ApiError(409,'Perubahan status tidak valid.');
    if(status==='cancelled'&&o.paidAmount>0)throw new ApiError(409,'Pesanan dengan pembayaran tidak dapat dibatalkan sebelum koreksi pembayaran.');
    o.status=status;o.updatedAt=now();this.save();return asOrder(o)
   }
   case 'orders.payment':{
    const o=this.state.orders.find(x=>x.businessId===b.id&&x.id===d.orderId);if(!o)throw new ApiError(404,'Pesanan tidak ditemukan.');
    const paid=Number(d.paidAmount);if(o.status==='cancelled'||paid>o.total||paid<o.paidAmount)throw new ApiError(422,'Pembayaran tidak valid. Koreksi/refund belum didukung.');
    o.paidAmount=paid;o.paymentStatus=paid===o.total?'paid':paid>0?'partial':'unpaid';o.updatedAt=now();this.save();return asOrder(o)
   }
   case 'summary':{
    const all=this.state.orders.filter(o=>o.businessId===b.id&&o.status!=='cancelled');
    const today=all.filter(o=>todayInJakarta(new Date(o.createdAt))===todayInJakarta());
    return {orderCount:all.length,activeCount:all.filter(o=>!['completed','cancelled'].includes(o.status)).length,onlineCount:all.filter(o=>o.status==='pending').length,todayCount:today.length,todayOrderValue:member.role==='owner'?today.reduce((n,o)=>n+o.total,0):null,readyCount:all.filter(o=>o.status==='ready').length}
   }
   case 'team.list':return this.state.members.filter(m=>m.businessId===b.id).map(m=>({id:m.userId,name:this.user(m.userId).name,email:this.user(m.userId).email,role:m.role}));
   case 'team.invite':{
    const count=this.state.members.filter(m=>m.businessId===b.id&&m.role==='staff').length;
    if(count>=(b.plan==='free'?1:5))throw new ApiError(409,'Kapasitas karyawan paket ini telah tercapai.');
    const code=rand(),expiresAt=new Date(Date.now()+24*3600000).toISOString();
    this.state.invites.push({businessId:b.id,name:String(d.name),hash:hash(code),expiresAt,used:false});this.save();return {code,expiresAt}
   }
   default:throw new ApiError(404,'Aksi tidak ditemukan.');
  }
 }
 async seed(){
  if(this.state.users.length)return;
  const {session}=await this.register({name:'Gary',email:'owner@demo.washloka.local',password:'WashlokaDemo2026!'});
  const owner=session!.user;
  const m=await this.dispatch('business.create',owner,{name:'Lavender Laundry',category:'laundry',phone:'081234567890',address:'Jl. Contoh No. 12',city:'Bogor'}) as {business:Business};
  const businessId=m.business.id;
  const s=await this.dispatch('services.create',owner,{businessId,name:'Cuci & setrika',unit:'kg',price:8000}) as Service;
  const s2=await this.dispatch('services.create',owner,{businessId,name:'Cuci lipat',unit:'kg',price:6000}) as Service;
  await this.dispatch('services.create',owner,{businessId,name:'Setrika saja',unit:'kg',price:5000});
  const guest=await this.dispatch('public.order',null,{slug:m.business.slug,customerName:'Ayu',customerPhone:'081234000001',items:[{serviceId:s.id,quantity:4}],clientRequestId:randomUUID(),note:'Antar ke outlet'}) as unknown;
  void guest;
  await this.dispatch('orders.create',owner,{businessId,customerName:'Dina',customerPhone:null,items:[{serviceId:s2.id,quantity:5}],paidAmount:30000,note:'',clientRequestId:randomUUID()});
  const o=await this.dispatch('orders.create',owner,{businessId,customerName:'Rizky',items:[{serviceId:s.id,quantity:3.5}],paidAmount:0,note:'',clientRequestId:randomUUID()}) as Order;
  await this.dispatch('orders.status',owner,{businessId,orderId:o.id,status:'processing'});
  const staff=(await this.register({name:'Nadia',email:'staff@demo.washloka.local',password:'WashlokaDemo2026!'})).session!.user;
  const inv=await this.dispatch('team.invite',owner,{businessId,name:'Nadia'}) as {code:string};
  await this.dispatch('team.join',staff,{code:inv.code});
 }
}
