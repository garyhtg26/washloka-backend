import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import {
 registerSchema, loginSchema, refreshSchema, businessSchema, businessUpdateSchema,
 serviceSchema, serviceUpdateSchema, orderSchema, publicOrderSchema, statusSchema,
 paymentSchema, inviteSchema, joinSchema, uuidSchema, slugSchema, trackSchema,
} from './contracts.ts';

// OpenAPI 3.0 request schemas generated directly from the same Zod validators as the handlers.
const schema = (s: z.ZodTypeAny) => zodToJsonSchema(s,{
 target:'openApi3', $refStrategy:'none', effectStrategy:'input',
 removeAdditionalStrategy:'strict',
});
const ref=(name:string)=>({'$ref':'#/components/schemas/'+name});
const array=(name:string)=>({type:'array',items:ref(name)});
const uuid=z.string().uuid(), date=z.string().datetime({offset:true});
const idr=z.number().int().nonnegative();
const status=z.enum(['pending','received','processing','ready','completed','cancelled']);
const payment=z.enum(['unpaid','partial','paid']);
const role=z.enum(['owner','staff']);
const user=z.object({id:uuid,email:z.string().email(),name:z.string()});
const session=z.object({accessToken:z.string(),refreshToken:z.string(),expiresIn:z.number().int(),user});
const business=z.object({id:uuid,name:z.string(),category:businessSchema.shape.category,slug:slugSchema,phone:z.string(),address:z.string(),city:z.string(),logoUrl:z.string().url().nullable(),plan:z.enum(['free','business']),createdAt:date});
const membership=z.object({business,role});
const service=z.object({id:uuid,businessId:uuid,name:z.string(),unit:serviceSchema.shape.unit,price:idr,active:z.boolean()});
const lineItem=z.object({serviceId:uuid,name:z.string(),unit:serviceSchema.shape.unit,quantity:z.number(),unitPrice:idr,subtotal:idr});
const order=z.object({id:uuid,businessId:uuid,code:z.string(),customerName:z.string(),customerPhone:z.string().nullable(),source:z.enum(['pos','online']),status,paymentStatus:payment,paidAmount:idr,total:idr,items:z.array(lineItem),note:z.string(),createdAt:date,updatedAt:date});
const summary=z.object({orderCount:idr,activeCount:idr,onlineCount:idr,todayCount:idr,todayOrderValue:idr.nullable(),readyCount:idr});
const publicProfile=z.object({business:business.omit({plan:true,createdAt:true}),services:z.array(service)});
const tracking=z.object({code:z.string(),status,total:idr,paymentStatus:payment,businessName:z.string(),updatedAt:date});
const teamMember=z.object({id:uuid,name:z.string(),email:z.string().email(),role});
const invite=z.object({code:z.string(),expiresAt:date});
const publicOrder=z.object({code:z.string(),total:idr,status,trackingToken:z.string()});
const schemas={
 ApiInfo:schema(z.object({name:z.string(),version:z.string(),health:z.string(),docs:z.string().optional(),openapi:z.string().optional()})),
 Health:schema(z.object({ok:z.boolean(),mode:z.enum(['development','production']),version:z.string()})),
 Ok:schema(z.object({ok:z.boolean()})),
 Error:schema(z.object({error:z.string(),fields:z.array(z.object({field:z.string(),message:z.string()})).optional()})),
 RegisterRequest:schema(registerSchema), LoginRequest:schema(loginSchema), RefreshRequest:schema(refreshSchema),
 RegisterResponse:schema(z.object({session:session.nullable(),needsVerification:z.boolean()})), Session:schema(session),
 User:schema(user), Me:schema(z.object({user,memberships:z.array(membership)})),
 BusinessRequest:schema(businessSchema), BusinessUpdate:schema(businessUpdateSchema), Business:schema(business), Membership:schema(membership),
 ServiceRequest:schema(serviceSchema), ServiceUpdate:schema(serviceUpdateSchema), Service:schema(service),
 OrderRequest:schema(orderSchema), Order:schema(order), StatusUpdate:schema(statusSchema), PaymentUpdate:schema(paymentSchema),
 Summary:schema(summary), TeamMember:schema(teamMember), InviteRequest:schema(inviteSchema), Invite:schema(invite),
 JoinRequest:schema(joinSchema), PublicProfile:schema(publicProfile), PublicOrderRequest:schema(publicOrderSchema),
 PublicOrder:schema(publicOrder), Tracking:schema(tracking),
};

const businessId='11111111-1111-4111-8111-111111111111';
const serviceId='22222222-2222-4222-8222-222222222222';
const orderId='33333333-3333-4333-8333-333333333333';
const requestId='44444444-4444-4444-8444-444444444444';
const sampleDate='2026-01-15T08:00:00.000Z';
const sampleBusiness={id:businessId,name:'Contoh Laundry',category:'laundry',slug:'contoh-laundry-111111',phone:'081234567890',address:'Jl. Contoh No. 1',city:'Bogor',logoUrl:null,plan:'free',createdAt:sampleDate};
const sampleService={id:serviceId,businessId,name:'Cuci kiloan',unit:'kg',price:8000,active:true};
const sampleUser={id:'55555555-5555-4555-8555-555555555555',name:'Pengguna Demo',email:'demo@example.com'};
const sampleSession={accessToken:'ACCESS_TOKEN_CONTOH',refreshToken:'REFRESH_TOKEN_CONTOH',expiresIn:3600,user:sampleUser};
const sampleMembership={business:sampleBusiness,role:'owner'};
const sampleOrder={id:orderId,businessId,code:'WL-33333333',customerName:'Pelanggan Demo',customerPhone:'081234567899',source:'pos',status:'received',paymentStatus:'partial',paidAmount:10000,total:20000,items:[{serviceId,name:'Cuci kiloan',unit:'kg',quantity:2.5,unitPrice:8000,subtotal:20000}],note:'',createdAt:sampleDate,updatedAt:sampleDate};
const sampleInvite='contoh-kode-undangan-tidak-aktif';
const sampleTrack='contoh-token-tracking-tidak-aktif-12345';
const pathParams={
 id:{name:'id',in:'path',required:true,description:'ID usaha dari GET /v1/me.',schema:schema(uuidSchema),example:businessId},
 serviceId:{name:'serviceId',in:'path',required:true,description:'ID layanan dari daftar layanan.',schema:schema(uuidSchema),example:serviceId},
 orderId:{name:'orderId',in:'path',required:true,description:'ID pesanan dari daftar pesanan.',schema:schema(uuidSchema),example:orderId},
 slug:{name:'slug',in:'path',required:true,description:'Slug profil publik usaha.',schema:schema(slugSchema),example:sampleBusiness.slug},
 token:{name:'token',in:'path',required:true,description:'Token tracking yang dikembalikan saat membuat pesanan online. Jangan dibagikan ke pihak lain.',schema:schema(trackSchema),example:sampleTrack},
};
const errors:Record<number,string>={
 400:'JSON tidak valid.',401:'Sesi atau kredensial tidak valid.',403:'Tidak memiliki izin mengakses usaha atau tindakan ini.',
 404:'Data tidak ditemukan.',409:'Konflik dengan data atau status saat ini.',413:'Request terlalu besar (maksimum 32 KiB).',
 422:'Data tidak memenuhi validasi.',429:'Terlalu banyak permintaan.',500:'Gangguan server.',503:'Layanan sementara tidak tersedia atau pemesanan online belum dibuka.',
};
const errorResponse=(code:number)=>({description:errors[code],content:{'application/json':{schema:ref('Error'),example:code===422?{error:'Periksa data yang dimasukkan.',fields:[{field:'name',message:'Nilai tidak valid'}]}:{error:errors[code]}}}});
type Operation={
 tag:string; id:string; summary:string; description:string; response:string;
 example:unknown; body?:string; input?:unknown; status?:200|201; auth?:boolean;
 params?:Array<keyof typeof pathParams>; errors?:number[]; list?:boolean;
};
function operation(o:Operation){
 const responses:Record<string,unknown>={ [o.status||200]:{description:o.status===201?'Data dibuat.':'Berhasil.',content:{'application/json':{schema:o.list?array(o.response):ref(o.response),example:o.example}}}};
 const codes=new Set([500,503,...(o.auth?[401]:[]),...(o.body?[400,413,422]:[]),...(o.errors||[])]);
 for(const code of codes)responses[String(code)]=errorResponse(code);
 return {
  tags:[o.tag],operationId:o.id,summary:o.summary,description:o.description,
  security:o.auth?[{bearerAuth:[]}]:[],
  ...(o.params?.length?{parameters:o.params.map(p=>pathParams[p])}:{}),
  ...(o.body?{requestBody:{required:true,content:{'application/json':{schema:ref(o.body),example:o.input}}}}:{}),
  responses,
 };
}

const posInput={customerName:'Pelanggan Demo',customerPhone:'081234567899',items:[{serviceId,quantity:2.5}],paidAmount:10000,note:'',clientRequestId:requestId};
const guestInput={customerName:'Pelanggan Demo',customerPhone:'081234567899',items:[{serviceId,quantity:2.5}],note:'',clientRequestId:requestId};
const {plan:_plan,createdAt:_createdAt,...samplePublicBusiness}=sampleBusiness;
export function createOpenApi(mode:'development'|'production'='development',publicOrders=true){
 const isDev=mode==='development';
 return {
  openapi:'3.0.3',
  info:{title:'Washloka API',version:'0.1.0',
   description:[
    'API bersama untuk Washloka Business, portal web pemilik, dan layanan pelanggan.',
    '## Mulai dari sini',
    '1. Daftar atau masuk melalui Authentication. Salin `accessToken` dari respons.',
    '2. Untuk endpoint privat, gunakan Bearer Authentication dengan token tersebut (tanpa awalan Bearer pada kolom token).',
    '3. Panggil GET /v1/me untuk mendapatkan ID usaha dan role. Gunakan ID asli dari respons, bukan UUID contoh di dokumentasi.',
    '4. Buat layanan, lalu buat pesanan kasir atau online. Gunakan UUID permintaan baru untuk setiap pesanan baru; gunakan kembali UUID yang sama saat retry.',
    '## Aturan bisnis',
    '- Pemilik (owner) mengelola profil, layanan, tim, dan ringkasan nilai pesanan. Karyawan (staff) menangani kasir dan perubahan status.',
    '- Semua nominal dalam rupiah bulat. Server menghitung harga dari katalog saat transaksi dibuat.',
    '- Status pesanan: pending → received → processing → ready → completed; pending atau received hanya boleh dibatalkan jika belum dibayar.',
    '- Pembayaran terpisah: unpaid, partial, paid. paidAmount adalah jumlah kumulatif, bukan nominal tambahan.',
    isDev?'## Development\nGunakan data sintetis saja. Login demo lokal: owner@demo.washloka.local atau staff@demo.washloka.local, password WashlokaDemo2026! (jika seed demo aktif). Token dan ID contoh adalah placeholder. Jangan masukkan kredensial produksi.':'## Production\nContoh token dan ID adalah placeholder. Jangan masukkan kredensial produksi pada dokumentasi.',
    publicOrders?'Pemesanan online aktif pada environment ini.':'Pemesanan online dinonaktifkan pada environment ini sampai proteksi penyalahgunaan tersedia.',
   ].join('\n\n')},
  servers:[{url:'/',description:isDev?'Local development':'Washloka API'}],
  tags:[
   {name:'System',description:'Informasi versi dan status API.'},
   {name:'Authentication',description:'Registrasi, sesi, login, dan profil akun.'},
   {name:'Business',description:'Onboarding dan profil usaha.'},
   {name:'Services',description:'Daftar layanan dan harga.'},
   {name:'Orders & POS',description:'Kasir, pesanan, status, dan pembayaran.'},
   {name:'Dashboard',description:'Ringkasan operasional usaha.'},
   {name:'Team',description:'Karyawan dan kode undangan.'},
   {name:'Public & Customer',description:'Profil usaha publik, pemesanan, dan tracking pelanggan.'},
  ],
  paths:{
   '/':{get:operation({tag:'System',id:'getApiInfo',summary:'Informasi API',description:'Lihat nama, versi, dan endpoint kesehatan API.',response:'ApiInfo',example:{name:'Washloka API',version:'0.1.0',health:'/health',docs:'/docs',openapi:'/openapi.json'}})},
   '/health':{get:operation({tag:'System',id:'getHealth',summary:'Periksa kesehatan',description:'Memeriksa apakah API merespons. Tidak menjamin koneksi database production tersedia.',response:'Health',example:{ok:true,mode,version:'0.1.0'}})},
   '/v1/auth/register':{post:operation({tag:'Authentication',id:'register',summary:'Daftar akun',description:'Daftar menggunakan email dan password. Production dapat meminta verifikasi email; ketika needsVerification true, session bernilai null.',body:'RegisterRequest',input:{name:'Pengguna Demo',email:'demo@example.com',password:'ContohPassword123!'},response:'RegisterResponse',example:{session:sampleSession,needsVerification:false},status:201,errors:[409,429]})},
   '/v1/auth/login':{post:operation({tag:'Authentication',id:'login',summary:'Masuk',description:'Mendapat accessToken dan refreshToken untuk mengakses endpoint privat.',body:'LoginRequest',input:isDev?{email:'owner@demo.washloka.local',password:'WashlokaDemo2026!'}:{email:'demo@example.com',password:'ContohPassword123!'},response:'Session',example:sampleSession,errors:[401,429]})},
   '/v1/auth/refresh':{post:operation({tag:'Authentication',id:'refreshSession',summary:'Perbarui sesi',description:'Gunakan refreshToken yang valid. Simpan token baru yang dikembalikan, jangan terus memakai token lama.',body:'RefreshRequest',input:{refreshToken:'REFRESH_TOKEN_CONTOH'},response:'Session',example:sampleSession,errors:[401,429]})},
   '/v1/auth/logout':{post:operation({tag:'Authentication',id:'logout',summary:'Keluar',description:'Mengakhiri sesi pengguna. Token dikirim melalui header Authorization.',auth:true,response:'Ok',example:{ok:true},errors:[429]})},
   '/v1/me':{get:operation({tag:'Authentication',id:'getMe',summary:'Profil akun dan usaha',description:'Mengembalikan pengguna dan daftar membership usaha. Membership kosong jika belum membuat atau bergabung dengan usaha.',auth:true,response:'Me',example:{user:sampleUser,memberships:[sampleMembership]}})},
   '/v1/businesses':{post:operation({tag:'Business',id:'createBusiness',summary:'Daftarkan usaha',description:'Membuat usaha dan menjadikan akun sebagai owner. Satu akun hanya dapat menjadi anggota satu usaha pada versi ini. Logo opsional berupa URL HTTPS.',auth:true,body:'BusinessRequest',input:{name:sampleBusiness.name,category:'laundry',phone:sampleBusiness.phone,address:sampleBusiness.address,city:sampleBusiness.city,logoUrl:null},response:'Membership',example:sampleMembership,status:201,errors:[409]})},
   '/v1/businesses/{id}':{patch:operation({tag:'Business',id:'updateBusiness',summary:'Ubah profil usaha',description:'Khusus owner. Semua field opsional; kategori tidak dapat diubah lewat endpoint ini. logoUrl harus HTTPS atau null.',auth:true,params:['id'],body:'BusinessUpdate',input:{name:'Contoh Laundry Baru',address:'Jl. Contoh No. 2'},response:'Business',example:{...sampleBusiness,name:'Contoh Laundry Baru',address:'Jl. Contoh No. 2'},errors:[403,404]})},
   '/v1/businesses/{id}/services':{
    get:operation({tag:'Services',id:'listServices',summary:'Daftar layanan',description:'Owner atau staff dapat melihat layanan aktif dan nonaktif.',auth:true,params:['id'],response:'Service',list:true,example:[sampleService],errors:[403,404,422]}),
    post:operation({tag:'Services',id:'createService',summary:'Tambah layanan',description:'Khusus owner. Harga merupakan rupiah per satuan layanan (kg, item, vehicle, visit).',auth:true,params:['id'],body:'ServiceRequest',input:{name:'Cuci kiloan',unit:'kg',price:8000},response:'Service',example:sampleService,status:201,errors:[403,404]}),
   },
   '/v1/businesses/{id}/services/{serviceId}':{patch:operation({tag:'Services',id:'updateService',summary:'Ubah layanan',description:'Khusus owner. Ubah harga, nama, satuan, atau status aktif. Harga pesanan yang sudah dibuat tidak berubah.',auth:true,params:['id','serviceId'],body:'ServiceUpdate',input:{price:9000,active:true},response:'Service',example:{...sampleService,price:9000},errors:[403,404]})},
   '/v1/businesses/{id}/orders':{
    get:operation({tag:'Orders & POS',id:'listOrders',summary:'Daftar pesanan',description:'Maksimal 200 pesanan terbaru, termasuk pesanan kasir dan online. Owner atau staff.',auth:true,params:['id'],response:'Order',example:[sampleOrder],list:true,errors:[403,404,422]}),
    post:operation({tag:'Orders & POS',id:'createPosOrder',summary:'Buat pesanan kasir',description:'Status awal received. Harga dihitung server. Maksimal 3 desimal untuk kg; satuan lain harus bilangan bulat. Gunakan clientRequestId baru untuk pesanan baru, sama untuk retry. paidAmount tidak boleh melebihi total.',auth:true,params:['id'],body:'OrderRequest',input:posInput,response:'Order',example:sampleOrder,status:201,errors:[403,404,409]}),
   },
   '/v1/businesses/{id}/orders/{orderId}/status':{patch:operation({tag:'Orders & POS',id:'updateOrderStatus',summary:'Ubah status pesanan',description:'Urutan: pending → received → processing → ready → completed. Pembatalan hanya untuk pesanan pending/received yang belum dibayar. Owner atau staff.',auth:true,params:['id','orderId'],body:'StatusUpdate',input:{status:'processing'},response:'Order',example:{...sampleOrder,status:'processing'},errors:[403,404,409]})},
   '/v1/businesses/{id}/orders/{orderId}/payment':{patch:operation({tag:'Orders & POS',id:'updatePayment',summary:'Catat pembayaran',description:'paidAmount adalah total kumulatif yang sudah dibayar dalam rupiah, bukan penambahan pembayaran. Tidak boleh turun atau melebihi total; refund belum didukung.',auth:true,params:['id','orderId'],body:'PaymentUpdate',input:{paidAmount:20000},response:'Order',example:{...sampleOrder,paidAmount:20000,paymentStatus:'paid'},errors:[403,404]})},
   '/v1/businesses/{id}/summary':{get:operation({tag:'Dashboard',id:'getDashboard',summary:'Ringkasan operasional',description:'Ringkasan pesanan menggunakan zona waktu Asia/Jakarta. onlineCount adalah pesanan pending, bukan seluruh pesanan dari kanal online. todayOrderValue adalah nilai pesanan, bukan kas diterima, dan bernilai null untuk staff.',auth:true,params:['id'],response:'Summary',example:{orderCount:8,activeCount:5,onlineCount:2,todayCount:4,todayOrderValue:120000,readyCount:1},errors:[403,404,422]})},
   '/v1/businesses/{id}/team':{get:operation({tag:'Team',id:'listTeam',summary:'Daftar anggota tim',description:'Khusus owner. Lihat anggota, email, nama, dan role.',auth:true,params:['id'],response:'TeamMember',list:true,example:[{...sampleUser,role:'owner'}],errors:[403,404,422]})},
   '/v1/businesses/{id}/team/invite':{post:operation({tag:'Team',id:'inviteStaff',summary:'Undang karyawan',description:'Khusus owner. Kode sekali pakai berlaku 24 jam. Paket Free mengizinkan satu staff, Business sampai lima staff; billing belum tersedia.',auth:true,params:['id'],body:'InviteRequest',input:{name:'Karyawan Demo'},response:'Invite',example:{code:sampleInvite,expiresAt:'2026-01-16T08:00:00.000Z'},status:201,errors:[403,404,409]})},
   '/v1/team/join':{post:operation({tag:'Team',id:'joinTeam',summary:'Gabung sebagai karyawan',description:'Akun yang belum tergabung dengan usaha menggunakan kode undangan valid.',auth:true,body:'JoinRequest',input:{code:sampleInvite},response:'Membership',example:{...sampleMembership,role:'staff'},errors:[404,409]})},
   '/v1/public/businesses/{slug}':{get:operation({tag:'Public & Customer',id:'getPublicBusiness',summary:'Profil usaha publik',description:'Tanpa login. Profil dasar usaha dan layanan aktif, tanpa data tim atau ringkasan internal.',params:['slug'],response:'PublicProfile',example:{business:samplePublicBusiness,services:[sampleService]},errors:[404,422]})},
   '/v1/public/businesses/{slug}/orders':{post:operation({tag:'Public & Customer',id:'createOnlineOrder',summary:'Buat pesanan online',description:'Tanpa login. Status awal pending dan belum dibayar. Harga dihitung server; nomor telepon pelanggan wajib. Simpan trackingToken dari respons. Endpoint production dapat dinonaktifkan dengan PUBLIC_ORDERS_ENABLED.',params:['slug'],body:'PublicOrderRequest',input:guestInput,response:'PublicOrder',example:{code:'WL-33333333',total:20000,status:'pending',trackingToken:sampleTrack},status:201,errors:[404,409,429]})},
   '/v1/public/track/{token}':{get:operation({tag:'Public & Customer',id:'trackOrder',summary:'Lacak pesanan',description:'Lihat status pesanan dan pembayaran menggunakan token tracking. Tidak mengembalikan nama atau nomor telepon pelanggan.',params:['token'],response:'Tracking',example:{code:'WL-33333333',status:'processing',total:20000,paymentStatus:'unpaid',businessName:sampleBusiness.name,updatedAt:sampleDate},errors:[404,422]})},
  },
  components:{securitySchemes:{bearerAuth:{type:'http',scheme:'bearer',description:'Masukkan accessToken dari login. Gunakan token demo hanya di environment development.'}},schemas},
 };
}
export type OpenApiDocument=ReturnType<typeof createOpenApi>;
