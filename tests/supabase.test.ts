import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SupabaseAdapter} from '../src/supabase.ts';

test('modern Supabase keys use apikey only; JWT identity uses Authorization',async()=>{
 const original=globalThis.fetch;
 const calls:Headers[]=[];
 globalThis.fetch=async(_url,init)=>{calls.push(new Headers(init?.headers));return Response.json({id:'test-id',email:'test@example.invalid',user_metadata:{name:'Test'},access_token:'access',refresh_token:'refresh',expires_in:3600,user:{id:'test-id',email:'test@example.invalid'}})};
 try{
  const adapter=new SupabaseAdapter({SUPABASE_URL:'https://example.invalid',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',SUPABASE_SECRET_KEY:'sb_secret_test'});
  await adapter.login({email:'test@example.invalid',password:'test-password'});
  await adapter.verify('user-access-jwt');
  await adapter.dispatch('public.profile',null,{slug:'test'});
  assert.equal(calls[0].get('apikey'),'sb_publishable_test');
  assert.equal(calls[0].get('authorization'),null);
  assert.equal(calls[1].get('apikey'),'sb_publishable_test');
  assert.equal(calls[1].get('authorization'),'Bearer user-access-jwt');
  assert.equal(calls[2].get('apikey'),'sb_secret_test');
  assert.equal(calls[2].get('authorization'),null);
 }finally{globalThis.fetch=original}
});
