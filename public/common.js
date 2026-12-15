const $=s=>document.querySelector(s),app=$('#app');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const SH=['▲','◆','●','■'];
async function post(u,b){const r=await fetch(u,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});return r.json()}
let endAt=0,total=15000;
setInterval(()=>{const b=document.getElementById('tbar');if(b)b.style.width=Math.max(0,(endAt-Date.now())/total*100)+'%'},100);
function setTimer(v){endAt=Date.now()+v.ms;total=v.qtime}
const medal=n=>['🥇','🥈','🥉'][n-1]||n+'.';
function boardHtml(b,me){return b.map((p,i)=>`<div class="row ${p.name===me?'me':''}"><span>${medal(i+1)} ${esc(p.name)}</span><b>${p.score}</b></div>`).join('')}