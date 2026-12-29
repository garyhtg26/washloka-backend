import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import { createOpenApi } from './openapi.ts';
import { docsPage } from './docs-page.ts';
import { ApiError, type Auth, type Repository, type User, type Action, registerSchema, loginSchema, refreshSchema, businessSchema, businessUpdateSchema, serviceSchema, serviceUpdateSchema, orderSchema, publicOrderSchema,statusSchema,paymentSchema,inviteSchema,joinSchema,uuidSchema,slugSchema,trackSchema } from './contracts.ts';
type Vars={user:User;token:string};
export function createApi(auth:Auth,repository:Repository,opts:{mode:'development'|'production';origins?:string[];publicOrders?:boolean;docs?:boolean}) {
 const app=new Hono<{Variables:Vars}>();
 app.use('*',cors({origin:origin=>opts.mode==='development'?'*':opts.origins?.includes(origin)?origin:undefined,allowMethods:['GET','POST','PATCH','OPTIONS'],allowHeaders:['Authorization','Content-Type'],maxAge:600}));
 app.use('*',async(c,next)=>{await next();c.header('X-Content-Type-Options','nosniff');c.header('Cache-Control','no-store')});
 app.use('/v1/*',bodyLimit({maxSize:32*1024,onError:c=>c.json({error:'Request terlalu besar.'},413)}));
 app.onError((err,c)=>{
   if(err instanceof ApiError)return c.json({error:err.message},err.status as 400|401|403|404|409|422|429|503);
   if(err instanceof z.ZodError)return c.json({error:'Periksa data yang dimasukkan.',fields:err.issues.map(i=>({field:i.path.join('.'),message:i.message}))},422);
   console.error('Unhandled request',err instanceof Error?err.name:'unknown');
   return c.json({error:'Terjadi gangguan pada server.'},500);
 });
 app.notFound(c=>c.json({error:'Endpoint tidak ditemukan.'},404));
 const json=async<T extends z.ZodTypeAny>(c:{req:{json:()=>Promise<unknown>}},schema:T):Promise<z.infer<T>>=>{
   let raw:unknown;try{raw=await c.req.json()}catch{throw new ApiError(400,'JSON tidak valid.')}
   return schema.parse(raw);
 };
 const bearer=(header:string|undefined)=>{if(!header?.startsWith('Bearer ')||header.length>8192)throw new ApiError(401,'Silakan masuk terlebih dahulu.');return header.slice(7)};
 const limitMap=new Map<string,{start:number;count:number}>();
 // Development guard only; configure Cloudflare rate limiting for production public/auth endpoints.
 const localLimit=(key:string,max:number)=>{if(opts.mode!=='development')return;const now=Date.now();let v=limitMap.get(key);if(!v||now-v.start>60000){if(limitMap.size>10000)limitMap.clear();v={start:now,count:0}};if(++v.count>max)throw new ApiError(429,'Terlalu banyak permintaan. Coba lagi sebentar.');limitMap.set(key,v)};
 const docsEnabled=opts.mode==='development'||opts.docs===true;
 app.get('/',c=>c.json({name:'Washloka API',version:'0.1.0',health:'/health',...(docsEnabled?{docs:'/docs',openapi:'/openapi.json'}:{})}));
 if(docsEnabled){
   app.get('/openapi.json',c=>c.json(createOpenApi(opts.mode,opts.publicOrders===true)));
   const reference=(offline=false)=>docsPage(opts.mode,opts.publicOrders===true,offline);
   app.get('/docs',c=>{const page=reference();c.header('Content-Security-Policy',page.csp);c.header('Referrer-Policy','no-referrer');return c.html(page.html)});
   app.get('/docs/offline',c=>{const page=reference(true);c.header('Content-Security-Policy',page.csp);c.header('Referrer-Policy','no-referrer');return c.html(page.html)});
 }
 app.get('/health',c=>c.json({ok:true,mode:opts.mode,version:'0.1.0'}));
 app.post('/v1/auth/register',async c=>{let data=await json(c,registerSchema);localLimit('register:'+data.email,8);return c.json(await auth.register(data),201)});
 app.post('/v1/auth/login',async c=>{let data=await json(c,loginSchema);localLimit('login:'+data.email,20);return c.json(await auth.login(data))});
 app.post('/v1/auth/refresh',async c=>c.json(await auth.refresh((await json(c,refreshSchema)).refreshToken)));
 app.post('/v1/auth/logout',async c=>{await auth.logout(bearer(c.req.header('Authorization')));return c.json({ok:true})});
 app.get('/v1/public/businesses/:slug',async c=>c.json(await repository.dispatch('public.profile',null,{slug:slugSchema.parse(c.req.param('slug'))})));
 app.post('/v1/public/businesses/:slug/orders',async c=>{if(!opts.publicOrders)throw new ApiError(503,'Pemesanan online belum dibuka.');const slug=slugSchema.parse(c.req.param('slug'));localLimit('public:'+slug,20);return c.json(await repository.dispatch('public.order',null,{...(await json(c,publicOrderSchema)),slug}),201)});
 app.get('/v1/public/track/:token',async c=>c.json(await repository.dispatch('public.track',null,{token:trackSchema.parse(c.req.param('token'))})));
 app.use('/v1/me',async(c,next)=>{const t=bearer(c.req.header('Authorization'));c.set('token',t);c.set('user',await auth.verify(t));await next()});
 app.use('/v1/businesses/*',async(c,next)=>{const t=bearer(c.req.header('Authorization'));c.set('token',t);c.set('user',await auth.verify(t));await next()});
 app.use('/v1/team/join',async(c,next)=>{const t=bearer(c.req.header('Authorization'));c.set('user',await auth.verify(t));await next()});
 const run=async(action:Action,user:User,data:Record<string,unknown>={})=>repository.dispatch(action,user,data);
 app.get('/v1/me',async c=>c.json(await run('me',c.get('user'))));
 app.post('/v1/businesses',async c=>c.json(await run('business.create',c.get('user'),await json(c,businessSchema)),201));
 app.patch('/v1/businesses/:id',async c=>c.json(await run('business.update',c.get('user'),{...(await json(c,businessUpdateSchema)),businessId:uuidSchema.parse(c.req.param('id'))})));
 app.get('/v1/businesses/:id/services',async c=>c.json(await run('services.list',c.get('user'),{businessId:uuidSchema.parse(c.req.param('id'))})));
 app.post('/v1/businesses/:id/services',async c=>c.json(await run('services.create',c.get('user'),{...(await json(c,serviceSchema)),businessId:uuidSchema.parse(c.req.param('id'))}),201));
 app.patch('/v1/businesses/:id/services/:serviceId',async c=>c.json(await run('services.update',c.get('user'),{...(await json(c,serviceUpdateSchema)),businessId:uuidSchema.parse(c.req.param('id')),serviceId:uuidSchema.parse(c.req.param('serviceId'))})));
 app.get('/v1/businesses/:id/orders',async c=>c.json(await run('orders.list',c.get('user'),{businessId:uuidSchema.parse(c.req.param('id'))})));
 app.post('/v1/businesses/:id/orders',async c=>c.json(await run('orders.create',c.get('user'),{...(await json(c,orderSchema)),businessId:uuidSchema.parse(c.req.param('id'))}),201));
 app.patch('/v1/businesses/:id/orders/:orderId/status',async c=>c.json(await run('orders.status',c.get('user'),{...(await json(c,statusSchema)),businessId:uuidSchema.parse(c.req.param('id')),orderId:uuidSchema.parse(c.req.param('orderId'))})));
 app.patch('/v1/businesses/:id/orders/:orderId/payment',async c=>c.json(await run('orders.payment',c.get('user'),{...(await json(c,paymentSchema)),businessId:uuidSchema.parse(c.req.param('id')),orderId:uuidSchema.parse(c.req.param('orderId'))})));
 app.get('/v1/businesses/:id/summary',async c=>c.json(await run('summary',c.get('user'),{businessId:uuidSchema.parse(c.req.param('id'))})));
 app.get('/v1/businesses/:id/team',async c=>c.json(await run('team.list',c.get('user'),{businessId:uuidSchema.parse(c.req.param('id'))})));
 app.post('/v1/businesses/:id/team/invite',async c=>c.json(await run('team.invite',c.get('user'),{...(await json(c,inviteSchema)),businessId:uuidSchema.parse(c.req.param('id'))}),201));
 app.post('/v1/team/join',async c=>c.json(await run('team.join',c.get('user'),await json(c,joinSchema))));
 return app;
}
