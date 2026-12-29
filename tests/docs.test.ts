import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createApi } from '../src/api.ts';
import { DevStore } from '../src/dev-store.ts';
import { createOpenApi } from '../src/openapi.ts';
import { DOCS_LOGO, DOCS_FAVICON } from '../src/docs-brand.ts';
import {
 registerSchema,loginSchema,refreshSchema,businessSchema,businessUpdateSchema,serviceSchema,
 serviceUpdateSchema,orderSchema,publicOrderSchema,statusSchema,paymentSchema,inviteSchema,joinSchema,
} from '../src/contracts.ts';
const newApi=(mode:'development'|'production',docs=false)=>{const db=new DevStore();return createApi(db,db,{mode,docs,publicOrders:mode==='development'})};

test('OpenAPI covers every implemented API method; references, params and examples are valid',async()=>{
 const app=newApi('development');
 const response=await app.request('/openapi.json');
 assert.equal(response.status,200);
 const spec=await response.json() as ReturnType<typeof createOpenApi>;
 const expected=app.routes.filter(r=>['GET','POST','PATCH'].includes(r.method)&&!['/docs','/docs/offline','/openapi.json'].includes(r.path))
 .map(r=>r.method+' '+r.path.replace(/:([a-zA-Z0-9_]+)/g,'{$1}')).sort();
 const actual=Object.entries(spec.paths).flatMap(([path,methods])=>Object.keys(methods).map(method=>method.toUpperCase()+' '+path)).sort();
 assert.deepEqual(actual,expected);
 const validators={RegisterRequest:registerSchema,LoginRequest:loginSchema,RefreshRequest:refreshSchema,BusinessRequest:businessSchema,BusinessUpdate:businessUpdateSchema,ServiceRequest:serviceSchema,ServiceUpdate:serviceUpdateSchema,OrderRequest:orderSchema,PublicOrderRequest:publicOrderSchema,StatusUpdate:statusSchema,PaymentUpdate:paymentSchema,InviteRequest:inviteSchema,JoinRequest:joinSchema};
 const ids=new Set<string>();
 for(const [path,methods] of Object.entries(spec.paths)){
  for(const [,op] of Object.entries(methods)){
   assert.ok(!ids.has(op.operationId),'duplicate operation ID '+op.operationId);ids.add(op.operationId);
   assert.deepEqual((op.parameters||[]).map(p=>p.name).sort(),[...path.matchAll(/\{(.*?)\}/g)].map(m=>m[1]).sort());
   const auth=path.startsWith('/v1/businesses')||['/v1/me','/v1/team/join','/v1/auth/logout'].includes(path);
   assert.equal(op.security.length>0,auth,path);
   if(op.requestBody){
    const body=op.requestBody.content['application/json'];
    const key=body.schema.$ref.split('/').pop() as keyof typeof validators;
    assert.ok(validators[key],key);
    assert.equal(validators[key].safeParse(body.example).success,true,op.operationId);
   }
   assert.ok(op.responses['200']||op.responses['201']);
  }
 }
 function checkRefs(value:unknown){
  if(!value||typeof value!=='object')return;
  for(const [key,v] of Object.entries(value)){
   if(key==='$ref'){assert.equal(typeof v,'string');const name=String(v).split('/').pop()!;assert.ok(name in spec.components.schemas,String(v))}
   else checkRefs(v);
  }
 }
 checkRefs(spec);
 assert.equal(Object.keys(spec.paths).length,21);
 assert.equal(ids.size,23);
 assert.deepEqual(JSON.parse(readFileSync(new URL('../docs/openapi.json',import.meta.url),'utf8')),spec,'Regenerate docs after API spec changes');
});

test('Scalar local reference, offline fallback and production visibility',async()=>{
 const local=newApi('development');
 const root=await (await local.request('/')).json() as {docs:string;openapi:string};
 assert.equal(root.docs,'/docs');
 assert.equal(root.openapi,'/openapi.json');
 const page=await local.request('/docs');
 assert.equal(page.status,200);
 assert.match(page.headers.get('content-security-policy')||'',/connect-src 'self'/);
 const html=await page.text();
 assert.match(html,/api-reference@1\.89\.0/);
 assert.match(html,/Scalar\.createApiReference/);
 assert.match(html,/"persistAuth":false/);
 assert.doesNotMatch(html,/proxy\.scalar\.com/);
 const offline=await local.request('/docs/offline');
 assert.equal(offline.status,200);
 const offlineHtml=await offline.text();
 assert.doesNotMatch(offlineHtml,/<script/);
 for(const methods of Object.values(createOpenApi().paths))for(const op of Object.values(methods))assert.ok(offlineHtml.includes('id="'+op.operationId+'"'));
 const production=newApi('production');
 assert.equal((await production.request('/docs')).status,404);
 assert.equal((await production.request('/openapi.json')).status,404);
 const enabled=newApi('production',true);
 const productionPage=await enabled.request('/docs');
 assert.equal(productionPage.status,200);
 const productionHtml=await productionPage.text();
 assert.doesNotMatch(productionHtml,/<script|WashlokaDemo2026!/);
 assert.ok(productionHtml.includes('src="'+DOCS_LOGO+'" alt="Washloka"'));
 assert.ok(productionHtml.includes('href="'+DOCS_FAVICON+'"'));
 assert.match(productionPage.headers.get('content-security-policy')||'',/img-src 'self' data:/);
 assert.ok(offlineHtml.includes(DOCS_LOGO));
 const prodSpec=await (await enabled.request('/openapi.json')).text();
 assert.doesNotMatch(prodSpec,/WashlokaDemo2026!/);
 assert.match(prodSpec,/Pemesanan online dinonaktifkan/);
 const standalone=readFileSync(new URL('../docs/reference.html',import.meta.url),'utf8');
 assert.match(standalone,/href="openapi\.json"/);
 assert.doesNotMatch(standalone,/<script|href="\/openapi.json"/);
});
