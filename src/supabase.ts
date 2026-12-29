import { ApiError, type Auth, type Repository, type Action, type User, type Session, type AuthResult } from './contracts.ts';
export type SupabaseConfig={SUPABASE_URL:string;SUPABASE_PUBLISHABLE_KEY:string;SUPABASE_SECRET_KEY:string};
type SupaUser={id:string;email?:string;user_metadata?:{name?:string}};
type SupaSession={access_token:string;refresh_token:string;expires_in:number;user:SupaUser};
const asUser=(u:SupaUser):User=>({id:u.id,email:u.email||'',name:u.user_metadata?.name||u.email?.split('@')[0]||'Pengguna'});
const asSession=(s:SupaSession):Session=>({accessToken:s.access_token,refreshToken:s.refresh_token,expiresIn:s.expires_in,user:asUser(s.user)});
export class SupabaseAdapter implements Auth,Repository {
 private config:SupabaseConfig;
 constructor(config:SupabaseConfig){if(!config.SUPABASE_URL||!config.SUPABASE_PUBLISHABLE_KEY||!config.SUPABASE_SECRET_KEY)throw new ApiError(503,'Supabase belum dikonfigurasi.');if(!config.SUPABASE_URL.startsWith('https://'))throw new ApiError(503,'Gunakan URL Supabase HTTPS.');this.config=config}
 private async request(path:string,opts:{method?:string;body?:unknown;token?:string;admin?:boolean}={}){
  const key=opts.admin?this.config.SUPABASE_SECRET_KEY:this.config.SUPABASE_PUBLISHABLE_KEY;
  let res:Response;try{
    res=await fetch(this.config.SUPABASE_URL.replace(/\/$/,'')+path,{method:opts.method||'GET',headers:{apikey:key,...(opts.token?{Authorization:'Bearer '+opts.token}:{}),'Content-Type':'application/json'},body:opts.body!==undefined?JSON.stringify(opts.body):undefined});
  }catch{throw new ApiError(503,'Database sementara tidak dapat dijangkau.')}
  const body=await res.json().catch(()=>null) as any;
  if(!res.ok){
    if(path.startsWith('/rest/')){let message=body?.message;const match=typeof message==='string'&&message.match(/^WL_(400|401|403|404|409|422): (.+)$/);if(match)throw new ApiError(Number(match[1]),match[2]);console.error('Supabase RPC error',body?.code||res.status);throw new ApiError(503,'Database sementara bermasalah.')}
    if(res.status===429)throw new ApiError(429,'Terlalu banyak permintaan. Coba lagi nanti.');
    if(path.includes('/signup'))throw new ApiError(422,'Pendaftaran tidak dapat diproses. Periksa email dan password.');
    throw new ApiError(401,'Sesi atau kredensial tidak valid.');
  }
  return body;
 }
 async register(input:{email:string;password:string;name:string}):Promise<AuthResult>{
  const data=await this.request('/auth/v1/signup',{method:'POST',body:{email:input.email,password:input.password,data:{name:input.name}}});
  return {session:data?.access_token?asSession(data):null,needsVerification:!data?.access_token}
 }
 async login(input:{email:string;password:string}){return asSession(await this.request('/auth/v1/token?grant_type=password',{method:'POST',body:input}))}
 async refresh(token:string){return asSession(await this.request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:token}}))}
 async verify(token:string){return asUser(await this.request('/auth/v1/user',{token}))}
 async logout(token:string){await this.request('/auth/v1/logout',{method:'POST',token})}
 async dispatch(action:Action,user:User|null,data:Record<string,unknown>){return this.request('/rest/v1/rpc/washloka_dispatch',{method:'POST',admin:true,body:{p_action:action,p_uid:user?.id||null,p_data:data}})}
}
