const http=require('http'),fs=require('fs'),path=require('path');
const PORT=process.env.PORT||3000,MAX_PLAYERS=+process.env.MAX_PLAYERS||300,QTIME=(+process.env.QUESTION_SECONDS||15)*1000;
const DATA=JSON.parse(fs.readFileSync(path.join(__dirname,'questions.json'),'utf8'));
const PUB=path.join(__dirname,'public'),games=new Map();
const rid=()=>Math.random().toString(36).slice(2,10);
const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const newPin=()=>{let p;do{p=String(Math.floor(100000+Math.random()*900000))}while(games.has(p));return p};
const sse=(res,v)=>res.write('event: state\ndata: '+JSON.stringify(v)+'\n\n');
const sorted=g=>[...g.players.values()].sort((a,b)=>b.score-a.score);
const board=(g,n)=>sorted(g).slice(0,n).map(p=>({name:p.name,score:p.score}));
const qView=g=>{const q=g.qs[g.i];return{index:g.i,total:g.qs.length,text:q.q,options:q.o}};
const ms=g=>Math.max(0,g.deadline-Date.now());
function hostView(g){
 const v={pin:g.pin,phase:g.phase,count:g.players.size,players:[...g.players.values()].map(p=>p.name).slice(-60)};
 if(g.phase==='question'||g.phase==='reveal'){v.q=qView(g);v.ms=ms(g);v.qtime=QTIME;v.answered=[...g.players.values()].filter(p=>p.choice!==null).length}
 if(g.phase==='reveal'){v.correct=g.qs[g.i].a;v.counts=g.counts;v.board=board(g,5)}
 if(g.phase==='final')v.board=board(g,10);
 return v}
function playerView(g,p){
 const v={phase:g.phase,name:p.name,score:p.score,count:g.players.size};
 if(g.phase==='question'){v.q=qView(g);v.ms=ms(g);v.qtime=QTIME;v.choice=p.choice}
 if(g.phase==='reveal'){v.q=qView(g);v.correct=g.qs[g.i].a;v.choice=p.choice;v.gained=p.gained;v.streak=p.streak;v.rank=sorted(g).indexOf(p)+1}
 if(g.phase==='final'){v.rank=sorted(g).indexOf(p)+1;v.board=board(g,3)}
 return v}
function push(g){
 g.last=Date.now();
 g.hosts.forEach(r=>sse(r,hostView(g)));
 g.players.forEach(p=>p.res.forEach(r=>sse(r,playerView(g,p))))}
function pushHost(g){g.hosts.forEach(r=>sse(r,hostView(g)))}
function startQ(g){
 g.phase='question';g.qStart=Date.now();g.deadline=g.qStart+QTIME;
 g.players.forEach(p=>{p.choice=null;p.gained=0;p.t=0});
 clearTimeout(g.timer);g.timer=setTimeout(()=>reveal(g),QTIME+400);push(g)}
function reveal(g){
 if(g.phase!=='question')return;
 clearTimeout(g.timer);const q=g.qs[g.i];g.counts=[0,0,0,0];
 g.players.forEach(p=>{
  if(p.choice!==null)g.counts[p.choice]++;
  if(p.choice===q.a){p.streak++;p.gained=Math.round(1000*(1-(p.t/QTIME)/2))+Math.min(p.streak-1,4)*100;p.score+=p.gained}
  else{p.streak=0;p.gained=0}});
 g.phase='reveal';push(g)}
function body(req){return new Promise(ok=>{let d='';req.on('data',c=>{d+=c;if(d.length>20000)req.destroy()});req.on('end',()=>{try{ok(JSON.parse(d||'{}'))}catch{ok({})}})})}
const json=(res,o,c=200)=>{res.writeHead(c,{'Content-Type':'application/json'});res.end(JSON.stringify(o))};
const MIME={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json'};
http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://x');const p=url.pathname;
 if(req.method==='GET'&&p==='/api/rounds')return json(res,{rounds:DATA.rounds.map(r=>({...r,count:DATA.questions.filter(q=>q.round===r.id).length})),maxPlayers:MAX_PLAYERS,qtime:QTIME/1000});
 if(req.method==='GET'&&p==='/api/events'){
  const g=games.get(url.searchParams.get('pin'));if(!g)return json(res,{error:'Game not found'},404);
  const role=url.searchParams.get('role');let set,view;
  if(role==='host'&&url.searchParams.get('key')===g.key){set=g.hosts;view=()=>hostView(g)}
  else{const pl=g.players.get(url.searchParams.get('id'));if(!pl)return json(res,{error:'Player not found'},404);set=pl.res;view=()=>playerView(g,pl)}
  res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache',Connection:'keep-alive','X-Accel-Buffering':'no'});
  set.add(res);sse(res,view());
  const hb=setInterval(()=>res.write(': ping\n\n'),20000);
  req.on('close',()=>{clearInterval(hb);set.delete(res)});return}
 if(req.method==='POST'&&p.startsWith('/api/')){
  const b=await body(req);
  if(p==='/api/host/create'){
   let qs=DATA.questions.filter(q=>(b.rounds||[]).includes(q.round));
   if(!qs.length)return json(res,{error:'Pick at least one round'},400);
   if(b.shuffle)qs=shuffle(qs);const n=+b.count;if(n>0)qs=qs.slice(0,n);
   const g={pin:newPin(),key:rid()+rid(),qs,i:0,phase:'lobby',players:new Map(),hosts:new Set(),counts:[0,0,0,0],last:Date.now(),deadline:0};
   games.set(g.pin,g);return json(res,{pin:g.pin,key:g.key})}
  const g=games.get(String(b.pin));if(!g)return json(res,{error:'Game not found. Check the PIN.'},404);
  if(p==='/api/join'){
   if(g.players.size>=MAX_PLAYERS)return json(res,{error:'This game is full.'},403);
   let name=String(b.name||'').replace(/[<>]/g,'').trim().slice(0,14);if(!name)return json(res,{error:'Enter a nickname'},400);
   const names=[...g.players.values()].map(x=>x.name.toLowerCase());let n=name,k=2;while(names.includes(n.toLowerCase()))n=name.slice(0,12)+k++;
   const id=rid()+rid();g.players.set(id,{id,name:n,score:0,streak:0,choice:null,gained:0,t:0,res:new Set()});
   if(g.phase==='lobby')pushHost(g);return json(res,{id,name:n})}
  if(p==='/api/answer'){
   const pl=g.players.get(b.id);const k=+b.choice;
   if(!pl||g.phase!=='question'||pl.choice!==null||!(k>=0&&k<4)||Date.now()>g.deadline+500)return json(res,{ok:false});
   pl.choice=k;pl.t=Math.min(QTIME,Date.now()-g.qStart);
   const all=[...g.players.values()].every(x=>x.choice!==null);
   if(all)reveal(g);else pushHost(g);return json(res,{ok:true})}
  if(b.key!==g.key)return json(res,{error:'Not the host'},403);
  if(p==='/api/host/action'){
   const a=b.action;
   if(a==='start'&&g.phase==='lobby'&&g.players.size){g.i=0;startQ(g)}
   else if(a==='skip')reveal(g);
   else if(a==='next'&&g.phase==='reveal'){g.i++;g.i>=g.qs.length?(g.phase='final',push(g)):startQ(g)}
   else if(a==='end'){clearTimeout(g.timer);g.phase='final';push(g)}
   return json(res,{ok:true})}}
 let f=p==='/'?'/index.html':p==='/host'?'/host.html':p;
 const fp=path.join(PUB,path.normalize(f).replace(/^(\.\.[\/\\])+/,''));
 if(!fp.startsWith(PUB)||!fs.existsSync(fp)||fs.statSync(fp).isDirectory()){res.writeHead(404);return res.end('Not found')}
 res.writeHead(200,{'Content-Type':MIME[path.extname(fp)]||'text/plain'});fs.createReadStream(fp).pipe(res);
}).listen(PORT,()=>console.log('Holiday Trivia running on port '+PORT));
setInterval(()=>{const now=Date.now();games.forEach((g,k)=>{if(now-g.last>3*3600e3){clearTimeout(g.timer);games.delete(k)}})},600000);
