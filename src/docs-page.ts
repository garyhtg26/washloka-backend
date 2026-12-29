import { createOpenApi, type OpenApiDocument } from './openapi.ts';
import { DOCS_LOGO, DOCS_FAVICON } from './docs-brand.ts';

const SCALAR_URL='https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.89.0';
const esc=(v:unknown)=>String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const json=(v:unknown)=>esc(JSON.stringify(v,null,2));
function fallback(doc:OpenApiDocument,interactive:boolean,standalone:boolean){
 const specHref=standalone?'openapi.json':'/openapi.json';
 const groups=doc.tags.map((tag,i)=>({
  name:tag.name,description:tag.description,id:'section-'+i,
  entries:Object.entries(doc.paths).flatMap(([path,methods])=>Object.entries(methods)
   .filter(([,op])=>op.tags.includes(tag.name)).map(([method,op])=>({method,path,op}))),
 }));
 return `<div id="fallback" class="reference">
 <aside class="sidebar">
  <a class="brand" href="${standalone?'#':'/docs'}" aria-label="Washloka Developers"><img src="${DOCS_LOGO}" alt="Washloka" width="156" height="37"><span>Developers</span></a>
  <nav aria-label="API sections">${groups.map(g=>`<a href="#${g.id}">${esc(g.name)}</a>`).join('')}</nav>
  <a class="download" href="${specHref}" download="washloka-openapi.json">Download OpenAPI JSON</a>
 </aside>
 <main class="main">
  <div class="top"><span class="version">v${esc(doc.info.version)}</span><a href="${specHref}">OpenAPI 3.0 ↗</a></div>
  <h1>Washloka API</h1><p class="lead">Referensi API untuk aplikasi bisnis, portal pemilik, dan pelanggan Washloka.</p>
  <div class="intro"><h2>Authentication</h2><p>Daftar atau login, ambil <code>accessToken</code>, lalu kirim <code>Authorization: Bearer &lt;token&gt;</code>. Gunakan <code>GET /v1/me</code> untuk mendapatkan ID usaha dan role.</p>
  <p>${interactive?'Mode development. Gunakan akun demo owner atau staff dengan data sintetis. Jika Scalar tidak tampil, referensi offline ini tetap dapat digunakan.':standalone?'Referensi offline. Buka OpenAPI JSON untuk skema lengkap, atau jalankan backend dan buka /docs untuk mencoba request.':'Referensi read-only. Jangan gunakan token produksi pada dokumentasi atau alat yang tidak tepercaya.'}</p></div>
  ${groups.map(g=>`<section id="${g.id}"><h2>${esc(g.name)}</h2><p class="description">${esc(g.description)}</p>
   ${g.entries.map(({method,path,op})=>`<details id="${esc(op.operationId)}">
    <summary><span class="method ${esc(method)}">${esc(method.toUpperCase())}</span><div><div class="endpoint">${esc(path)}</div><div class="operation">${esc(op.summary)}</div></div><span class="chevron" aria-hidden="true">+</span></summary>
    <div class="detail"><p>${esc(op.description)}</p><p class="auth">${op.security.length?'Bearer token diperlukan':'Tidak memerlukan login'}</p>
     ${op.parameters?.length?`<h3>Path parameters</h3><ul>${op.parameters.map(p=>`<li><code>${esc(p.name)}</code> — ${esc(p.description)}</li>`).join('')}</ul>`:''}
     ${op.requestBody?`<h3>JSON request</h3><pre><code>${json(op.requestBody.content['application/json'].example)}</code></pre>`:''}
     ${Object.entries(op.responses).filter(([code])=>code==='200'||code==='201').map(([code,response])=>{
      const r=response as {description:string;content:{'application/json':{example:unknown}}};
      return `<h3>Response <span class="status">${esc(code)}</span></h3><pre><code>${json(r.content['application/json'].example)}</code></pre>`;
     }).join('')}
     <h3>Error responses</h3><ul>${Object.entries(op.responses).filter(([code])=>Number(code)>=400).map(([code,response])=>`<li><code>${esc(code)}</code> — ${esc((response as {description:string}).description)}</li>`).join('')}</ul>
    </div>
   </details>`).join('')}</section>`).join('')}
  <footer>Revisi skema dan contoh lengkap tersedia di <a href="${specHref}">OpenAPI JSON</a>.</footer>
 </main>
 </div>`;
}

export function docsPage(mode:'development'|'production',publicOrders:boolean,offline=false,standalone=false){
 const interactive=mode==='development'&&!offline&&!standalone;
 const doc=createOpenApi(mode,publicOrders);
 const nonce=crypto.randomUUID().replace(/-/g,'');
 // Same-origin test requests; no hosted API proxy, no credential persistence.
 const config={
  url:'/openapi.json',theme:'purple',layout:'modern',forceDarkModeState:'light',
  persistAuth:false,persistSelectedClient:false,telemetry:false,hideOpenInAiLinks:true,
  hideClientButton:true,defaultHttpClient:{targetKey:'shell',clientKey:'curl'},
  customCss:'.light-mode { --scalar-color-accent: #7137e8; --scalar-background-accent: #f4eeff; --scalar-background-1: #ffffff; }',
 };
 const html=`<!doctype html>
<html lang="id"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><title>Washloka API · Developer Reference</title>
<link rel="icon" type="image/svg+xml" href="${DOCS_FAVICON}">
<style>
:root{color-scheme:light;font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#171717;background:#fff}
body{margin:0}[hidden]{display:none!important}*{box-sizing:border-box}a{color:#7137e8;text-decoration:none}a:hover{text-decoration:underline}
.reference{max-width:1310px;margin:auto;display:grid;grid-template-columns:240px minmax(0,1fr)}
.sidebar{position:sticky;top:0;height:100vh;padding:32px 22px;border-right:1px solid #e8e6eb;display:flex;flex-direction:column;gap:28px;background:#faf9fc}
.brand{display:block;color:#4c24a8}.brand:hover{text-decoration:none}.brand img{display:block;width:156px;max-width:100%;height:auto}.brand span{display:block;font-size:12px;letter-spacing:0;color:#71717a;font-weight:500;margin-top:7px}
nav{display:grid;gap:4px}nav a{padding:9px 10px;border-radius:7px;font-size:14px;color:#4b4853}nav a:hover{background:#f4eeff;color:#4c24a8;text-decoration:none}
.download{margin-top:auto;font-size:13px;font-weight:600}.main{width:100%;max-width:960px;padding:32px 44px 60px}
.top{display:flex;align-items:center;justify-content:space-between;font-size:13px}.version{padding:5px 9px;border:1px solid #e4d9ff;border-radius:7px;background:#f4eeff;color:#4c24a8;font-weight:600}
h1{font-size:42px;line-height:1.1;letter-spacing:-2px;margin:34px 0 12px}h2{font-size:23px;letter-spacing:-.6px;margin:0 0 8px}h3{font-size:13px;margin:18px 0 8px}
.lead{font-size:17px;line-height:1.6;color:#71717a;margin:0 0 28px}.intro{padding:20px 22px;border:1px solid #e8e6eb;border-radius:12px;background:#faf9fc}.intro p,.detail p,.description{font-size:14px;line-height:1.65;color:#56545d;margin:8px 0}
section{scroll-margin-top:24px;margin-top:38px}details{margin-top:9px;border:1px solid #e8e6eb;border-radius:10px;overflow:hidden}
summary{padding:15px 14px;display:flex;align-items:center;gap:13px;cursor:pointer;list-style:none}summary::-webkit-details-marker{display:none}summary:focus-visible,a:focus-visible{outline:2px solid #7137e8;outline-offset:2px}
.method{font:700 11px/1 system-ui,sans-serif;letter-spacing:.4px;min-width:58px;text-align:center;padding:9px 5px;border-radius:6px}.get{color:#126342;background:#e9f6ee}.post{color:#4c24a8;background:#f4eeff}.patch{color:#955b06;background:#fff2d9}
.endpoint{font:600 13px/1.6 ui-monospace,SFMono-Regular,monospace;overflow-wrap:anywhere}.operation{font-size:12px;color:#71717a}.chevron{margin-left:auto;color:#71717a;font-size:19px}details[open] .chevron{transform:rotate(45deg)}
.detail{border-top:1px solid #e8e6eb;padding:16px 18px 20px}.auth{font-weight:600;color:#4c24a8!important}
pre{background:#f7f6fa;border:1px solid #e8e6eb;border-radius:7px;padding:13px;overflow-x:auto;font-size:12px;line-height:1.6}code{font-family:ui-monospace,SFMono-Regular,monospace;overflow-wrap:anywhere}li{font-size:13px;color:#56545d;line-height:1.7}.status{color:#126342}footer{border-top:1px solid #e8e6eb;margin-top:40px;padding-top:18px;font-size:13px;color:#71717a}
@media(max-width:780px){.reference{display:block}.sidebar{height:auto;position:static;padding:20px;border-right:0;border-bottom:1px solid #e8e6eb;gap:12px}nav{display:none}.main{padding:22px}h1{font-size:35px}summary{gap:9px;padding:12px}.endpoint{font-size:11px}.method{min-width:50px}.download{margin-top:0}}
</style></head><body>
${fallback(doc,interactive,standalone)}<div id="app"></div>
${interactive?`<script src="${SCALAR_URL}" defer></script>
<script nonce="${nonce}">window.addEventListener('load', function () {
if (!window.Scalar || typeof window.Scalar.createApiReference !== 'function') return;
try {
  window.Scalar.createApiReference('#app', ${JSON.stringify(config)});
  // Keep the offline content accessible until Scalar actually mounts.
  const root=document.getElementById('app');
  const fallback=document.getElementById('fallback');
  const observer=new MutationObserver(function(){
    if(root.textContent.includes('Washloka API')){
      fallback.hidden=true;observer.disconnect();
    }
  });
  observer.observe(root,{childList:true,subtree:true,characterData:true});
  setTimeout(function(){if(root.textContent.includes('Washloka API')){fallback.hidden=true;observer.disconnect()}},200);
} catch (error) { console.warn('Scalar unavailable; using offline reference.'); }
});</script>`:''}
</body></html>`;
 const csp=[
  "default-src 'self'","base-uri 'none'","object-src 'none'","frame-ancestors 'none'","form-action 'self'",
  interactive?`script-src 'self' 'nonce-${nonce}' https://cdn.jsdelivr.net`:"script-src 'none'",
  "style-src 'self' 'unsafe-inline'", "connect-src 'self'","img-src 'self' data: blob:","font-src 'self' data:","worker-src 'self' blob:",
 ].join('; ');
 return {html,csp};
}
