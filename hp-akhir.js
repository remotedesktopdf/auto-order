/* Versi HP: penyesuaian sesudah script utama dashboard dimuat. */
(function(){
'use strict';
// info di Sumber Data
renderSinkron=function(){const el=document.getElementById('snkInfo');if(!el)return;
  el.innerHTML='Versi HP · data dari app PC '+(HP.dibuat?'dikirim '+esc(HP.dibuat):'')+' · cek data baru tiap 5 menit & saat app dibuka'+
  ' · <a href="#" onclick="HP.keluar();return false">Kunci / ganti sandi</a>';};
// jendela PO: tombol simpan / bagikan Excel (file dibuat di HP)
const showAsli=showPO;
showPO=function(body,j){
  showAsli(body,j);
  const f=HP.file;if(!f)return;
  const fd=document.getElementById('poFolder');if(!fd)return;
  const b=document.createElement('button');b.className='btn pri';b.id='poBagi';b.textContent='📤 Simpan / bagikan Excel';
  fd.replaceWith(b);
  b.onclick=async()=>{
    const file=new File([f.data],f.nama,{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    try{if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:f.nama});return}}
    catch(e){if(e.name==='AbortError')return}
    const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=f.nama;document.body.appendChild(a);a.click();
    setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},4000);toast('Excel disimpan ke Unduhan');
  };
};
})();
// HP: jendela pilihan PO -> satu tombol buat & bagikan Excel
window.hpBagiFile=async function(){const f=HP.file;if(!f)return;
  const file=new File([f.data],f.nama,{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  try{if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:f.nama});return}}catch(e){if(e.name==='AbortError')return}
  const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=f.nama;document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},4000);toast('Excel disimpan ke Unduhan')};
// di HP PO dibuat sebagai file Excel (tidak lewat Google Drive PC)
(function(){
  const ganti=()=>document.querySelectorAll('#supCards [data-exp],#btnAntar').forEach(b=>{if(/Google Sheet/.test(b.textContent))b.textContent=b.textContent.replace('(Google Sheet)','(Excel)')});
  new MutationObserver(ganti).observe(document.body,{childList:true,subtree:true});ganti();
  // menu bawah ala iOS: 4 menu utama + "Lainnya"
  const UTAMA=['ringkasan','saran','antar','penjualan'];
  const navs=[...document.querySelectorAll('.side .nav')].filter(n=>getComputedStyle(n).display!=='none'&&n.dataset.p!=='ai');
  const ikon=p=>{const n=navs.find(x=>x.dataset.p===p);return n?n.querySelector('svg').outerHTML:''};
  const label={ringkasan:'Ringkasan',saran:'Saran PO',antar:'Antar Cabang',penjualan:'Penjualan'};
  const tab=document.createElement('nav');tab.id='hpTab';
  tab.innerHTML=UTAMA.map(p=>`<button data-hp="${p}">${ikon(p)}<span>${label[p]}</span>${p==='saran'?'<span class="cnt" id="hpCnt" hidden></span>':''}</button>`).join('')+
    '<button data-hp="lain"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg><span>Lainnya</span></button>';
  document.body.appendChild(tab);
  const lain=document.createElement('div');lain.id='hpLain';
  lain.innerHTML='<div class="lembar"><div class="grip"></div>'+navs.filter(n=>!UTAMA.includes(n.dataset.p)).map(n=>`<button data-hp="${n.dataset.p}">${n.querySelector('svg').outerHTML}<span>${n.textContent.trim()}</span></button>`).join('')+'</div>';
  document.body.appendChild(lain);
  const tandai=()=>{const p=(document.querySelector('.side .nav.on')||{}).dataset;const cur=p&&p.p;
    tab.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.hp===cur||(b.dataset.hp==='lain'&&!UTAMA.includes(cur))));
    lain.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.hp===cur));
    const c=document.getElementById('navCnt'),h=document.getElementById('hpCnt');if(c&&h){h.textContent=c.textContent;h.hidden=!c.textContent.trim()}};
  const pergi=p=>{lain.classList.remove('on');if(window.go)go(p);window.scrollTo({top:0});tandai()};
  tab.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.hp==='lain'){lain.classList.toggle('on');tandai();return}pergi(b.dataset.hp)});
  lain.addEventListener('click',e=>{const b=e.target.closest('button');if(b)pergi(b.dataset.hp);else if(e.target===lain)lain.classList.remove('on')});
  new MutationObserver(tandai).observe(document.querySelector('.side'),{subtree:true,attributes:true,attributeFilter:['class'],childList:true,characterData:true});tandai();
})();
// HP (11 Des): pilihan cabang Perbarui Data. Di bar atas HP tidak muat untuk
// kotak pilihan, jadi tombol "Perbarui Data" membuka lembar pilihan cabang.
(function(){
  const b=document.getElementById('btnReload');if(!b)return;
  const st=document.createElement('style');
  st.textContent=`#hpPbPilih{position:fixed;inset:0;z-index:300;display:none;align-items:flex-end;justify-content:center;background:rgba(15,10,40,.35);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}
#hpPbPilih.on{display:flex}
#hpPbPilih .lb{width:100%;max-width:480px;box-sizing:border-box;padding:16px 14px calc(16px + env(safe-area-inset-bottom));border-radius:22px 22px 0 0;background:rgba(250,248,255,.97);box-shadow:0 -10px 30px -12px rgba(30,27,75,.4);display:flex;flex-direction:column;gap:8px;color:#1f1b3a}
#hpPbPilih h4{margin:2px 4px 6px;font-size:16px}
#hpPbPilih .op{border:1px solid rgba(124,58,237,.18);background:#fff;border-radius:14px;padding:13px 14px;font:inherit;font-size:15px;font-weight:600;text-align:left;color:inherit}
#hpPbPilih .op.semua{background:linear-gradient(135deg,#8b5cf6,#ec4899);color:#fff;border-color:transparent}
#hpPbPilih .batal{border:0;background:none;font:inherit;font-size:15px;color:#6b7280;padding:10px}`;
  document.head.appendChild(st);
  const lb=document.createElement('div');lb.id='hpPbPilih';
  document.body.appendChild(lb);
  const tutup=()=>lb.classList.remove('on');
  lb.addEventListener('click',e=>{if(e.target===lb)tutup()});
  function buka(){
    const sel=document.getElementById('pbCab');
    const cab=sel?[...sel.options].map(o=>o.value).filter(v=>v!=='semua'):[];
    lb.innerHTML='<div class="lb"><h4>🔄 Perbarui data cabang</h4>'+
      '<button class="op semua" data-c="semua">Semua cabang</button>'+
      cab.map(c=>`<button class="op" data-c="${esc(c)}">${esc(c)}</button>`).join('')+
      '<button class="batal">Batal</button></div>';
    lb.querySelectorAll('.op').forEach(o=>o.onclick=()=>{tutup();if(sel)sel.value=o.dataset.c;pbMulai()});
    lb.querySelector('.batal').onclick=tutup;
    lb.classList.add('on');
  }
  b.onclick=()=>{if(PB.j&&PB.j.jalan){pbLayarBuka(PB.j);return}buka()};
})();
