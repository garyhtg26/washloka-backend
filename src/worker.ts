import { createApi } from './api.ts';
import { SupabaseAdapter, type SupabaseConfig } from './supabase.ts';
type Env=SupabaseConfig&{APP_ORIGINS?:string;PUBLIC_ORDERS_ENABLED?:string;DOCS_ENABLED?:string};
export default {
 async fetch(request:Request,env:Env):Promise<Response>{
   if(new URL(request.url).pathname==='/health')return Response.json({ok:true,mode:'production',version:'0.1.0'});
   try{
     const adapter=new SupabaseAdapter(env);
     return await createApi(adapter,adapter,{mode:'production',origins:(env.APP_ORIGINS||'').split(',').map(s=>s.trim()).filter(Boolean),publicOrders:env.PUBLIC_ORDERS_ENABLED==='true',docs:env.DOCS_ENABLED==='true'}).fetch(request);
   }catch{return Response.json({error:'Backend belum dikonfigurasi.'},{status:503})}
 }
};
