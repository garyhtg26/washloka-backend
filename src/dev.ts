import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { DevStore } from './dev-store.ts';
import { createApi } from './api.ts';
const port=Number(process.env.PORT||8787);
const host=process.env.HOST||'127.0.0.1';
const store=new DevStore(resolve(process.env.DEV_DB||'.data/demo.json'));
if(process.env.SEED_DEMO!=='false')await store.seed();
const app=createApi(store,store,{mode:'development',publicOrders:true});
const server=createServer(async(req,res)=>{
 try{
  const chunks:Buffer[]=[];let size=0;
  for await(const chunk of req){size+=chunk.length;if(size>32768){res.writeHead(413,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Request terlalu besar.'}));return}chunks.push(chunk)}
  const headers=new Headers();for(const [k,v] of Object.entries(req.headers)){if(Array.isArray(v))v.forEach(x=>headers.append(k,x));else if(v)headers.set(k,v)}
  const method=req.method||'GET';
  const init:RequestInit={method,headers};
  if(!['GET','HEAD'].includes(method))init.body=Buffer.concat(chunks);
  const response=await app.fetch(new Request('http://localhost:'+port+(req.url||'/'),init));
  res.statusCode=response.status;response.headers.forEach((v,k)=>res.setHeader(k,v));
  res.end(Buffer.from(await response.arrayBuffer()));
 }catch(err){console.error('Local development request failed',err instanceof Error?err.name:'unknown');res.writeHead(500,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Server lokal bermasalah.'}))}
});
server.listen(port,host,()=>console.log('Washloka API (development only) http://'+host+':'+port));
