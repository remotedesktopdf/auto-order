/* Versi HP (Android/iPhone): pengganti server lokal app Windows.
   data.enc (terkunci sandi) dibuka dengan WebCrypto, lalu dihitung oleh
   app.wasm (kode hitung yang sama dengan app PC). */
(function(){
'use strict';
const KS='hp_sandi';
let siapRes, siapGo;
const goSiap=new Promise(r=>siapGo=r);
window.goSiap=()=>siapGo();
const HP={versi:1,salt:'',dibuat:'',cek:null};
window.HP=HP;
const dataSiap=new Promise(r=>siapRes=r);
const fetchAsli=window.fetch.bind(window);

// --- jalankan wasm ---
const go=new Go();
const wasmP=(WebAssembly.instantiateStreaming
  ? WebAssembly.instantiateStreaming(fetchAsli('app.wasm?v='+HP_VERSI),go.importObject)
  : fetchAsli('app.wasm?v='+HP_VERSI).then(r=>r.arrayBuffer()).then(b=>WebAssembly.instantiate(b,go.importObject))
).then(r=>{go.run(r.instance);return goSiap});

// --- kripto ---
const te=new TextEncoder();
async function kunci(sandi,salt){
  const base=await crypto.subtle.importKey('raw',te.encode(sandi),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:200000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['decrypt']);
}
async function ambilData(){
  // sesudah data pertama dibuka: ambil langsung dari repo (tanpa menunggu GitHub Pages terbit ±1 menit)
  if(HP.repo&&HP.token){try{const r=await fetchAsli('https://api.github.com/repos/'+HP.repo+'/contents/data.enc?ref=main',{cache:'no-store',
      headers:{Authorization:'Bearer '+HP.token,Accept:'application/vnd.github.raw'}});
    if(r.ok)return new Uint8Array(await r.arrayBuffer())}catch(e){}}
  const r=await fetchAsli('data.enc',{cache:'no-cache'});
  if(r.status===404)throw new Error('KOSONG');
  if(!r.ok)throw new Error('Gagal mengambil data ('+r.status+')');
  return new Uint8Array(await r.arrayBuffer());
}
const hex=a=>Array.from(a,x=>x.toString(16).padStart(2,'0')).join('');
async function buka(enc,sandi){
  if(String.fromCharCode(...enc.subarray(0,4))!=='AO1\n')throw new Error('File data tidak dikenal');
  const salt=enc.subarray(4,20),iv=enc.subarray(20,32),ct=enc.subarray(32);
  let gz;
  try{gz=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv},await kunci(sandi,salt),ct))}
  catch(e){throw new Error('SANDI')}
  await wasmP;
  const r=goBuka(gz);
  if(r.status!==200)throw new Error(new TextDecoder().decode(r.body));
  const info=JSON.parse(new TextDecoder().decode(r.body));
  HP.salt=hex(salt);HP.dibuat=info.dibuat;HP.versi++;HP.repo=info.repo||'';HP.token=info.token||'';
  return info;
}

// --- layar sandi ---
function layarSandi(pesan){
  return new Promise(selesai=>{
    let el=document.getElementById('hpLogin');
    if(!el){el=document.createElement('div');el.id='hpLogin';document.body.appendChild(el)}
    el.innerHTML=`<form class="hp-card" autocomplete="on">
      <img src="icon-192.png" alt="" class="hp-logo">
      <h2>Auto Order</h2>
      <div class="hp-sub">Dashboard PO 3 cabang</div>
      <input type="text" name="username" value="auto-order" autocomplete="username" hidden>
      <input type="password" id="hpSandi" name="password" placeholder="Sandi" autocomplete="current-password" required>
      <label class="hp-ingat"><input type="checkbox" id="hpIngat" checked> Ingat di HP ini</label>
      <button class="btn pri" type="submit" id="hpBtn">Buka</button>
      <div class="hp-err">${pesan||''}</div>
    </form>`;
    el.style.display='grid';
    const f=el.querySelector('form'),inp=el.querySelector('#hpSandi');
    setTimeout(()=>inp.focus(),50);
    f.onsubmit=e=>{e.preventDefault();const b=el.querySelector('#hpBtn');b.disabled=true;b.textContent='Membuka…';
      selesai({sandi:inp.value,ingat:el.querySelector('#hpIngat').checked})};
  });
}
function tutupSandi(){const el=document.getElementById('hpLogin');if(el)el.style.display='none'}

async function mulai(){
  let sandi=null;try{sandi=localStorage.getItem(KS)}catch(e){}
  let enc=null,pesan='';
  for(;;){
    try{if(!enc)enc=await ambilData()}
    catch(e){pesan=e.message==='KOSONG'?'Data belum dikirim dari app PC. Buka app Auto Order di PC, menu Sumber Data › Versi HP.':'Tidak bisa mengambil data. Cek internet lalu coba lagi.';
      sandi=null}
    if(enc&&sandi){
      try{await buka(enc,sandi);
        tutupSandi();siapRes();return}
      catch(e){
        if(e.message==='SANDI'){pesan='Sandi salah.';try{localStorage.removeItem(KS)}catch(_){}}
        else pesan='Gagal membuka data: '+e.message;
      }
    }
    const j=await layarSandi(pesan);
    sandi=j.sandi;
    if(j.ingat){try{localStorage.setItem(KS,sandi)}catch(e){}}else{try{localStorage.removeItem(KS)}catch(e){}}
    HP._sandi=sandi;
  }
}
HP.keluar=()=>{try{localStorage.removeItem(KS)}catch(e){};location.reload()};

// cek data baru (ganti salt = data baru dari PC)
async function cekBaru(){
  if(HP.cek)return HP.cek;
  HP.cek=(async()=>{
    try{const enc=await ambilData();const s=hex(enc.subarray(4,20));
      if(s!==HP.salt){let sandi=HP._sandi;try{sandi=sandi||localStorage.getItem(KS)}catch(e){};
        if(sandi){await buka(enc,sandi);return true}}
    }catch(e){}
    return false})();
  try{return await HP.cek}finally{HP.cek=null}
}
HP.cekBaru=cekBaru;
async function cekBaruPages(){try{const r=await fetchAsli('data.enc?t='+Date.now(),{cache:'no-store'});if(!r.ok)return false;
  const enc=new Uint8Array(await r.arrayBuffer());if(hex(enc.subarray(4,20))===HP.salt)return false;
  let sandi=HP._sandi;try{sandi=sandi||localStorage.getItem(KS)}catch(e){};if(!sandi)return false;await buka(enc,sandi);
  if(window.load)load(false,true);return true}catch(e){return false}}

// --- tombol Perbarui data: permintaan ke app PC lewat repo (cabang git "perintah") ---
const CAB_GIT='perintah';
const b64=s=>{const u=te.encode(s);let r='';for(const x of u)r+=String.fromCharCode(x);return btoa(r)};
const unb64=s=>new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g,'')),c=>c.charCodeAt(0)));
function gh(method,path,body){
  return fetchAsli('https://api.github.com/repos/'+HP.repo+path,{method,cache:'no-store',
    headers:{Authorization:'Bearer '+HP.token,Accept:'application/vnd.github+json'},body:body?JSON.stringify(body):undefined});
}
try{HP.minta=JSON.parse(localStorage.getItem('hp_minta')||'null')}catch(e){HP.minta=null}
async function pbMinta(cab){
  if(!HP.repo||!HP.token){HP.cek=null;await cekBaru();if(!HP.repo||!HP.token){
    const b=await cekBaruPages();if(!b||!HP.token)throw new Error('Data di HP belum yang terbaru dari app PC. Pastikan app Auto Order di Server PC AM terbuka, tunggu 1 menit, lalu coba lagi.')}}
  let sha;const g=await gh('GET','/contents/permintaan.json?ref='+CAB_GIT);
  if(g.ok)sha=(await g.json()).sha;
  const id=new Date().toISOString().replace(/\D/g,'').slice(0,14)+'-hp'+Math.random().toString(16).slice(2,8);
  const isi={id,cabang:cab||'semua',waktu:new Date().toISOString(),dari:'HP'};
  const body={message:'perbarui '+isi.cabang,content:b64(JSON.stringify(isi)),branch:CAB_GIT};if(sha)body.sha=sha;
  const p=await gh('PUT','/contents/permintaan.json',body);
  if(!p.ok){if(p.status===404||p.status===422)throw new Error('App PC belum siap menerima permintaan. Buka app Auto Order 1.8.34 di Server PC AM.');
    throw new Error('Gagal kirim permintaan ('+p.status+')')}
  HP.minta={id,cabang:isi.cabang,t:Date.now()};try{localStorage.setItem('hp_minta',JSON.stringify(HP.minta))}catch(e){}
  return {id,cabang:isi.cabang,dari:'HP',jalan:true,pesan:'Permintaan terkirim · menunggu app PC di Server PC AM menerimanya (± 30 detik)…',per:[]};
}
async function pbStatus(){
  let st=null;
  if(HP.repo&&HP.token){try{const g=await gh('GET','/contents/perbarui.json?ref='+CAB_GIT);if(g.ok)st=JSON.parse(unb64((await g.json()).content))}catch(e){}}
  const m=HP.minta;
  if(m&&(!st||st.id!==m.id)){const lama=(Date.now()-m.t)/60000;
    if(lama<15)return {id:m.id,cabang:m.cabang,dari:'HP',jalan:lama<5,mulai:'',per:[],
      pesan:lama<2?'Permintaan terkirim · menunggu app PC di Server PC AM menerimanya (± 30 detik)…':'App PC belum menjawab. Pastikan app Auto Order terbuka di Server PC AM dan internetnya jalan.'}}
  return st||{id:'',jalan:false,per:[]};
}

// --- pengganti fetch('api/...') ---
const jsonRes=(o,st)=>new Response(JSON.stringify(o),{status:st||200,headers:{'Content-Type':'application/json'}});
window.fetch=async function(u,opt){
  const s=typeof u==='string'?u:(u&&u.url)||'';
  if(!/^\/?api\//.test(s))return fetchAsli(u,opt);
  await dataSiap;
  const p=s.replace(/^\//,'');
  if(p.startsWith('api/ping'))return new Response('ok');
  if(p.startsWith('api/perbarui')){
    try{if(opt&&opt.method==='POST'){let c='semua';try{c=JSON.parse(opt.body).cabang||'semua'}catch(e){}return jsonRes(await pbMinta(c))}
      return jsonRes(await pbStatus())}
    catch(e){return new Response(e.message,{status:400})}
  }
  if(p.startsWith('api/sinkron')){
    let baru=false;if(/jalan=1/.test(p))baru=await cekBaru();
    return jsonRes({aktif:false,versi:HP.versi,alasan:baru?'hp':'',segarkan:0,dimuat:''});
  }
  if(p.startsWith('api/data')&&/muat=1/.test(p))await cekBaru();
  const m=(opt&&opt.method)||'GET',b=opt&&typeof opt.body==='string'?opt.body:'';
  const r=goApi(p,m,b);
  if(r.file){HP.file={nama:r.nama,data:r.file}}
  return new Response(r.body,{status:r.status,headers:{'Content-Type':r.type}});
};

// cek data baru tiap 5 menit & saat app dibuka lagi
setInterval(()=>{if(!document.hidden)cekBaru().then(b=>{if(b&&window.load)load(false,true).then(()=>window.toast&&toast('Data baru dari PC dimuat'))})},5*60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&HP.salt)cekBaru().then(b=>{if(b&&window.load)load(false,true).then(()=>window.toast&&toast('Data baru dari PC dimuat'))})});

if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
document.addEventListener('DOMContentLoaded',()=>{document.body.classList.add('hp');mulai()});
})();
