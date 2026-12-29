import { z } from 'zod';
export type Role = 'owner' | 'staff';
export type Category = 'laundry' | 'shoe-care' | 'car-wash' | 'home-cleaning';
export type Status = 'pending' | 'received' | 'processing' | 'ready' | 'completed' | 'cancelled';
export type Unit = 'kg' | 'item' | 'vehicle' | 'visit';
export type Payment = 'unpaid' | 'partial' | 'paid';
export type Plan = 'free' | 'business';
export type User = { id: string; email: string; name: string };
export type Session = { accessToken: string; refreshToken: string; expiresIn: number; user: User };
export type Business = { id:string; name:string; category:Category; slug:string; phone:string; address:string; city:string; logoUrl:string|null; plan:Plan; createdAt:string };
export type Membership = { business:Business; role:Role };
export type Service = {id:string; businessId:string; name:string; unit:Unit; price:number; active:boolean};
export type LineItem = {serviceId:string; name:string; unit:Unit; quantity:number; unitPrice:number; subtotal:number};
export type Order = {id:string; businessId:string; code:string; customerName:string; customerPhone:string|null; source:'pos'|'online'; status:Status; paymentStatus:Payment; paidAmount:number; total:number; items:LineItem[]; note:string; createdAt:string; updatedAt:string};
export type Summary = {orderCount:number; activeCount:number; onlineCount:number; todayCount:number; todayOrderValue:number|null; readyCount:number};
export type AuthResult = { session:Session|null; needsVerification:boolean };
export type Action = 'me'|'business.create'|'business.update'|'services.list'|'services.create'|'services.update'|'orders.list'|'orders.create'|'orders.status'|'orders.payment'|'summary'|'team.list'|'team.invite'|'team.join'|'public.profile'|'public.order'|'public.track';
export class ApiError extends Error {
  readonly status:number;
  constructor(status:number,message:string){super(message);this.status=status;this.name='ApiError'}
}
export interface Auth { register(input:z.infer<typeof registerSchema>):Promise<AuthResult>; login(input:z.infer<typeof loginSchema>):Promise<Session>; refresh(token:string):Promise<Session>; verify(token:string):Promise<User>; logout(token:string):Promise<void> }
export interface Repository { dispatch(action:Action,user:User|null,data:Record<string,unknown>):Promise<unknown> }
const name=z.string().trim().min(2).max(100);
const text=(max:number)=>z.string().trim().max(max);
const phone=z.string().trim().regex(/^\+?[0-9][0-9\s()-]{7,19}$/,'Nomor telepon tidak valid');
const uuid=z.string().uuid();
export const registerSchema=z.object({email:z.string().email().max(254).transform(s=>s.toLowerCase()),password:z.string().min(8).max(128),name});
export const loginSchema=z.object({email:z.string().email().max(254).transform(s=>s.toLowerCase()),password:z.string().min(1).max(128)});
export const businessSchema=z.object({name,category:z.enum(['laundry','shoe-care','car-wash','home-cleaning']),phone,address:z.string().trim().min(6).max(250),city:z.string().trim().min(2).max(80),logoUrl:z.string().url().max(500).refine(u=>u.startsWith('https://'),'Gunakan URL HTTPS').nullable().optional()});
export const businessUpdateSchema=businessSchema.partial().omit({category:true});
export const serviceSchema=z.object({name,unit:z.enum(['kg','item','vehicle','visit']),price:z.number().int().min(100).max(100000000)});
export const serviceUpdateSchema=serviceSchema.partial().extend({active:z.boolean().optional()});
export const itemSchema=z.object({serviceId:uuid,quantity:z.number().positive().max(1000).refine(n=>Math.round(n*1000)===n*1000,'Maksimal 3 desimal')});
export const orderSchema=z.object({customerName:name,customerPhone:phone.nullable().optional(),items:z.array(itemSchema).min(1).max(30),paidAmount:z.number().int().min(0).max(1000000000).default(0),note:text(500).default(''),clientRequestId:uuid});
export const publicOrderSchema=orderSchema.omit({paidAmount:true}).extend({customerPhone:phone});
export const statusSchema=z.object({status:z.enum(['received','processing','ready','completed','cancelled'])});
export const paymentSchema=z.object({paidAmount:z.number().int().min(0).max(1000000000)});
export const inviteSchema=z.object({name});
export const joinSchema=z.object({code:z.string().trim().min(16).max(80)});
export const refreshSchema=z.object({refreshToken:z.string().min(8).max(4096)});
export const uuidSchema=uuid;
export const slugSchema=z.string().regex(/^[a-z0-9-]{3,100}$/);
export const trackSchema=z.string().regex(/^[a-zA-Z0-9_-]{32,128}$/);
export const statusTransitions: Record<Status,Status[]>={pending:['received','cancelled'],received:['processing','cancelled'],processing:['ready'],ready:['completed'],completed:[],cancelled:[]};
export const todayInJakarta=(d=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
