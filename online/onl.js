/* ================= BẢN ONLINE (v1.0) =================
   Chạy trong artifact claude.ai: dùng capability `room` (ai đang mở trang lúc này).
   Mọi tín hiệu đi qua presence (ai cũng gửi được, kể cả khách được mời chỉ xem):
   - sảnh: vị trí trên bản đồ, tên, cấp, hạng PvP, câu chat cuối (say.i tăng dần), lời thách đấu (du)
   - phòng riêng 'duel-<mã>': trạng thái võ sĩ đang ra sân, đạn vừa bắn, danh sách đòn trúng (bên đánh tự tính sát thương)
   Không có room (mở file thường, app Android) thì game chạy như bản một người. */
let onlUIq=0;
/* người chơi muốn bỏ bong bóng chat trên đầu nhân vật: chat chỉ hiện trong khung Trò chuyện */
const ONL_BUBBLE=false;
const ONL={room:null,user:null,me:null,ok:false,err:'',nm:'',peers:new Map(),chat:[],unread:0,sayI:0,sayT:'',sayAt:0,
  duel:null,inv:null,lastSend:0,lastJ:'',tab:0,open:false,ui:null,conn:false};
try{ONL.nm=(localStorage.getItem('gms-onl-nm')||'').slice(0,18);}catch(_){}
function onlNick(){return ONL.nm||'Pháp Sư';}
function onlPvp(){const P=G&&(G.pvp||(G.pvp={w:0,l:0,rp:1000}));return P||{w:0,l:0,rp:1000};}
function onlFree(){return G&&scene==='map'&&!busy&&!DLG&&!CH&&!MENU;}
const ONL_BAD=new RegExp('[\\u0000-\\u001f\\u007f-\\u009f\\u200b-\\u200f\\u2028-\\u202e\\u2060-\\u206f\\ufeff]','g');
function onlClean(t){return String(t||'').replace(ONL_BAD,'').trim();}
/* server riêng (build_online.py --server wss://...) thay cho kênh room của claude.ai; để trống thì dùng claude.ai */
const ONL_SERVER='';
/* bộ chuyển: WebSocket tới server riêng nhưng có cùng kiểu gọi như room của claude.ai (presence, onPeers, join...) */
function onlWsRoom(url,o={}){const rooms=new Map(),cls=[];let ws=null,you=null,conn=false,wait=1000,pingT=null,dead=false;
  let dev='';try{dev=localStorage.getItem('gms-dev')||'';if(!dev){dev='d'+Math.random().toString(36).slice(2,12)+Date.now().toString(36);localStorage.setItem('gms-dev',dev);}}catch(_){dev='d'+Math.random().toString(36).slice(2,12);}
  const tx=o=>{if(ws&&ws.readyState===1)ws.send(JSON.stringify(o));};
  const setConn=c=>{if(c===conn)return;conn=c;for(const f of cls)try{f(c);}catch(e){console.error(e);}};
  function mk(name){const R={name,others:new Map(),mine:{},ls:[],snap:Object.freeze([]),dirty:false,tm:null,ready:false,wq:[]};
    R.build=()=>{const a=[];if(you)a.push({peer:you,sameTab:true,isMe:true,kind:'viewer',guest:false,by:null,presence:R.mine,updatedAt:Date.now()});
      for(const[k,p]of R.others)a.push({peer:k,sameTab:false,isMe:false,kind:'viewer',guest:false,by:null,presence:p,updatedAt:Date.now()});R.snap=Object.freeze(a);
      for(const f of R.ls)try{f({peers:R.snap,joined:[],left:[],updated:[]});}catch(e){console.error(e);}};
    R.flush=()=>{R.tm=null;if(!R.dirty||!conn||!R.ready)return;R.dirty=false;tx({t:'p',r:name,p:R.mine});};
    R.api={name,presence(patch){for(const k in patch){if(patch[k]===null)delete R.mine[k];else R.mine[k]=patch[k];}R.mine={...R.mine};R.dirty=true;if(!R.tm)R.tm=setTimeout(R.flush,33);return Promise.resolve();},
      peers:()=>R.snap,onPeers(f){R.ls.push(f);setTimeout(()=>f({peers:R.snap,joined:R.snap,left:[],updated:[]}),0);return()=>{R.ls=R.ls.filter(x=>x!==f);};},
      connected:()=>conn,onConnection(f){cls.push(f);setTimeout(()=>f(conn),0);return()=>{};},emit:()=>Promise.resolve(),on:()=>()=>{},
      join:n=>join(n),raw:x=>tx(x),leave(){rooms.delete(name);tx({t:'leave',r:name});R.ls=[];return Promise.resolve();}};
    return R;}
  function join(n){if(rooms.has(n))return Promise.resolve(rooms.get(n).api);if(!conn)return Promise.reject({code:'upstream_error'});
    const R=mk(n);rooms.set(n,R);tx({t:'join',r:n});return new Promise((res,rej)=>{R.wq.push(res);setTimeout(()=>{if(!R.ready){rooms.delete(n);rej({code:'upstream_error'});}},8000);});}
  function connect(){try{ws=new WebSocket(url);}catch(e){setTimeout(connect,wait);return;}
    ws.onopen=()=>{wait=1000;tx({t:'hello',id:dev,v:1,tok:o.tok||undefined});clearInterval(pingT);pingT=setInterval(()=>tx({t:'ping'}),25000);};
    ws.onmessage=e=>{let m;try{m=JSON.parse(e.data);}catch(_){return;}
      if(m.t==='welcome'){you=m.you;for(const[n,R]of rooms){R.others.clear();R.ready=false;if(n)tx({t:'join',r:n});}setConn(true);return;}
      if(m.t==='auth'){if(o.onAuth)o.onAuth(m.u);return;}
      if(m.t==='err'&&(m.m==='auth'||m.m==='dup'||m.m==='ban'||m.m==='kick')){dead=true;if(o.onErr)o.onErr(m.m,m);return;}
      if(o.onMsg&&o.onMsg(m))return;
      const R=rooms.get(typeof m.r==='string'?m.r:'');if(!R)return;
      if(m.t==='peers'){R.others.clear();for(const q of m.list||[])if(q.peer!==you)R.others.set(q.peer,Object.freeze(q.p||{}));R.ready=true;R.dirty=true;R.flush();R.build();const w=R.wq;R.wq=[];w.forEach(f=>f(R.api));}
      else if(m.t==='up'&&m.peer!==you){R.others.set(m.peer,Object.freeze(m.p||{}));R.build();}
      else if(m.t==='gone'){R.others.delete(m.peer);R.build();}};
    ws.onclose=()=>{clearInterval(pingT);setConn(false);for(const R of rooms.values()){R.others.clear();R.ready=false;R.build();}
      for(const[n]of[...rooms])if(n)rooms.delete(n);if(dead)return;setTimeout(connect,wait);wait=Math.min(15000,wait*2);};
    ws.onerror=()=>{};}
  const L=mk('');rooms.set('',L);connect();return L.api;}
/* ONL_DUAL: app thường có thêm nút 'Chơi online' ở màn hình đầu; ONLM bật khi người chơi chọn chế độ online */
const ONL_DUAL=false;let ONLM=!ONL_DUAL;const ONL_KEY='giang-ma-su-online-v1';
async function onlConnect(){if(onlConnect.d)return;onlConnect.d=1;try{
  const SRV=onlSrv();
  if(SRV){ONL.room=null;ONL.top=onlHttp()+'/top';if(ONL.acc)ONL.nm=ONL.acc.u;
    const room=onlWsRoom(SRV,{tok:ONL.acc&&ONL.acc.tok,onAuth:u=>{ONL.nm=u;onlUI();},onErr:onlAuthErr,onMsg:onlSocMsg});let user=null;
    if(window.claude&&typeof window.claude.use==='function'){try{user=await Promise.race([window.claude.use('user'),new Promise(r=>setTimeout(()=>r(null),3000))]);}catch(_){}}
    ONL.user=user;ONL.room=room;room.onConnection(c=>{ONL.conn=c;if(c)ONL.cseq++;if(!ONL.dead)ONL.err=c?'':'Đang nối lại server...';onlUI();});room.onPeers(onlPeers);
    if(!ONL.nm&&user){try{const v=await user.me();ONL.nm=onlClean(v&&v.name).slice(0,18);}catch(_){}}
    if(!ONL.nm){ONL.nm='Pháp Sư '+ri(100,999);try{localStorage.setItem('gms-onl-nm',ONL.nm);}catch(_){}}onlUI();return;}
  if(!window.claude||typeof window.claude.use!=='function'){ONL.err='Bản online chỉ chạy khi mở trên claude.ai';onlUI();return;}
  const[room,user]=await Promise.all([window.claude.use('room'),window.claude.use('user')]);ONL.user=user;
  if(!room){ONL.err='Không kết nối được phòng chơi chung';onlUI();return;}
  ONL.room=room;
  room.onConnection(c=>{ONL.conn=c;onlUI();},e=>{ONL.err='Mất kết nối ('+e.code+')';ONL.conn=false;onlUI();});
  room.onPeers(onlPeers,e=>{ONL.err='Mất kết nối ('+e.code+')';onlUI();});
  if(!ONL.nm&&user){try{const v=await user.me();ONL.nm=onlClean(v&&v.name).slice(0,18);}catch(_){}}
  if(!ONL.nm)ONL.nm='Pháp Sư '+ri(100,999);
  onlUI();
}catch(e){console.error(e);ONL.err='Lỗi kết nối';onlUI();}}
if(ONLM)setTimeout(()=>{if(onlSrv())onlBoot();else onlConnect();},0);
function onlTitleItems(a){if(ONL_DUAL&&!ONLM&&ONL_SERVER)a.push({l:'Chơi online',f:onlEnter});
  if(ONLM&&ONL.gate){a.length=0;a.push({l:ONL.gate===1?'Đang tải tài khoản...':'Đăng nhập / Đăng ký',f:()=>{if(ONL.gate===2)onlBoot();}});titleIdx=0;}
  else if(ONLM&&onlSrv()&&ONL.acc){a.length=0;a.push({l:'Chọn nhân vật',f:onlSlotPick});titleIdx=0;}}
/* vào chế độ online: bản lưu riêng, bản đồ chung, nối server */
async function onlEnter(){if(!ONL_SERVER){toast('Bản này chưa có địa chỉ server online');return;}if(onlEnter.b)return;onlEnter.b=1;
  try{if(onlSrv()){if(!await onlLogin())return;ONLM=true;KEY=ONL_KEY;onlConnect();onlSlotPick();return;}ONLM=true;KEY=ONL_KEY;SAVED=loadSave();onlConnect();if(SAVED)continueGame();else startNew();}finally{onlEnter.b=0;}}
async function onlLeaveMode(){try{save();}catch(_){}await onlUpload(true);location.reload();}
/* ---------- tài khoản (chỉ khi chơi bằng server riêng; bản claude.ai dùng tên tài khoản claude.ai) ----------
   Đăng nhập xong thì tải bản lưu của tài khoản về máy, rồi cứ 20 giây (và khi rời trang) gửi bản lưu mới lên server,
   nên đổi máy hay cài lại app vẫn chơi tiếp được. Một tài khoản chỉ chơi ở một nơi một lúc. */
function onlSrv(){const S=ONL_SERVER==='same'?(location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws':ONL_SERVER;return S&&/^wss?:\/\/[^/]/.test(S)?S:'';}
function onlHttp(){return onlSrv().replace(/^ws/,'http').replace(/\/ws$/,'');}
function onlLS(k,v){try{if(v===undefined)return localStorage.getItem(k);if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v);}catch(_){}return null;}
ONL.acc=null;try{const a=JSON.parse(onlLS('gms-onl-acc')||'null');if(a&&a.u&&a.tok)ONL.acc=a;}catch(_){}
/* 3 ô nhân vật mỗi tài khoản: ô 0 dùng khóa cũ (bản lưu có từ trước nằm ở ô đầu), ô n dùng ONL_KEY-sn; server lưu ở /save và /save/n */
const ONL_SLOTS=3;function onlSK(s){return s?ONL_KEY+'-s'+s:ONL_KEY;}function onlSX(s){return s?'-s'+s:'';}function onlSP(s){return '/save'+(s?'/'+s:'');}
function onlSlotOf(k){for(let s=1;s<ONL_SLOTS;s++)if(k===onlSK(s))return s;return 0;}
ONL.uph=[];for(let s=0;s<ONL_SLOTS;s++)ONL.uph[s]=onlLS('gms-onl-uph'+onlSX(s))||'';ONL.slot=Math.min(ONL_SLOTS-1,(+onlLS('gms-onl-slot')||0)|0);
function onlSlotDrop(s){onlLS(onlSK(s),null);onlLS('gms-onl-uph'+onlSX(s),null);onlLS('gms-onl-upat'+onlSX(s),null);ONL.uph[s]='';}
function onlHash(t){let h=2166136261;for(let i=0;i<t.length;i++){h^=t.charCodeAt(i);h=Math.imul(h,16777619);}return t.length+':'+(h>>>0).toString(36);}
async function onlApi(path,method,body){const h={'content-type':'application/json'};if(ONL.acc)h.authorization='Bearer '+ONL.acc.tok;
  const r=await fetch(onlHttp()+path,{method:method||'GET',headers:h,body:body?JSON.stringify(body):undefined});let d={};try{d=await r.json();}catch(_){}return{st:r.status,d};}
function onlForget(){ONL.acc=null;onlLS('gms-onl-acc',null);}
/* tải bản lưu của tài khoản về máy. Máy còn tiến trình chưa kịp gửi lên (và server chưa bị máy khác ghi) thì giữ bản của máy */
async function onlSync(){const me=ONL.acc.u.toLowerCase(),owner=onlLS('gms-onl-owner')||'';
  if(owner&&owner!==me){for(let s=0;s<ONL_SLOTS;s++)onlSlotDrop(s);onlLS('gms-onl-slot',null);ONL.slot=0;}
  for(let s=0;s<ONL_SLOTS;s++){const r=await onlApi(onlSP(s));if(r.st===401){onlForget();return false;}if(r.st!==200)throw new Error('save '+r.st);
    const k=onlSK(s),x=onlSX(s),loc=onlLS(k),srvAt=+r.d.at||0,myAt=+(onlLS('gms-onl-upat'+x)||0),mine=loc&&owner===me&&onlHash(loc)!==ONL.uph[s]&&srvAt<=myAt;
    if(r.d.d&&!mine){onlLS(k,r.d.d);ONL.uph[s]=onlHash(r.d.d);onlLS('gms-onl-uph'+x,ONL.uph[s]);onlLS('gms-onl-upat'+x,String(srvAt));}
    else if(!r.d.d&&loc&&srvAt>myAt){onlSlotDrop(s);onlLS('gms-onl-upat'+x,String(srvAt));}/* máy khác đã xóa nhân vật ở ô này */}
  onlLS('gms-onl-owner',me);for(let s=0;s<ONL_SLOTS;s++){const t=onlLS(onlSK(s));if(t&&onlHash(t)!==ONL.uph[s])await onlUpload(true,onlSK(s));}return true;}
async function onlUpload(force,key){if(!ONL.acc||ONL.kick||(!ONLM&&!key))return;if(ONL.upBusy){if(!force)return;await ONL.upBusy;}
  const k=key||KEY,sl=onlSlotOf(k),x=onlSX(sl),s=k===onlSK(sl)&&onlLS(k);if(!s)return;/* chỉ gửi bản lưu online, không bao giờ gửi bản một người */const h=onlHash(s);if(h===ONL.uph[sl]&&!force)return;
  ONL.upBusy=(async()=>{try{const r=await onlApi(onlSP(sl),'PUT',{d:s});if(r.st===200){ONL.uph[sl]=h;onlLS('gms-onl-uph'+x,h);onlLS('gms-onl-upat'+x,String(r.d.at||0));ONL.upErr=0;}
    else if(r.st===401)onlAuthErr('auth');else ONL.upErr=1;}catch(_){ONL.upErr=1;}})();await ONL.upBusy;ONL.upBusy=null;}
setInterval(()=>{if(ONLM)onlUpload();},20000);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&ONLM&&ONL.acc){try{save();}catch(_){}onlUpload();}});
/* đăng nhập (nếu chưa) rồi tải bản lưu; false nếu người chơi bỏ qua hoặc không nối được server */
async function onlLogin(){for(let i=0;i<4;i++){if((!ONL.acc||!i)&&!await onlAuthAsk())return false;
  try{if(await onlSync())return true;}catch(e){toast('Không nối được server online, thử lại sau');return false;}}return false;}
/* bản do server phục vụ (không có chế độ một người): màn hình đầu chỉ có nút đăng nhập cho tới khi xong */
async function onlBoot(){ONL.gate=1;/* Đổi nhân vật: tải lại trang rồi vào thẳng màn chọn nhân vật, không xem lại video, không hỏi đăng nhập */
  let sw=0;try{sw=sessionStorage.getItem('gms-onl-swap');sessionStorage.removeItem('gms-onl-swap');}catch(_){}
  if(sw&&ONL.acc){try{if(scene==='trailer'&&typeof trlEnd==='function')trlEnd();}catch(_){}try{if(await onlSync()){ONL.gate=0;onlConnect();onlSlotPick();return;}}catch(_){}}
  /* chờ hết video giới thiệu rồi mới hiện đăng nhập */while(scene==='trailer')await new Promise(r=>setTimeout(r,150));if(await onlLogin()){ONL.gate=0;onlConnect();onlSlotPick();}else ONL.gate=2;}
/* màn chọn nhân vật: 3 ô, mỗi ô một hành trình riêng (bản lưu riêng trên server) */
function onlSlotInfo(s){try{const o=JSON.parse(onlLS(onlSK(s))||'null'),G=o&&o.G;if(!G||!G.party)return null;const h=G.party.find(u=>u&&u.id==='diep'),g=G.look&&G.look.g|0,H=typeof HEROS!=='undefined'&&HEROS[g];
  return{n:onlClean(G.hn||(G.look&&G.look.nm)||(h&&h.name)||'Minh Dạ').slice(0,18),cls:H?H.n:'Minh Dạ',lv:h?h.lv|0:1};}catch(_){return null;}}
async function onlSlotUse(s){ONL.slot=s;onlLS('gms-onl-slot',String(s));KEY=onlSK(s);SAVED=loadSave();
  /* mạng chậm: đợi hình nhân vật chính về hẳn rồi mới vào, không thì nhân vật hiện thành hình vẽ tạm */if(!ANIM.diep&&ONL.heroP){onlWaitMsg('Đang tải hình nhân vật...');try{await ONL.heroP;}catch(_){}onlWaitMsg(null);}
  if(SAVED)continueGame();else startNew();}
function onlWaitMsg(t){let d=document.getElementById('onlLoadMsg');if(!t){if(d)d.remove();return;}if(!d){d=document.createElement('div');d.id='onlLoadMsg';d.style.cssText='position:fixed;inset:0;z-index:40;display:flex;align-items:center;justify-content:center;background:#07040ecc;color:#ffe8a0;font:22px var(--font)';document.body.appendChild(d);}d.textContent=t;}
function onlSlotPick(){if(document.getElementById('onlSlots')||!ONL.acc)return;onlBuildUI();held.length=0;const d=document.createElement('div');d.id='onlSlots';document.body.appendChild(d);
  for(const ev of['keyup','pointerdown','touchstart','wheel'])d.addEventListener(ev,e=>e.stopPropagation(),{passive:true});
  d.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'&&e.target.tagName!=='BUTTON'){const b=d.querySelector('.sl.on .go');if(b)b.click();}});
  const go=s=>{d.remove();onlSlotUse(s);};
  const draw=()=>{d.innerHTML='<div class="box" tabindex="-1"><h3>Chọn nhân vật</h3><p class="note"></p><div class="list"></div><p class="err"></p><button class="out" type="button">Đăng xuất</button></div>';
    d.querySelector('.note').textContent='Tài khoản '+ONL.acc.u+' có '+ONL_SLOTS+' ô nhân vật. Mỗi nhân vật là một hành trình riêng.';const L=d.querySelector('.list');
    for(let s=0;s<ONL_SLOTS;s++){const i=onlSlotInfo(s),r=document.createElement('div');r.className='sl'+(s===ONL.slot?' on':'');r.dataset.s=s;
      const t=document.createElement('div');t.className='tx';const b=document.createElement('b'),sp=document.createElement('span');b.textContent=i?i.n:'Ô '+(s+1)+' trống';sp.textContent=i?i.cls+' · cấp '+i.lv:'Chưa có nhân vật';t.append(b,sp);r.appendChild(t);
      const g=document.createElement('button');g.type='button';g.className='go';g.textContent=i?'Chơi':'Tạo nhân vật';g.onclick=()=>go(s);r.appendChild(g);
      if(i){const x=document.createElement('button');x.type='button';x.className='del';x.textContent='Xóa';let sure=0;
        x.onclick=async()=>{if(!sure){sure=1;x.textContent='Xóa hẳn?';x.classList.add('sure');d.querySelector('.err').textContent='Bấm lần nữa để xóa '+i.n+'. Không lấy lại được.';return;}
          x.disabled=true;let r2;try{r2=await onlApi(onlSP(s),'PUT',{del:1});}catch(_){r2={st:0};}
          if(r2.st===200){onlSlotDrop(s);onlLS('gms-onl-upat'+onlSX(s),String(r2.d.at||0));draw();}else{x.disabled=false;d.querySelector('.err').textContent=r2.st===401?'Phiên đăng nhập hết hạn, tải lại trang.':'Không xóa được (mất mạng?), thử lại.';}};r.appendChild(x);}
      r.onclick=e=>{if(e.target.tagName==='BUTTON')return;ONL.slot=s;L.querySelectorAll('.sl').forEach(z=>z.classList.toggle('on',z===r));};L.appendChild(r);}
    d.querySelector('.out').onclick=e=>{e.target.disabled=true;onlLogout();};try{d.querySelector('.box').focus();}catch(_){}};
  draw();}
function onlAuthErr(m,x){ONL.dead=1;
  /* ban quản trị khóa nick (admin.js): giữ phiên để mở khóa xong vào lại được, chỉ báo lý do */
  if(m==='ban'){ONL.kick=1;ONL.conn=false;const u=x&&+x.until;ONL.err='Tài khoản đã bị khóa '+(u?'đến '+new Date(u).toLocaleString('vi-VN'):'vĩnh viễn')+(x&&x.why?'. Lý do: '+onlClean(x.why).slice(0,160):'')+'.';toast('Tài khoản đã bị khóa');try{say(ONL.err,'Ban quản trị');}catch(_){}onlUI();return;}
  if(m==='kick'){ONL.kick=1;ONL.conn=false;ONL.err='Ban quản trị đã đưa thầy ra khỏi game. Tải lại trang để vào lại.';toast('Đã bị đưa ra khỏi game');onlUI();return;}
  if(m==='dup'){ONL.kick=1;ONL.conn=false;ONL.err='Tài khoản này vừa vào game ở máy khác. Tiến trình ở máy này không được lưu lên server nữa.';toast('Tài khoản đang chơi ở máy khác');onlUI();return;}
  onlForget();ONL.err='Phiên đăng nhập hết hạn. Tải lại trang để đăng nhập lại.';toast('Phiên đăng nhập hết hạn, đăng nhập lại');onlUI();}
async function onlLogout(){try{save();}catch(_){}await onlUpload(true);try{await onlApi('/auth/logout','POST',{});}catch(_){}
  onlForget();for(let s=0;s<ONL_SLOTS;s++)onlSlotDrop(s);onlLS('gms-onl-owner',null);onlLS('gms-onl-slot',null);location.reload();}
/* ---------- đăng nhập bằng Google (Google Identity Services); chỉ hiện khi server có GOOGLE_CLIENT_ID và trang chạy trên https ---------- */
async function onlGcfg(){if(ONL.gcid!==undefined)return ONL.gcid;try{const r=await onlApi('/auth/config');ONL.gcid=r.st===200&&r.d.g||'';}catch(_){ONL.gcid='';}return ONL.gcid;}
function onlGok(){const h=location.hostname;return(location.protocol==='https:'||h==='localhost'||h==='127.0.0.1')&&!/; wv\)/.test(navigator.userAgent);}
function onlGsi(){return onlGsi.p||(onlGsi.p=new Promise((ok,no)=>{if(window.google&&google.accounts&&google.accounts.id)return ok();
  const sc=document.createElement('script');sc.src='https://accounts.google.com/gsi/client';sc.async=true;sc.onload=ok;sc.onerror=()=>{onlGsi.p=null;no(new Error('gsi'));};document.head.appendChild(sc);}));}
async function onlGButton(box,cb){if(!onlGok())return;const id=await onlGcfg();if(!id||!box.isConnected)return;
  try{await onlGsi();}catch(_){return;}if(!box.isConnected||!window.google||!google.accounts)return;
  if(onlGButton.id!==id){google.accounts.id.initialize({client_id:id,callback:r=>{if(ONL.gcb&&r&&r.credential)ONL.gcb(r.credential);},ux_mode:'popup',auto_select:false,cancel_on_tap_outside:true});onlGButton.id=id;}
  ONL.gcb=cb;box.hidden=false;const el=box.querySelector('.gbtn');
  google.accounts.id.renderButton(el,{type:'standard',theme:'filled_black',size:'large',text:'continue_with',shape:'rectangular',logo_alignment:'left',locale:'vi',width:Math.max(200,Math.min(320,el.clientWidth||300))});}
function onlAuthAsk(){onlBuildUI();held.length=0;return new Promise(done=>{
  const d=document.createElement('div');d.id='onlAuth';d.innerHTML=`<form autocomplete="on" class="f1"><h3>Giáng Ma Sư Online</h3><div class="cont" hidden><button class="cgo" type="button"></button><p class="or">hoặc đăng nhập / đăng ký tài khoản khác</p></div><div class="gbox" hidden><div class="gbtn"></div><p class="or">hoặc dùng tên đăng nhập</p></div><nav><button type="button" data-m="0">Đăng nhập</button><button type="button" data-m="1">Đăng ký</button></nav>
<label>Tên đăng nhập<input name="username" autocomplete="username" maxlength="16" autocapitalize="off" spellcheck="false"></label>
<label>Mật khẩu<input name="password" type="password" maxlength="64"></label><label class="r2">Nhập lại mật khẩu<input name="password2" type="password" maxlength="64" autocomplete="new-password"></label>
<p class="err"></p><button class="go" type="submit">Đăng nhập</button><button class="back" type="button">${ONL_DUAL?'Quay lại':'Để sau'}</button>
<p class="note"></p></form>
<form autocomplete="off" class="f2" hidden><h3>Tài khoản Google mới</h3><p class="note">Chọn tên đăng nhập cho tài khoản game (cũng là tên hiện trong game). Lần sau chỉ cần bấm nút Google.</p>
<label class="gn">Tên đăng nhập<input name="gname" maxlength="16" autocapitalize="off" spellcheck="false"></label>
<label class="gl">Tên đăng nhập đã có<input name="glu" autocomplete="username" maxlength="16" autocapitalize="off" spellcheck="false"></label><label class="gl">Mật khẩu<input name="glp" type="password" maxlength="64" autocomplete="current-password"></label>
<p class="err"></p><button class="go" type="submit">Tạo tài khoản</button><button class="back sw" type="button">Đã có tài khoản? Liên kết với Google</button><button class="back b2" type="button">Quay lại</button></form>`;document.body.appendChild(d);
  const f=d.querySelector('.f1'),f2=d.querySelector('.f2'),$=q=>d.querySelector(q),[iu,ip,ip2]=f.querySelectorAll('input');let mode=0,busyA=false;
  for(const ev of['keydown','keyup','pointerdown','touchstart','wheel'])d.addEventListener(ev,e=>e.stopPropagation(),{passive:true});
  const setMode=m=>{mode=m;d.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',+b.dataset.m===m));$('.r2').style.display=m?'':'none';$('.go').textContent=m?'Tạo tài khoản':'Đăng nhập';
    ip.autocomplete=m?'new-password':'current-password';$('.err').textContent='';$('.note').textContent=m?'Tên đăng nhập 3-16 ký tự (chữ không dấu, số, _), cũng là tên hiện trong game. Mật khẩu ít nhất 6 ký tự. Nhớ kỹ mật khẩu: hiện chưa có cách lấy lại.':'Tiến trình online lưu theo tài khoản: đăng nhập ở máy nào cũng chơi tiếp được.';};
  d.querySelectorAll('nav button').forEach(b=>b.onclick=()=>setMode(+b.dataset.m));setMode(onlLS('gms-onl-last')?0:1);if(onlLS('gms-onl-last'))iu.value=onlLS('gms-onl-last');
  const close=v=>{ONL.gcb=null;d.remove();try{cv.focus();}catch(_){}done(v);};
  const okAcc=r=>{ONL.acc={u:r.d.u,tok:r.d.tok};onlLS('gms-onl-acc',JSON.stringify(ONL.acc));onlLS('gms-onl-last',r.d.u);sfx('ok');close(true);};
  $('.back').onclick=()=>close(false);
  /* máy đã có phiên đăng nhập: một nút vào thẳng, vẫn đổi được sang tài khoản khác */
  if(ONL.acc){$('.cont').hidden=false;$('.cgo').textContent='Vào game: '+ONL.acc.u;$('.cgo').onclick=()=>{sfx('ok');close(true);};setMode(0);iu.value='';}
  /* Google: lần đầu server hỏi tên (f2), hoặc cho liên kết với tài khoản cũ bằng mật khẩu */
  let gcred='',glink=0;const $2=q=>f2.querySelector(q),[gn,glu,glp]=f2.querySelectorAll('input');
  const gMode=m=>{glink=m;f2.querySelectorAll('.gn').forEach(x=>x.style.display=m?'none':'');f2.querySelectorAll('.gl').forEach(x=>x.style.display=m?'':'none');
    $2('.go').textContent=m?'Liên kết và vào game':'Tạo tài khoản';$2('.sw').textContent=m?'Tạo tài khoản mới thay vì liên kết':'Đã có tài khoản? Liên kết với Google';
    $2('h3').textContent=m?'Liên kết tài khoản cũ':'Tài khoản Google mới';$2('.note').textContent=m?'Nhập tài khoản game đã có một lần. Sau đó bấm nút Google là vào được tài khoản này, mật khẩu cũ vẫn dùng được.':'Chọn tên đăng nhập cho tài khoản game (cũng là tên hiện trong game). Lần sau chỉ cần bấm nút Google.';$2('.err').textContent='';};
  $2('.sw').onclick=()=>gMode(glink?0:1);$2('.b2').onclick=()=>{f2.hidden=true;f.hidden=false;gcred='';};
  const gSend=async(body,errEl)=>{if(busyA)return;busyA=true;errEl.textContent='Đang gửi...';
    try{ONL.acc=null;const r=await onlApi('/auth/google','POST',body);
      if(r.st===200&&r.d.tok){okAcc(r);return;}
      if(r.st===200&&r.d.need){gcred=body.c;f.hidden=true;f2.hidden=false;gMode(0);gn.value=r.d.sug||'';errEl.textContent='';busyA=false;setTimeout(()=>gn.focus(),50);return;}
      errEl.textContent=r.d.err||('Lỗi server ('+r.st+')');if(r.st===400&&/hết hạn|không hợp lệ/.test(r.d.err||'')&&!f2.hidden){f2.hidden=true;f.hidden=false;$('.err').textContent=r.d.err;}}
    catch(_){errEl.textContent='Không nối được server. Kiểm tra mạng rồi thử lại.';}busyA=false;};
  f2.onsubmit=e=>{e.preventDefault();if(!gcred)return;
    if(glink){const u=glu.value.trim(),p=glp.value;if(!/^[a-zA-Z0-9_]{3,16}$/.test(u)||p.length<6){$2('.err').textContent='Nhập đúng tên đăng nhập và mật khẩu của tài khoản cũ';return;}gSend({c:gcred,u,p},$2('.err'));}
    else{const n=gn.value.trim();if(!/^[a-zA-Z0-9_]{3,16}$/.test(n)){$2('.err').textContent='Tên đăng nhập 3-16 ký tự, chỉ chữ không dấu, số và _';return;}gSend({c:gcred,n},$2('.err'));}};
  onlGButton(d.querySelector('.gbox'),c=>gSend({c},$('.err')));
  f.onsubmit=async e=>{e.preventDefault();if(busyA)return;const u=iu.value.trim(),p=ip.value;
    if(!/^[a-zA-Z0-9_]{3,16}$/.test(u)){$('.err').textContent='Tên đăng nhập 3-16 ký tự, chỉ chữ không dấu, số và _';return;}
    if(p.length<6){$('.err').textContent='Mật khẩu ít nhất 6 ký tự';return;}if(mode&&p!==ip2.value){$('.err').textContent='Hai lần nhập mật khẩu không giống nhau';return;}
    busyA=true;$('.go').disabled=true;$('.err').textContent='Đang gửi...';
    try{ONL.acc=null;const r=await onlApi(mode?'/auth/register':'/auth/login','POST',{u,p});
      if(r.st===200&&r.d.tok){okAcc(r);return;}
      $('.err').textContent=r.d.err||('Lỗi server ('+r.st+')');}catch(_){$('.err').textContent='Không nối được server. Kiểm tra mạng rồi thử lại.';}
    busyA=false;$('.go').disabled=false;};
  setTimeout(()=>{(iu.value?ip:iu).focus();},50);});}

/* ---------- đặt tên nhân vật: thay tên Minh Dạ có sẵn bằng tên người chơi chọn (G.hn) ---------- */
function onlHN(s){return ONLM&&G&&G.hn&&typeof s==='string'&&s.indexOf('Minh Dạ')>=0?s.split('Minh Dạ').join(G.hn):s;}
function onlHeroAsk(def,canBack=true){onlBuildUI();held.length=0;return new Promise(done=>{
  const d=document.createElement('div');d.id='onlAuth';d.innerHTML=`<form autocomplete="off"><h3>Đặt tên nhân vật</h3>
<label>Tên pháp sư của bạn<input name="hero" maxlength="12" spellcheck="false"></label>
<p class="err"></p><button class="go" type="submit">Bắt đầu</button>${canBack?'<button class="back" type="button">Quay lại</button>':''}
<p class="note">2-12 ký tự, có thể dùng chữ có dấu. Tên này thay cho Minh Dạ trong cả câu chuyện.</p></form>`;document.body.appendChild(d);
  const f=d.querySelector('form'),iu=f.querySelector('input'),$=q=>d.querySelector(q);iu.value=def||'';
  for(const ev of['keydown','keyup','pointerdown','touchstart','wheel'])d.addEventListener(ev,e=>e.stopPropagation(),{passive:true});
  const close=v=>{d.remove();try{cv.focus();}catch(_){}done(v);};
  if(canBack)$('.back').onclick=()=>close(null);
  f.onsubmit=e=>{e.preventDefault();const n=onlClean(iu.value).replace(/\s+/g,' ');
    if([...n].length<2||[...n].length>12){$('.err').textContent='Tên dài 2-12 ký tự';return;}sfx('ok');close(n);};
  setTimeout(()=>{iu.focus();iu.select();},50);});}
function onlHeroDef(){const a=ONL.acc&&ONL.acc.u||ONL.nm||'';return [...onlClean(a)].slice(0,12).join('');}
function onlHeroSet(n){G.hn=n;for(const u of G.party||[])if(u.id==='diep')u.name=n;}
/* bản lưu online cũ chưa có tên riêng: hỏi một lần khi vào tiếp */
async function onlHeroFix(){if(!G||G.hn)return;const hero=(G.party||[]).find(u=>u.id==='diep');
  const n=await onlHeroAsk(hero&&hero.name!=='Minh Dạ'?hero.name:onlHeroDef(),false);onlHeroSet(n);try{save();}catch(_){}}

/* ---------- sảnh: người chơi khác ---------- */
function onlPeers(ch){
  for(const p of ch.peers){if(p.sameTab){ONL.me=p.peer;break;}}
  const live=new Set();
  for(const p of ch.peers){if(p.sameTab||p.kind!=='viewer')continue;const s=p.presence||{};live.add(p.peer);
    let r=ONL.peers.get(p.peer);const fresh=!r;
    if(!r){r={peer:p.peer,x:+s.x||0,y:+s.y||0,sayI:0,sayT:'',sayAt:0};ONL.peers.set(p.peer,r);}
    r.nm=onlClean(s.nm).slice(0,18)||'Pháp Sư';r.hn=[...onlClean(s.hn)].slice(0,12).join('');r.bot=!!s.bot;r.lvp=s.lvp|0;r.guest=p.guest;r.tx=+s.x||0;r.ty=+s.y||0;r.f=s.f<0?-1:1;r.m=!!s.m;r.lv=s.lv|0;if(r.lvp&&G){const d=diep();r.lv=(d?d.lv:1)+r.lvp;}r.sc=String(s.sc||'');r.lk=s.lk&&typeof s.lk==='object'?s.lk:null;
    r.rl=s.rl|0;r.rp=s.rp|0||1000;r.w=s.w|0;r.l=s.l|0;r.on=s.sc&&s.sc!=='title';
    if(fresh||Math.abs(r.tx-r.x)>96||Math.abs(r.ty-r.y)>96){r.x=r.tx;r.y=r.ty;}
    const sy=s.say&&typeof s.say==='object'?s.say:null;
    if(fresh)r.sayI=0;
    if(sy&&typeof sy.i==='number'&&sy.i!==r.sayI){const t=onlClean(sy.t).slice(0,120);
      if(t&&!r.bot&&(!fresh||Date.now()-(+sy.at||0)<15000)){r.sayT=t;r.sayAt=performance.now();onlAddChat(r.nm,t,false);}
      r.sayI=sy.i;}
    onlDuelSignal(r,s.du);}
  for(const k of[...ONL.peers.keys()])if(!live.has(k)){const r=ONL.peers.get(k);ONL.peers.delete(k);
    if(ONL.inv&&ONL.inv.from===k){ONL.inv=null;}
    if(ONL.duel&&ONL.duel.to===k&&ONL.duel.st==='ask'){ONL.duel=null;toast(r.nm+' đã rời game');}}
  onlUI();}
function onlAddChat(nm,t,me,sys){onlPush(sys?1:0,{nm,t,me,sys});}
/* người chơi muốn khung chat chia 5 mục (bỏ danh sách người chơi): Trò chuyện (chung, đi qua presence 'say'), Hệ Thống,
   Tổ Đội, Riêng tư, Bang hội (ba mục sau đi qua server riêng, xem server/src/social.js). Số là mã tab; 2 là Tài khoản.
   7 là Giao dịch (chợ, giao dịch trực tiếp, hòm thư; server/src/trade.js): không nằm trong hàng mục chat mà mở bằng nút GIAO DỊCH riêng cạnh CHAT. */
const ONL_TABS=[[0,'Trò chuyện'],[1,'Hệ Thống'],[4,'Tổ Đội'],[5,'Riêng tư'],[6,'Bang hội'],[2,'⚙']];
Object.assign(ONL,{ch:{0:ONL.chat,1:[],4:[],6:[]},dm:new Map(),dmN:new Map(),dmUn:new Map(),dmTo:'',party:null,pinv:null,guild:null,glist:null,un:{},pick:null});
function onlPush(tab,m,key){m.at=Date.now();let L;if(tab===5){L=ONL.dm.get(key);if(!L){L=[];ONL.dm.set(key,L);}}else L=ONL.ch[tab];L.push(m);if(L.length>80)L.shift();
  const vis=ONL.open&&ONL.tab===tab&&(tab!==5||ONL.dmTo===key);
  if(!m.me&&!vis&&tab!==1){ONL.un[tab]=(ONL.un[tab]||0)+1;if(tab===5)ONL.dmUn.set(key,(ONL.dmUn.get(key)||0)+1);}
  onlUnread();if(!vis)onlFeed((tab===4?'[Đội] ':tab===5?'[Riêng] ':tab===6?'[Bang] ':tab===7?'[Giao dịch] ':'')+m.nm,m.t,m.me,!!m.sys);onlUI();}
function onlUnread(){ONL.unread=(ONL.un[0]||0)+(ONL.un[4]||0)+(ONL.un[5]||0)+(ONL.un[6]||0);}
/* nút CHAT mở mục chat có tin chưa đọc, không thì mục chat dùng gần nhất (không bao giờ là Giao dịch: 7 có nút riêng) */
function onlBestTab(){for(const t of[5,4,6,0])if(ONL.un[t])return t;const c=ONL.ctab|0;return [0,1,2,4,5,6].includes(c)?c:0;}
const onlSoc=()=>!!(ONL.room&&ONL.room.raw);
function onlRaw(o){if(onlSoc()&&ONL.conn){ONL.room.raw(o);return true;}toast('Chưa nối được server');return false;}
function onlDmKey(n){return onlClean(n).slice(0,18).toLowerCase();}
function onlDmOpen(n){const k=onlDmKey(n);if(!k)return;if(!ONL.dmN.has(k))ONL.dmN.set(k,onlClean(n).slice(0,18));if(!ONL.dm.has(k))ONL.dm.set(k,[]);ONL.dmTo=k;ONL.pick=null;onlOpen(5);}
function onlSocMsg(m){const T={party:4,guild:6,dm:5,trade:7};if(onlTrMsg(m))return 1;
  if(m.t==='cm'){const t=onlClean(m.m).slice(0,120),fr=onlClean(m.from).slice(0,18);if(!t||!fr)return 1;const me=fr.toLowerCase()===onlNick().toLowerCase();
    if(m.ch==='dm'){const on=me?onlClean(m.to).slice(0,18):fr,k=onlDmKey(on);ONL.dmN.set(k,on);onlPush(5,{nm:fr,t,me},k);}else if(T[m.ch])onlPush(T[m.ch],{nm:fr,t,me});return 1;}
  if(m.t==='note'){const t=onlClean(m.m).slice(0,160);if(!t)return 1;if(m.ch==='dm')toast(t);else onlPush(T[m.ch]||1,{nm:'Hệ Thống',t,sys:1});return 1;}
  if(m.t==='party'){ONL.party=Array.isArray(m.mem)?{lead:onlClean(m.lead).slice(0,18),mem:m.mem.map(x=>onlClean(x).slice(0,18))}:null;if(ONL.party)ONL.pinv=null;onlUI();return 1;}
  if(m.t==='pinv'){const f=onlClean(m.from).slice(0,18);if(!f)return 1;ONL.pinv={from:f,t0:performance.now()};onlPush(4,{nm:'Hệ Thống',t:f+' mời thầy vào tổ đội. Mở mục Tổ Đội để đồng ý.',sys:1});return 1;}
  if(m.t==='guild'){const g=m.g&&typeof m.g==='object'?m.g:null;ONL.guild=g?{n:onlClean(g.n).slice(0,16),lead:onlClean(g.lead).slice(0,18),mem:(Array.isArray(g.mem)?g.mem:[]).map(x=>({n:onlClean(x&&x.n).slice(0,18),on:!!(x&&x.on)}))}:null;onlUI();return 1;}
  if(m.t==='glist'){ONL.glist=(Array.isArray(m.list)?m.list:[]).map(x=>({n:onlClean(x&&x.n).slice(0,16),c:(x&&x.c)|0}));onlUI();return 1;}
  return 0;}
/* người chơi muốn tắt chat của các bot nhân vật (câu nói của peer có bot:1 bị bỏ qua) và thêm bot chat "Hệ Thống"
   lần lượt đọc từng mục trong Hướng dẫn chỉ số (GUIDE của game), mỗi phút một câu; vị trí đọc nhớ trong localStorage gms-sys */
const ONL_SYS='Hệ Thống',ONL_SYS_GAP=60000;let onlSysL=null,onlSysT=20000;
function onlSysList(){if(onlSysL)return onlSysL;const L=[];let sec='',tl='';
  try{for(const[t,k]of GUIDE){if(k===0){sec=t;tl='';}else if(k===4)tl=t;else if(k===3)L.push(t);
    else{const h=tl||sec,w=h.split(/[ (]/)[0];L.push(t.slice(0,25).includes(':')||t.startsWith(w)?t:h+': '+t);}}}catch(_){}
  return onlSysL=L;}
function onlSysTick(dt){if(!ONL.room)return;if((onlSysT-=dt)>0)return;onlSysT=ONL_SYS_GAP;const L=onlSysList();if(!L.length)return;
  let i=0;try{i=(+localStorage.getItem('gms-sys')||0)%L.length;localStorage.setItem('gms-sys',String(i+1));}catch(_){}
  onlAddChat(ONL_SYS,onlHN(L[i]),false,true);}
function onlSay(t){t=onlClean(t).slice(0,120);if(!t)return;const now=performance.now();if(now-ONL.sayAt<900){toast('Gõ chậm thôi thầy ơi');return;}
  ONL.sayI++;ONL.sayT=t;ONL.sayAt=now;onlAddChat(onlNick(),t,true);onlSend(true);}
/* gửi presence sảnh: tối đa 8 lần/giây, chỉ khi có thay đổi */
function onlSend(force){if(!ONL.room)return;const now=performance.now();if(!force&&now-ONL.lastSend<125)return;
  const P=onlPvp(),d=G?diep():null;
  const o={v:1,nm:onlNick(),sc:!G||scene==='title'?'title':AR&&AR.pvp?'pvp':scene==='arena'?'arena':scene==='battle'?'battle':scene==='map'?'map':'menu'};
  if(G&&o.sc!=='title'){o.x=Math.round(PL.px);o.y=Math.round(PL.py);o.f=PL.face<0?-1:1;o.m=PL.moving?1:0;o.lv=d?d.lv:1;if(G.hn)o.hn=G.hn;if(G.look)o.lk=G.look;o.rp=P.rp;o.w=P.w;o.l=P.l;if(G.realm)o.rl=G.realm|0;}
  if(ONL.sayI)o.say={i:ONL.sayI,t:ONL.sayT,at:Date.now()-Math.round(now-ONL.sayAt)};
  const D=ONL.duel;o.du=D&&D.st==='ask'?{to:D.to,n:D.n,st:'ask'}:D&&D.role==='b'?{to:D.to,n:D.n,st:'ok'}:ONL.inv&&ONL.inv.no?{to:ONL.inv.from,n:ONL.inv.n,st:'no'}:null;
  const j=JSON.stringify(o);if(j===ONL.lastJ&&!force)return;ONL.lastJ=j;ONL.lastSend=now;ONL.room.presence(o).catch(()=>{});}

/* ---------- vẽ người chơi khác trên bản đồ ---------- */
function onlDrawRow(y,camX,camY){if(!ONLM||!ONL.peers.size||!ANIM.diep)return;
  const myRl=G&&G.realm|0;
  for(const r of ONL.peers.values()){if(!r.on||r.sc==='title')continue;if((r.rl|0)!==myRl)continue; /* 15.41: người ở cõi khác (Linh/Quỷ/Ma) dùng tọa độ khác, không vẽ */if(Math.floor((r.y+8)/TS)!==y)continue;
    const hx=Math.round(r.x-camX),hy=Math.round(r.y-camY);if(hx<-40||hy<-60||hx>W+40||hy>H+40)continue;
    const tx=clamp(Math.round((r.x+8)/TS),0,MW-1),ty=clamp(Math.round((r.y+8)/TS),0,MH-1);if(!seen[ty*MW+tx])continue;
    c.globalAlpha=.3;rect(hx+4,hy+14,8,2,'#000');c.globalAlpha=1;
    const HF=onlPeerFrame(r.lk,r.mv?'w'+Math.floor(time/110):'w0',r.f<0);c.globalAlpha=r.sc==='map'?1:.55;c.drawImage(HF.img,hx+8-HF.ox,hy+15-HF.oy,HF.w,HF.h);c.globalAlpha=1;
    const top=hy+15-HF.oy-2,tag=(r.hn||r.nm)+(r.sc==='battle'||r.sc==='arena'||r.sc==='pvp'?' ⚔':'');
    txt(tag,hx+8,top-8,{size:7,align:'center',color:r.sc==='pvp'?'#ffb070':'#9fe8ff',outline:'#120d18'});
    if(ONL_BUBBLE&&r.sayT&&performance.now()-r.sayAt<6000){const L=wrap(r.sayT,90,7).slice(0,3),w=Math.min(96,Math.max(...L.map(l=>tw(l,7)))+8),h=L.length*8+4,bx=Math.round(hx+8-w/2),by=top-10-h;
      c.globalAlpha=.92;rect(bx,by,w,h,'#fff8e8');rect(bx,by+h,w,1,'#5a4a3a');rect(hx+7,by+h,3,2,'#fff8e8');c.globalAlpha=1;L.forEach((l,i)=>txt(l,hx+8,by+2+i*8,{size:7,align:'center',color:'#2a1a10'}));}}
  /* bong bóng chat của chính mình */
  if(ONL_BUBBLE&&ONL.sayT&&performance.now()-ONL.sayAt<6000&&Math.floor((PL.py+8)/TS)===y&&ONL.room){const hx=Math.round(PL.px-camX),hy=Math.round(PL.py-camY),L=wrap(ONL.sayT,90,7).slice(0,3),w=Math.min(96,Math.max(...L.map(l=>tw(l,7)))+8),h=L.length*8+4,bx=Math.round(hx+8-w/2),by=hy-34-h;
    c.globalAlpha=.92;rect(bx,by,w,h,'#e8fff0');rect(hx+7,by+h,3,2,'#e8fff0');c.globalAlpha=1;L.forEach((l,i)=>txt(l,hx+8,by+2+i*8,{size:7,align:'center',color:'#10301a'}));}}
function onlTick(dt){if(!ONLM){if(ONL.ui)onlUIFrame();return;}
  for(const r of ONL.peers.values()){const k=Math.min(1,dt/110);r.x+=(r.tx-r.x)*k;r.y+=(r.ty-r.y)*k;r.mv=r.m||Math.abs(r.tx-r.x)+Math.abs(r.ty-r.y)>1.5;}
  if(ONL.room){onlSend(false);if(AR&&AR.pvp)onlDuelSend();}onlSysTick(dt);onlTrTick(dt);
  const D=ONL.duel;if(D){if(D.st==='ask'&&performance.now()-D.t0>30000){toast('Không ai nhận lời thách đấu');ONL.duel=null;onlUI();}
    if(D.st==='go'&&onlFree()){D.st='run';run(onlDuelFlow);}}
  onlUIFrame();}
/* người chơi muốn bỏ số người online ở màn hình đầu và bản đồ; trên bản đồ có nút CHAT cạnh MENU */
function onlTitle(){}
/* v16.17.2: MENU/AUTO/SỰ KIỆN thu nhỏ thành một hàng 3 nút 20px dưới bản đồ nhỏ; CHAT là nút riêng cùng cỡ ngay dưới MENU */
function onlHudBtns(x,y,w,h,ty,sz){
  /* 16.66 UI Sơn mài: MENU, CHAT, GIAO DỊCH là nút tròn kiểu ấn triện (sealBtn) */
  if(h===19&&typeof sealBtn==='function'){const cy=y+h+2,gx=x+w+1;sealBtn(x,y,w,h,'MENU');sealBtn(x,cy,w,h,'CHAT','#2f4f6b');sealBtn(gx,cy,w,h,'GIAO\nDỊCH','#6a4a1a');
    const bd=(bx,n)=>{if(!n)return;n=String(Math.min(99,n));const bw=Math.max(7,n.length*4+3);rect(bx+w-bw+3,cy-2,bw,7,'#0c0a18');rect(bx+w-bw+4,cy-1,bw-2,5,'#d03030');txt(n,bx+w-bw/2+3,cy-3,{size:7,align:'center',color:'#fff'});};
    bd(x,ONL.unread);bd(gx,ONL.un[7]|0);return;}
  win(x,y,w,h,'#7a2a22','#5a1a18','#ffe8a0');txt('MENU',x+w/2,ty,{size:sz,align:'center',color:'#fff8e0'});
  const cy=y+h+2;win(x,cy,w,h,'#2a4a7a','#1a2a50','#ffe8a0');txt('CHAT',x+w/2,ty+h+2,{size:sz,align:'center',color:'#fff8e0'});
  const bdg=(bx,n)=>{if(!n)return;n=String(Math.min(99,n));const bw=Math.max(7,n.length*4+3);rect(bx+w-bw+3,cy-2,bw,7,'#0c0a18');rect(bx+w-bw+4,cy-1,bw-2,5,'#d03030');txt(n,bx+w-bw/2+3,cy-3,{size:7,align:'center',color:'#fff'});};
  /* người chơi muốn Giao dịch tách khỏi khung chat: nút GIAO DỊCH riêng cạnh CHAT (dưới AUTO), mở khung giao dịch riêng */
  const gx=x+w+1;win(gx,cy,w,h,'#6a4a1a','#4a3010','#ffe8a0');txt('GIAO',gx+w/2,cy+(h>14?1:0),{size:7,align:'center',color:'#fff4d0'});txt('DỊCH',gx+w/2,cy+(h>14?8:6),{size:7,align:'center',color:'#fff4d0'});
  bdg(x,ONL.unread);bdg(gx,ONL.un[7]|0);}
function onlHudHits(x,y,w,h){hit(x,y,w,h,()=>openMenu());hit(x,y+h+1,w,h,()=>{audio();onlOpen(onlBestTab());});hit(x+w+1,y+h+1,w,h,()=>{audio();onlOpen(7);});}

/* ---------- thách đấu ---------- */
function onlChallenge(peer,force){const r=ONL.peers.get(peer);if(!r)return;if(!force&&!onlFree()){toast('Đang bận, ra bản đồ rồi hãy thách đấu');return;}
  if(ONL.duel){toast('Thầy đang có một lời thách đấu');return;}
  const C=G.party.concat(G.box||[]).filter(u=>u.id!=='diep'&&(typeof loyOf!=='function'||loyOf(u)>=1));if(!C.length){toast('Cần ít nhất 1 đồng hành còn trung thành mới đấu được');return;}
  if(r.bot)return onlBotChallenge(r);
  ONL.duel={n:Math.random().toString(36).slice(2,10),to:peer,nm:r.nm,rp:r.rp,st:'ask',t0:performance.now()};onlSend(true);toast('Đã gửi lời thách đấu tới '+r.nm);onlUI();}
/* Đấu Trường: thách đấu người chơi online và bảng xếp hạng online (gộp từ bảng online vào menu đấu trường) */
async function onlArenaDuel(){if(!ONL.room){await say('Chưa nối được server online, thử lại sau.','Quản Đấu Trường');return false;}
  if(ONL.duel){await say('Thầy đang có một lời thách đấu chờ trả lời.','Quản Đấu Trường');return false;}
  const L=[...ONL.peers.values()].filter(r=>r.on).sort((p,q)=>(Math.abs(p.tx-PL.px)+Math.abs(p.ty-PL.py))-(Math.abs(q.tx-PL.px)+Math.abs(q.ty-PL.py))).slice(0,8);
  if(!L.length){await say('Chưa có người chơi nào khác đang online.','Quản Đấu Trường');return false;}
  const P=onlPvp(),i=await ask('Thách đấu online','Điểm PvP của thầy: '+arRank(P.rp)+' ('+P.rp+' điểm, '+P.w+' thắng / '+P.l+' thua). Chọn đối thủ: mỗi bên 3 đồng hành, ra sân lần lượt 1 chọi 1.',
    L.map(r=>({t:(r.hn||r.nm)+' · Lv '+r.lv+' · '+arRank(r.rp)+(r.sc!=='map'?' (đang bận)':''),dis:r.sc!=='map'})).concat([{t:'Quay lại',def:1}]));
  const r=L[i];if(!r)return false;onlChallenge(r.peer,true);return !!ONL.duel;}
async function onlArenaTop(){let d;try{d=await (await fetch(ONL.top)).json();}catch(_){d=null;}
  if(!Array.isArray(d)||!d.length){await say(d?'Chưa có ai trên bảng. Thắng hoặc thua một trận PvP là có tên.':'Không tải được bảng xếp hạng, thử lại sau.','Quản Đấu Trường');return;}
  const me=onlNick(),pos=d.findIndex(r=>r.nm===me),row=(r,k)=>(k+1)+'. '+(onlClean(r.hn).slice(0,12)||onlClean(r.nm).slice(0,18))+' · Lv '+(r.lv|0)+' · '+arRank(r.rp|0)+' ('+(r.rp|0)+') · '+(r.w|0)+'T/'+(r.l|0)+'B',pages=[];
  const top=d.slice(0,15);for(let k=0;k<top.length;k+=3)pages.push(top.slice(k,k+3).map((r,j)=>row(r,k+j)).join('\n'));
  pages.push(pos>=0?'Thầy đứng thứ '+(pos+1)+'/'+d.length+' trên bảng PvP toàn server.':'Thầy chưa có tên trên bảng PvP. Đấu một trận online là có tên.');
  await say(pages,'Bảng xếp hạng online');}
/* người chơi máy của server: luôn nhận lời (trừ khi đang đấu với người khác), trận chạy ở máy mình bằng AI đấu trường */
function onlBotChallenge(r){const nm=r.hn||r.nm;if(r.sc==='pvp'){toast(nm+' đang trong một trận khác');return;}
  const D={bot:1,n:'b'+Date.now().toString(36),to:r.peer,nm,rp:r.rp||1000,lv:r.lv||1,lvp:r.lvp,st:'ask',t0:performance.now()};ONL.duel=D;toast('Đã gửi lời thách đấu tới '+nm);onlUI();
  setTimeout(()=>{if(ONL.duel!==D)return;const q=ONL.peers.get(D.to);if(!q||q.sc==='pvp'){ONL.duel=null;toast(nm+' từ chối thách đấu');onlUI();return;}
    D.st='go';toast(nm+' nhận lời! Ra bản đồ để vào trận');onlUI();},ri(1200,2600));}
async function onlBotDuel(D){const P=onlPvp(),raw=x=>{try{ONL.room&&ONL.room.raw&&ONL.room.raw(x);}catch(_){}};raw({t:'botduel',b:D.to});
  const C=G.party.concat(G.box||[]).filter(u=>u.id!=='diep'&&(typeof loyOf!=='function'||loyOf(u)>=1));let sel;
  if(C.length>=3){await say(['Trận thách đấu với '+D.nm+'. Chọn 3 đồng hành ra sân.'],'Đấu Trường');
    sel=await new Promise(res=>{ARS={C,sel:ARLAST.filter(u=>C.includes(u)).slice(0,3),col:0,i:0,sc:0,res,prev:scene};scene='arsel';});if(sel)ARLAST=sel.slice();}
  else{sel=C.slice(0,3);await say(['Thầy chưa đủ 3 đồng hành, '+sel.map(u=>u.name).join(', ')+' sẽ ra sân.'],'Đấu Trường');}
  if(!sel){raw({t:'botres',b:D.to,cancel:1});ONL.duel=null;onlSend(true);onlUI();toast('Đã hủy trận');return;}
  const z=clamp(Math.floor((D.rp-750)/260),0,5),ids=[];for(let i=0;i<3;i++){let id;for(let t=0;t<12;t++){id=poolPick(clamp(z-ri(0,1),0,5));if(!ids.includes(id))break;}ids.push(id);}
  const avg=Math.round(sel.reduce((s,u)=>s+u.lv,0)/sel.length),lv=D.lvp?clamp(Math.max(...sel.map(u=>u.lv))+D.lvp,1,LVMAX):clamp(avg+clamp(Math.round((D.rp-P.rp)/110),-4,6),1,LVMAX),te=ids.map(id=>makeUnit(id,D.lvp?lv:clamp(lv+ri(-1,1),1,LVMAX)));
  await say(['Đội của '+D.nm+': '+te.map(u=>u.name+' Lv '+u.lv).join(', ')+'.'],'Đấu Trường');
  const ta=sel.map(u=>({...u,b:{}}));scene='trans';sfx('enc');held.length=0;await tween(450,t=>{stripes=t;});
  setLand(true);await new Promise(r=>setTimeout(r,350));const L=arLay();
  AR={L,ta:ta.slice(),sa:sel.slice(),te:te.slice(),ai:0,ei:0,kills:0,a:null,e:null,pj:[],pops:[],fx:[],rg:[],sl:[],shk:0,sha:0,flash:0,phase:'ready',pt:1300,t:0,hold:null,res:null,foe:D.nm+' (người chơi)',iq:clamp((D.rp-700)/1500,.1,1)};
  AR.a=arFighter(AR.ta[0],'a',AR.sa[0]);AR.e=arFighter(AR.te[0],'e');
  scene='arena';await tween(350,t=>{stripes=1-t;});
  const win=await new Promise(r=>{AR.res=r;});const kills=AR.kills,quit=AR.quit;
  scene='trans';await tween(350,t=>{stripes=t;});AR=null;AJ.on=false;setLand(false);await new Promise(r=>setTimeout(r,300));scene='map';await tween(350,t=>{stripes=1-t;});
  raw({t:'botres',b:D.to,win:!!win});ONL.duel=null;
  const E=arElo(P.rp,D.rp),d=Math.max(6,Math.round(32*Math.abs((win?1:0)-E)));
  if(win){P.w++;P.rp+=d;const sv=gainSilver(rv(20+avg*2));for(const u of sel)await expTo(u,rv(Math.round(expNeed(u.lv,u)*.2)),true);
    blogAdd('Thắng '+D.nm+' (người chơi) · +'+d+' điểm PvP');sfx('got');
    await say(['Thầy thắng '+D.nm+'! Nhận '+sv+' bạc, đồng hành ra sân nhận kinh nghiệm.','+'+d+' điểm PvP → '+P.rp+' ('+arRank(P.rp)+') · '+P.w+' thắng / '+P.l+' thua.'],'Đấu Trường');}
  else{P.l++;P.rp=Math.max(600,P.rp-d);for(const u of sel)await expTo(u,rv(Math.round(expNeed(u.lv,u)*.05*(1+kills))),true);
    blogAdd('Thua '+D.nm+' (người chơi) · -'+d+' điểm PvP');
    await say([(quit?'Thầy bỏ cuộc. ':'')+'Thua '+D.nm+', hạ được '+kills+'/'+te.length+' đồng hành của đối thủ.','-'+d+' điểm PvP → '+P.rp+' ('+arRank(P.rp)+') · '+P.w+' thắng / '+P.l+' thua.'],'Đấu Trường');}
  save();onlSend(true);onlUI();}
function onlDuelSignal(r,du){const me=ONL.me;if(!me)return;const ok=du&&typeof du==='object'&&du.to===me&&typeof du.n==='string';
  const D=ONL.duel;
  if(D&&D.st==='ask'&&D.to===r.peer&&ok&&du.n===D.n){
    if(du.st==='ok'){D.st='go';D.role='a';toast(r.nm+' nhận lời! Ra bản đồ để vào trận');onlUI();}
    else if(du.st==='no'){ONL.duel=null;toast(r.nm+' từ chối thách đấu');onlUI();}}
  if(ok&&du.st==='ask'){if(!ONL.inv||ONL.inv.n!==du.n){if(ONL.duel&&ONL.duel.st!=='ask')return;ONL.inv={from:r.peer,n:du.n,nm:r.nm,rp:r.rp,t0:performance.now()};sfx('enc');onlUI();}}
  else if(ONL.inv&&ONL.inv.from===r.peer&&!ONL.inv.no&&!(ok&&du.n===ONL.inv.n)){ONL.inv=null;onlUI();}}
function onlAccept(){const I=ONL.inv;if(!I)return;if(!onlFree()){toast('Xong việc đang làm rồi hãy nhận');return;}
  const C=G.party.concat(G.box||[]).filter(u=>u.id!=='diep'&&(typeof loyOf!=='function'||loyOf(u)>=1));if(!C.length){toast('Cần ít nhất 1 đồng hành còn trung thành mới đấu được');return;}
  ONL.duel={n:I.n,to:I.from,nm:I.nm,rp:I.rp,st:'ok',role:'b',t0:performance.now()};ONL.inv=null;onlSend(true);ONL.duel.st2='ok';
  setTimeout(()=>{if(ONL.duel&&ONL.duel.n===I.n&&ONL.duel.st==='ok')ONL.duel.st='go';},250);onlClose();onlUI();}
function onlDecline(){const I=ONL.inv;if(!I)return;I.no=1;onlSend(true);setTimeout(()=>{if(ONL.inv===I){ONL.inv=null;onlSend(true);onlUI();}},2500);onlUI();}

/* ---------- trận PvP ---------- */
function onlWaitFoe(D,pred,ms,msg){return new Promise(res=>{const t0=performance.now();D.waitMsg=msg;
  const iv=setInterval(()=>{const p=onlFoe(D);if(p&&pred(p.presence)){clearInterval(iv);D.waitMsg='';res(p);}
    else if(D.cancel||performance.now()-t0>ms){clearInterval(iv);D.waitMsg='';res(null);}},120);});}
function onlFoe(D){if(!D.r)return null;return D.r.peers().find(p=>!p.sameTab&&p.kind==='viewer')||null;}
async function onlDuelFlow(){const D=ONL.duel;if(!D)return;if(D.bot)return onlBotDuel(D);
  try{D.r=await ONL.room.join('duel-'+D.n);}catch(e){toast('Không vào được phòng đấu');ONL.duel=null;onlSend(true);return;}
  onlSend(true);
  const C=G.party.concat(G.box||[]).filter(u=>u.id!=='diep'&&(typeof loyOf!=='function'||loyOf(u)>=1));let sel;
  if(C.length>=3){await say(['Trận thách đấu với '+D.nm+'. Chọn 3 đồng hành ra sân (đối thủ cũng đang chọn).'],'Đấu Trường');
    sel=await new Promise(res=>{ARS={C,sel:ARLAST.filter(u=>C.includes(u)).slice(0,3),col:0,i:0,sc:0,res,prev:scene};scene='arsel';});
    if(sel)ARLAST=sel.slice();}
  else{sel=C.slice(0,3);await say(['Thầy chưa đủ 3 đồng hành, '+sel.map(u=>u.name).join(', ')+' sẽ ra sân.'],'Đấu Trường');}
  if(!sel){await onlDuelEnd(D);toast('Đã hủy trận');return;}
  const P=onlPvp();
  await D.r.presence({rdy:1,nm:onlNick(),rp:P.rp,tm:sel.map(u=>({id:u.id,n:u.name,lv:u.lv}))}).catch(()=>{});
  const foe=await onlWaitFoe(D,s=>s&&s.rdy&&Array.isArray(s.tm),90000,'Đang chờ '+D.nm+' chọn đội...');
  if(!foe){await onlDuelEnd(D);await say(D.cancel?'Đã hủy trận.':D.nm+' không vào trận. Trận bị hủy.','Đấu Trường');return;}
  const fs=foe.presence,te=fs.tm.slice(0,3).map(t=>{const id=SPECIES[t&&t.id]?t.id:'den_long';return{id,name:onlClean(t.n).slice(0,24)||SPECIES[id].name,lv:clamp(t.lv|0,1,LVMAX)};});
  if(!te.length){await onlDuelEnd(D);return;}
  D.foeRp=fs.rp|0||D.rp||1000;
  const ta=sel.map(u=>({...u,b:{}}));scene='trans';sfx('enc');held.length=0;await tween(450,t=>{stripes=t;});
  setLand(true);await new Promise(r=>setTimeout(r,350));const L=arLay();
  AR={L,ta:ta.slice(),sa:sel.slice(),te:te.slice(),ai:0,ei:0,kills:0,a:null,e:null,pj:[],pops:[],fx:[],rg:[],sl:[],shk:0,sha:0,flash:0,phase:'ready',pt:1800,t:0,hold:null,res:null,foe:D.nm+' (người chơi)',iq:.5,
    pvp:{D,hi:0,hits:[],pi:0,pjs:[],seenHit:0,seenPj:0,lastSend:0,lost:0,eix:0,out:0,eKo:-1}};
  AR.a=arFighter(AR.ta[0],'a',AR.sa[0]);AR.e=onlStubFighter(AR.te[0]);
  scene='arena';await tween(350,t=>{stripes=1-t;});
  const win=await new Promise(r=>{AR.res=r;});const kills=AR.kills,quit=AR.quit,left=AR.pvp.left;if(!win)AR.pvp.out=1;AR.pvp.lastSend=0;onlDuelSend();
  scene='trans';await tween(350,t=>{stripes=t;});AR=null;AJ.on=false;setLand(false);await new Promise(r=>setTimeout(r,300));scene='map';await tween(350,t=>{stripes=1-t;});
  await onlDuelEnd(D);
  const E=arElo(P.rp,D.foeRp),d=Math.max(6,Math.round(32*Math.abs((win?1:0)-E)));
  if(win){P.w++;P.rp+=d;const avg=Math.round(sel.reduce((s,u)=>s+u.lv,0)/sel.length),sv=gainSilver(rv(20+avg*2));for(const u of sel)await expTo(u,rv(Math.round(expNeed(u.lv,u)*.2)),true);
    blogAdd('Thắng '+D.nm+' (người chơi) · +'+d+' điểm PvP');sfx('got');
    await say([(left?D.nm+' rời trận. ':'')+'Thầy thắng '+D.nm+'! Nhận '+sv+' bạc, đồng hành ra sân nhận kinh nghiệm.','+'+d+' điểm PvP → '+P.rp+' ('+arRank(P.rp)+') · '+P.w+' thắng / '+P.l+' thua.'],'Đấu Trường');}
  else{P.l++;P.rp=Math.max(600,P.rp-d);for(const u of sel)await expTo(u,rv(Math.round(expNeed(u.lv,u)*.05*(1+kills))),true);
    blogAdd('Thua '+D.nm+' (người chơi) · -'+d+' điểm PvP');
    await say([(quit?'Thầy bỏ cuộc. ':'')+'Thua '+D.nm+', hạ được '+kills+'/'+te.length+' đồng hành của đối thủ.','-'+d+' điểm PvP → '+P.rp+' ('+arRank(P.rp)+') · '+P.w+' thắng / '+P.l+' thua.'],'Đấu Trường');}
  save();onlSend(true);}
async function onlDuelEnd(D){if(D.r){try{await D.r.leave();}catch(_){}D.r=null;}if(ONL.duel===D)ONL.duel=null;onlSend(true);onlUI();}
/* hiệu ứng sàn đấu (bản 12.4+ có arFx*); bản cũ không có thì bỏ qua */
const ONL_HY=typeof arFxHit==='function'?11:16,ONL_HR=typeof arFxHit==='function'?11:15;
function onlFx(k,...a){try{if(k==='hit'&&typeof arFxHit==='function')arFxHit(...a);else if(k==='ko'&&typeof arFxKO==='function')arFxKO(...a);
  else if(k==='slash'&&typeof arFxSlash==='function')arFxSlash(...a);else if(k==='trail'&&typeof arFxTrail==='function')arFxTrail(...a);else if(k==='upd'&&typeof arFxUpdate==='function')arFxUpdate(...a);}catch(e){}}
function onlStubFighter(t){const u=makeUnit(t.id,t.lv);u.name=t.name;const f=arFighter(u,'e');f.net=1;return f;}
/* v16.42: tạo hình nhân vật. ANIM.diep.fr đã là tạo hình của chính mình (lookApply), nên người chơi khác vẽ bằng lookFrames(look của họ); không có look = hình gốc. Minh Dạ không ra sân PvP nên đấu trường không cần */
function onlBaseA(){return (typeof MC!=='undefined'&&MC.orig&&MC.orig.a)||(typeof lookMD==='function'&&ANIM.diep?lookMD():ANIM.diep);}
/* 16.68: nữ chính Linh Nhi (look.g===1) có tấm hình riêng (khung, box, pose, hmk khác Minh Dạ): người chơi khác vẽ theo lookAnim(look của họ) */
function onlPeerA(lk){try{if(typeof lookAnim==='function'&&ANIM.diep){const A=lookAnim(lk||{});if(A&&A.pose&&A.box)return A;}}catch(e){}return onlBaseA();}
function onlLookFr(lk){const a=onlBaseA();let L=null;if(lk&&lk.v===2)return a.fr0||a.fr;try{if(typeof lookFrames==='function')L=lookFrames(lk||{});}catch(e){L=null;}return L&&L.fr||a.fr0||a.fr;}
function onlWalkN(A){if(!A._wn){let n=0;while(A.pose['w'+n]!=null)n++;A._wn=n||1;}return A._wn;}
function onlPeerFrame(lk,k,fl){if(lk&&lk.v===2&&typeof mcPeerAnim==='function'){let A=null;try{A=mcPeerAnim(mcKey(lk));}catch(e){A=null;}if(A)return heroMapFrame(k,fl,A);}
  const a=onlPeerA(lk),F=onlLookFr(lk),m=/^w(\d+)$/.exec(k);if(m)k='w'+(+m[1]%onlWalkN(a));const pi=a.pose[k]!=null?a.pose[k]:(a.pose.w0!=null?a.pose.w0:0),f=F[pi]||F[0],img=fl?flip(f):f,[bx,by,bw,bh]=a.box,K=a.hmk||HMK;
  return{img,w:a.w*K,h:a.h*K,ox:(fl?a.w-bx-bw/2:bx+bw/2)*K,oy:(by+bh)*K};}
/* bên đánh tự tính sát thương rồi gửi đi; bên bị đánh trừ máu khi nhận */
function onlHurtRemote(a,b,x,o){const P=AR.pvp;if(AR.phase!=='fight')return;
  const hit=h=>{h.i=++P.hi;P.hits.push(h);if(P.hits.length>12)P.hits.shift();};
  /* đối thủ đang né: báo sang để máy họ hiện NÉ và hồi linh lực (13.4) */
  if(b.inv>0){if(!b.mp0){b.mp0=1;arPop(b.x,b.y-21,'NÉ','#c8f0ff');hit({d:0,n:1});}return;}
  if(typeof arCalc!=='function'){onlHurtOld(a,b,x,o,hit);return;}
  /* 13.1: bên đánh tính trúng/chí mạng/sát thương bằng công thức đánh theo lượt (arCalc) với chỉ số đối thủ gửi sang,
     rồi gửi kèm hiệu ứng (bỏng, độc, suy yếu, phá giáp, choáng, mê loạn...) để máy đối thủ tự áp lên đồng hành của họ */
  const f=arCalc(a,b,x,o.hitB||0,o.crB||0,o.mg!==undefined?o.mg:a.cmag);
  if(!o.auto&&!((R()*100+R()*100)/2<f.hit)){arPop(b.x,b.y-21,'TRƯỢT','#d0d8ff');sfx('miss');hit({d:0,m:1});return;}
  if(b.decoy){b.decoy=0;sfx('seal');arPop(b.x,b.y-27,'HÌNH NHÂN GIẤY','#f0e0b0');hit({d:0,dc:1});return;}
  const cr=!o.auto&&R()*100<f.crt;let d=cr?f.dmg*2:f.dmg;const T=typeof ARTURN==='number'?ARTURN:1500,e={};
  if(o.burn&&R()<o.burn)e.burn=3*T;
  if(o.poison&&R()<o.poison){e.burn=3*T;e.psn=1;}
  if(o.weak)e.weak=3*T;if(o.brk)e.brk=3*T;
  if(o.stun&&R()<o.stun)e.stun=T;
  if(o.inf&&R()<(o.p??1)){const tn=(o.tn||1)+1;if(o.inf==='stun')e.stun=tn*T*.6;else{e[o.inf]=tn*T;if(o.inf==='burn'&&o.bleed)e.bld=1;}}
  /* trợ chiến: đồng đội đang chờ của mình đánh thêm nửa đòn, cộng vào cùng một đòn gửi đi */
  if(o.rally){const A=AR;for(const u of A.ta.slice(A.ai+1)){const v=Math.max(1,Math.round(arCalc({u,atk:u.atk,skl:u.skl},b,1).dmg*.5));d+=v;arPop(b.x,b.y-30,u.name+' trợ chiến','#9ad8ff');}}
  hit({d,c:cr?1:0,e});b.hurt=220;sfx(cr?'crit':'hit');arPop(b.x,b.y-21,String(d),cr?'#ffe060':'#ffffff');if(cr)arPop(b.x,b.y-30,'CHÍ MẠNG!','#ffd040');onlFx('hit',a,b,o,cr);
  if(o.drain&&a.hp>0){const v=Math.max(1,Math.round(d*(o.drain===true?.5:o.drain)));a.hp=Math.min(a.mhp,a.hp+v);arPop(a.x,a.y-23,'+'+v,'#80ff90');}}
/* kỹ năng nguyền (Suy yếu, Mê loạn) đặt thẳng trạng thái lên đối thủ: gửi sang để máy đối thủ áp vào */
function onlCurse(op,k,ms){const P=AR&&AR.pvp;if(!P||op!==AR.e)return;P.hits.push({i:++P.hi,d:0,x:1,e:{[k]:ms}});if(P.hits.length>12)P.hits.shift();}
/* bản game cũ (trước 13.1) không có arCalc */
function onlHurtOld(a,b,x,o,hit){if(typeof arHit==='function'&&R()*100>arHit(a,b)){arPop(b.x,b.y-21,'TRƯỢT','#d0d8ff');sfx('miss');hit({d:0,m:1});return;}
  const r=arDmg(a,b,x),e={};if(o.stun&&R()<.6)e.stun=900;if(o.slow)e.slow=2500;hit({d:r.d,c:r.cr?1:0,e});
  b.hurt=220;sfx(r.cr?'crit':'hit');arPop(b.x,b.y-21,(r.cr?'!':'')+r.d,r.cr?'#ffe060':'#ffffff');onlFx('hit',a,b,o,r.cr);
  if(o.drain){const v=Math.round(r.d*.5);a.hp=Math.min(a.mhp,a.hp+v);arPop(a.x,a.y-23,'+'+v,'#80ff90');}}
function onlTakeHit(h){const A=AR,b=A.a;if(!b||b.hp<=0||A.phase!=='fight')return;
  if(b.inv>0||h.n){if(!b.mp0){b.mp0=1;arPop(b.x,b.y-21,'NÉ','#c8f0ff');if(typeof arMp==='function')arMp(b,6);}return;}
  if(h.m){arPop(b.x,b.y-21,'TRƯỢT','#d0d8ff');sfx('miss');return;}
  if(h.dc){b.decoy=0;sfx('seal');arPop(b.x,b.y-27,'HÌNH NHÂN GIẤY','#f0e0b0');return;}
  const d=h.x?0:clamp(h.d|0,0,99999);if(!h.x){b.hp=Math.max(0,b.hp-d);b.hurt=220;b.kb=(A.e&&A.e.x>b.x?-1:1)*4;
  arPop(b.x,b.y-21,String(d),h.c?'#ffe060':'#ff8080');if(h.c)arPop(b.x,b.y-30,'CHÍ MẠNG!','#ffd040');sfx(h.c?'crit':'hit');if(A.e)onlFx('hit',A.e,b,{},!!h.c);}
  if(b.hp<=0){b.act={k:'down',t:1e9};sfx('fail');onlFx('ko',b);return;}
  const e=h.e&&typeof h.e==='object'?h.e:{},ms=v=>clamp(+v||0,0,20000),T=typeof ARTURN==='number'?ARTURN:1500,st=b.st||(b.st={});
  if(h.s)e.stun=900;if(h.w)e.slow=2500;
  if(e.stun){b.stun=ms(e.stun);arPop(b.x,b.y-27,e.stun>T?'ĐÓNG BĂNG':'CHOÁNG',e.stun>T?'#a8e8ff':'#ffe060');}
  if(e.slow){b.slow=ms(e.slow);arPop(b.x,b.y-27,'CHẬM','#90ff90');}
  if(e.burn){st.burn=ms(e.burn);b.bt=T;b.psn=e.psn?1:0;b.bld=e.bld?1:0;arPop(b.x,b.y-27,e.psn?'TRÚNG ĐỘC':e.bld?'CHẢY MÁU':'BỎNG',e.psn?'#b8e070':e.bld?'#ff6060':'#ff8a3a');}
  if(e.weak){st.weak=ms(e.weak);arPop(b.x,b.y-27,'SUY YẾU','#c8a8ff');}
  if(e.brk){st.brk=ms(e.brk);arPop(b.x,b.y-27,'PHÁ GIÁP','#ff9a6a');}
  if(e.conf){st.conf=ms(e.conf);arPop(b.x,b.y-27,'MÊ LOẠN','#ffd27a');}}
function onlDuelSend(){const A=AR,P=A.pvp,D=P.D;if(!D.r)return;const now=performance.now();if(now-P.lastSend<60)return;P.lastSend=now;
  const F=A.L.F,f=A.a,q=v=>Math.round(v*1000)/1000;
  const o={ix:A.ai,out:P.out||(A.phase==='end'&&!A.win)?1:0,ph:A.phase};
  if(f)Object.assign(o,{id:f.id,n:f.name,lv:f.lv,hp:Math.ceil(f.hp),mhp:f.mhp,mp:Math.round(f.mp),mmp:f.mmp,def:f.def,sp:f.spd,sk:f.skl,dc:f.decoy?1:0,es:f.st?{w:f.st.weak>0?1:0,b:f.st.brk>0?1:0,p:f.st.phase>0?1:0,c:f.st.conf>0?1:0,u:f.st.burn>0?1:0}:0,x:q((f.x-F.x)/F.w),y:q((f.y-F.y)/F.h),f:f.face,mv:f.mv?1:0,
    k:f.act?f.act.k:'',sh:f.shield>0?1:0,bf:f.buff>0?1:0,st:f.stun>0?1:0,iv:f.inv>0?1:0});
  o.hits=P.hits;o.pj=P.pjs;D.r.presence(o).catch(()=>{});}
function onlArUpdate(dt){const A=AR,P=A.pvp,F=A.L.F;A.t+=dt;if(A.fx)onlFx('upd',dt);A.pops.forEach(p=>{p.life-=dt;p.y-=dt*.02;});A.pops=A.pops.filter(p=>p.life>0);
  /* đối thủ */
  const foe=onlFoe(P.D),s=foe&&foe.presence;
  if(!foe){P.lost+=dt;if(P.lost>6000&&A.phase!=='end'){P.left=1;A.kills=A.te.length;arEnd(true);}}else P.lost=0;
  if(s&&typeof s.ix==='number'){
    if(s.ix>P.eix&&s.ix<A.te.length+6){P.eix=s.ix;A.ei=s.ix;A.kills=Math.min(s.ix,A.te.length);const t=A.te[s.ix]||{id:s.id,name:s.n,lv:s.lv};A.e=onlStubFighter({id:SPECIES[s.id]?s.id:t.id,name:String(s.n||t.name).slice(0,24),lv:s.lv|0||t.lv});}
    const e=A.e;if(e&&typeof s.x==='number'){const tx=F.x+(1-clamp(s.x,0,1))*F.w,ty=F.y+clamp(+s.y||0,0,1)*F.h;
      if(e.nx===undefined){e.x=tx;e.y=ty;}e.nx=1;const k=Math.min(1,dt/70),x0=e.x,y0=e.y;e.x+=(tx-e.x)*k;e.y+=(ty-e.y)*k;
      if(dt>0){e.vx=(e.x-x0)/dt;e.vy=(e.y-y0)/dt;e.wp=(e.wp||0)+Math.hypot(e.x-x0,e.y-y0);}e.face=-(s.f<0?-1:1);
      if(typeof s.hp==='number'){if(s.hp<e.hp-.5&&!e.hurt)e.hurt=160;e.hp=clamp(s.hp,0,1e6);}if(s.mhp>0)e.mhp=s.mhp;if(typeof s.mp==='number')e.mp=s.mp;if(s.mmp>0)e.mmp=s.mmp;if(s.def>=0)e.def=s.def;if(s.sp>=0)e.spd=s.sp;if(s.sk>=0)e.skl=s.sk;e.decoy=s.dc?1:0;if(e.st){const q=s.es||{};e.st.weak=q.w?500:0;e.st.brk=q.b?500:0;e.st.phase=q.p?500:0;e.st.conf=q.c?500:0;}
      e.inv=s.iv?200:0;if(!s.iv)e.mp0=0;else if(e.gh&&(!e.gh.length||e.gh[e.gh.length-1].life<215))e.gh.push({x:e.x,y:e.y,life:260});e.shield=s.sh?500:0;e.buff=s.bf?500:0;e.stun=s.st?200:0;e.mv=s.mv?1:0;const nk=s.k?String(s.k).slice(0,12):'';if(nk==='sweep'&&e.lastK!=='sweep')onlFx('slash',e);e.lastK=nk;e.act=e.hp<=0?{k:'down',t:1e9}:nk?{k:nk,t:200}:null;
      if(e.hp<=0&&P.eKo!==P.eix){P.eKo=P.eix;arPop(e.x,e.y-30,e.name+' bị hạ!','#ffe070');sfx('fail');onlFx('ko',e);}}
    if(Array.isArray(s.hits))for(const h of s.hits){if(!h||typeof h.i!=='number'||h.i<=P.seenHit)continue;P.seenHit=h.i;onlTakeHit(h);}
    if(Array.isArray(s.pj))for(const p of s.pj){if(!p||typeof p.i!=='number'||p.i<=P.seenPj)continue;P.seenPj=p.i;
      A.pj.push({home:p.h?1:0,x:F.x+(1-clamp(+p.x||0,0,1))*F.w,y:F.y+clamp(+p.y||0,-.5,1.5)*F.h,vx:-(+p.vx||0)*F.w,vy:(+p.vy||0)*F.h,side:'e',ghost:1,col:/^#[0-9a-f]{6}$/i.test(p.c)?p.c:'#ffd060',r:clamp(+p.r||3,2,6),life:1500,el:/^[a-z]{1,12}$/.test(p.el)?p.el:'spirit',sk:p.sk?1:0});}
    if(s.out&&A.phase!=='end'){A.kills=A.te.length;arEnd(true);}}
  if(A.phase==='ready'){A.pt-=dt;if(A.pt<=0){A.phase='fight';sfx('enc');}}
  for(const f of[A.a,A.e])if(f)arTick(f,dt);
  if(A.phase!=='fight')return;const a=A.a,e=A.e;
  let vx=AJ.on?AJ.vx:0,vy=AJ.on?AJ.vy:0;if(held.includes('left'))vx-=1;if(held.includes('right'))vx+=1;if(held.includes('up'))vy-=1;if(held.includes('down'))vy+=1;
  if(!a.dash){arMove(a,vx,vy,dt);if(Math.abs(vx)>.2)a.face=vx>0?1:-1;else if(!a.mv&&e)a.face=e.x>=a.x?1:-1;}
  if(A.hold)arAttack(a);
  for(const p of A.pj){if(p.side==='a'&&!p.nid){p.nid=++P.pi;P.pjs.push({i:p.nid,x:Math.round((p.x-F.x)/F.w*1000)/1000,y:Math.round((p.y-F.y)/F.h*1000)/1000,vx:Math.round(p.vx/F.w*1000)/1000,vy:Math.round(p.vy/F.h*1000)/1000,c:p.col,r:p.r,el:p.el||'',sk:p.sk?1:0,h:p.home?1:0});if(P.pjs.length>6)P.pjs.shift();}
    if(p.home){const t0=p.side==='a'?e:a;if(t0){const dx=t0.x-p.x,dy=t0.y-8-p.y,dd=Math.hypot(dx,dy)||1;p.vx=dx/dd*140;p.vy=dy/dd*140;}}
    p.x+=p.vx*dt/1000;p.y+=p.vy*dt/1000;p.life-=dt;onlFx('trail',p,dt);const t=p.side==='a'?e:a;
    if(t&&t.hp>0&&Math.abs(p.x-t.x)<11&&Math.abs(p.y-(t.y-ONL_HY))<ONL_HR){p.life=0;if(!p.ghost)arHurt(p.f,t,p.x2,p);}
    if(p.x<F.x-10||p.x>F.x+F.w+10)p.life=0;}
  A.pj=A.pj.filter(p=>p.life>0);
  if(a.hp<=0&&!a.gone){a.gone=1;A.phase='ko';A.pt=1300;A.ko=a;}}
function onlArNext(){const A=AR,P=A.pvp,L=A.L.F;A.ko=null;A.ai++;if(A.rg)A.rg.length=0;
  if(A.ai>=A.ta.length){A.ai=A.ta.length-1;P.out=1;onlDuelSend();P.lastSend=0;return arEnd(false);}
  A.a=arFighter(A.ta[A.ai],'a',A.sa[A.ai],A.hpr&&A.hpr.get(A.ta[A.ai]));if(A.hpr)A.hpr.delete(A.ta[A.ai]);A.a.x=L.x+L.w*.2;A.a.y=A.e?A.e.y:A.a.y;A.phase='ready';A.pt=900;}

/* ---------- giao diện HTML phủ lên canvas (chat, danh sách người chơi, lời mời) ---------- */
function onlBuildUI(){if(ONL.ui)return ONL.ui;const st=document.createElement('style');st.textContent=`
#onlBtn{position:fixed;right:8px;top:80px;z-index:20;font:13px var(--font);line-height:1.1;color:#e8f8ff;background:#1d2a4abb;border:1px solid #6a8ad0;border-radius:4px;padding:1px 5px;cursor:pointer;display:none}
#onlBtn b{display:inline-block;min-width:10px;margin-left:3px;padding:0 3px;border-radius:6px;background:#c03030;color:#fff;font-weight:normal}
#onlFeed{position:fixed;left:8px;bottom:40px;z-index:19;max-width:min(70vw,360px);pointer-events:none;display:flex;flex-direction:column;gap:2px}
#onlFeed div{font:17px var(--font);color:#fff0c8;background:#0c0818c0;padding:1px 6px;border-radius:4px;transition:opacity .6s;overflow-wrap:anywhere}
#onlFeed i{font-style:normal;color:#9fe8ff}#onlFeed div.sys i,#onlBody p.sys i{color:#ffd870}
#onlPanel{position:fixed;z-index:30;left:50%;top:50%;transform:translate(-50%,-50%);width:min(94vw,440px);height:min(84dvh,560px);display:none;flex-direction:column;background:#151022f2;border:2px solid #f0d890;border-radius:6px;color:#f1e6c8;font:18px var(--font);user-select:text;-webkit-user-select:text;touch-action:auto}
#onlPanel header{display:flex;flex-wrap:wrap;gap:4px;padding:6px;border-bottom:1px solid #3b2f4a}#onlPanel header button{font-size:16px;padding:2px 6px}#onlPanel header button.un::after{content:' •';color:#ff7a6a}
#onlPick{display:none;flex-wrap:wrap;gap:4px;align-items:center;padding:4px 6px;border-top:1px solid #3b2f4a;color:#9fe8ff}#onlPick button.b{padding:1px 8px}
#onlBody p i.nm{cursor:pointer;text-decoration:underline dotted}#onlBody .chips{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px}#onlBody .chips .b.on{background:#7a2a22;border-color:#f0d890;color:#fff}#onlBody .b{font-size:16px;padding:1px 8px}
#onlPanel header button,#onlPanel .b{font:18px var(--font);color:#f1e6c8;background:#2c2440;border:1px solid #5a4a6a;border-radius:4px;padding:2px 10px;cursor:pointer}
#onlPanel header button.on{background:#7a2a22;border-color:#f0d890;color:#fff}
#onlPanel header .x{margin-left:auto}#onlPanel header .ttl{display:none;font:20px var(--font);color:#ffe8a0;padding:2px 4px}#onlPanel.tr header [data-t]{display:none}#onlPanel.tr header .ttl{display:block}
#onlBody{flex:1;overflow:auto;padding:6px 8px;overscroll-behavior:contain}
#onlBody p{margin:0 0 3px;overflow-wrap:anywhere}#onlBody p i{font-style:normal;color:#9fe8ff}#onlBody p.me i{color:#a8f0b0}
#onlBody .row{display:flex;align-items:center;gap:6px;padding:4px 0;border-bottom:1px solid #2a2236}#onlBody .row span{flex:1;min-width:0}#onlBody .row small{display:block;color:#a397b6;font-size:16px}
#onlPanel footer{display:flex;gap:4px;padding:6px;border-top:1px solid #3b2f4a}
#onlPanel input{flex:1;min-width:0;font:18px var(--font);color:#fff;background:#0c0a18;border:1px solid #5a4a6a;border-radius:4px;padding:3px 6px}
#onlPanel .note{color:#a397b6;font-size:16px;margin:4px 0}
#onlInv{position:fixed;z-index:31;left:50%;top:max(10px,env(safe-area-inset-top));transform:translateX(-50%);display:none;gap:6px;align-items:center;background:#3a1a1af2;border:2px solid #f0d890;border-radius:6px;padding:6px 10px;color:#fff0c8;font:18px var(--font);max-width:94vw;flex-wrap:wrap;justify-content:center}
#onlInv button{font:18px var(--font);border-radius:4px;padding:2px 12px;cursor:pointer;border:1px solid #f0d890}
#onlInv .ok{background:#c0602a;color:#fff}#onlInv .no{background:#2c2440;color:#f1e6c8}
#onlWait{position:fixed;z-index:31;left:50%;bottom:max(14px,env(safe-area-inset-bottom));transform:translateX(-50%);display:none;gap:8px;align-items:center;background:#151022f0;border:1px solid #f0d890;border-radius:6px;padding:4px 10px;color:#fff0c8;font:18px var(--font)}
#onlAuth{position:fixed;inset:0;z-index:40;display:flex;align-items:center;justify-content:center;background:#07040ecc;touch-action:auto}
#onlAuth form{width:min(92vw,360px);background:#151022f8;border:2px solid #f0d890;border-radius:6px;padding:10px 14px;color:#f1e6c8;font:18px var(--font);display:flex;flex-direction:column;gap:6px;user-select:text;-webkit-user-select:text}
#onlAuth h3{margin:0;text-align:center;color:#ffe8a0;font:24px var(--font)}
#onlAuth nav{display:flex;gap:4px}#onlAuth nav button{flex:1;font:18px var(--font);color:#f1e6c8;background:#2c2440;border:1px solid #5a4a6a;border-radius:4px;padding:3px;cursor:pointer}
#onlAuth nav button.on{background:#7a2a22;border-color:#f0d890;color:#fff}
#onlAuth label{display:flex;flex-direction:column;font-size:16px;color:#c8bcd8}
#onlAuth input{font:20px var(--font);color:#fff;background:#0c0a18;border:1px solid #5a4a6a;border-radius:4px;padding:4px 6px;margin-top:2px}
#onlAuth .go{font:20px var(--font);background:#c0602a;color:#fff;border:1px solid #f0d890;border-radius:4px;padding:4px;cursor:pointer}#onlAuth .go:disabled{opacity:.6}
#onlAuth .back{font:17px var(--font);background:#2c2440;color:#f1e6c8;border:1px solid #5a4a6a;border-radius:4px;padding:2px;cursor:pointer}
#onlAuth .gbox{display:flex;flex-direction:column;align-items:center;gap:4px}#onlAuth .gbox[hidden],#onlAuth form[hidden]{display:none}#onlAuth .gbtn{width:100%;display:flex;justify-content:center;min-height:44px}
#onlAuth .cont{display:flex;flex-direction:column;align-items:stretch;gap:4px}#onlAuth .cont[hidden]{display:none}#onlAuth .cont .or{text-align:center}#onlAuth .cgo{font:20px var(--font);background:#c0602a;color:#fff;border:1px solid #f0d890;border-radius:4px;padding:4px;cursor:pointer}
#onlAuth .or{margin:0;color:#a397b6;font-size:15px}
#onlAuth .err{margin:0;min-height:1.1em;color:#ff9a8a;font-size:16px}#onlAuth .note{margin:0;color:#a397b6;font-size:15px}
#onlSlots{position:fixed;inset:0;z-index:40;display:flex;align-items:center;justify-content:center;background:#07040ecc;touch-action:auto}
#onlSlots .box{width:min(94vw,420px);background:#151022f8;border:2px solid #f0d890;border-radius:6px;padding:10px 14px;color:#f1e6c8;font:18px var(--font);display:flex;flex-direction:column;gap:6px;outline:none}
#onlSlots h3{margin:0;text-align:center;color:#ffe8a0;font:24px var(--font)}#onlSlots .note{margin:0;color:#a397b6;font-size:15px}#onlSlots .err{margin:0;min-height:1.1em;color:#ff9a8a;font-size:16px}
#onlSlots .list{display:flex;flex-direction:column;gap:6px}#onlSlots .sl{display:flex;align-items:center;gap:6px;background:#221a34;border:1px solid #5a4a6a;border-radius:5px;padding:6px 8px;cursor:pointer}
#onlSlots .sl.on{border-color:#f0d890;background:#3a2236}#onlSlots .tx{flex:1;display:flex;flex-direction:column;min-width:0}#onlSlots .tx b{color:#fff;font-weight:normal;font-size:20px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#onlSlots .tx span{color:#c8bcd8;font-size:15px}
#onlSlots .go{font:18px var(--font);background:#c0602a;color:#fff;border:1px solid #f0d890;border-radius:4px;padding:3px 10px;cursor:pointer}
#onlSlots .del{font:16px var(--font);background:#2c2440;color:#f1e6c8;border:1px solid #5a4a6a;border-radius:4px;padding:3px 8px;cursor:pointer}#onlSlots .del.sure{background:#7a2a22;border-color:#ff9a8a;color:#fff}
#onlSlots .out{font:17px var(--font);background:#2c2440;color:#f1e6c8;border:1px solid #5a4a6a;border-radius:4px;padding:2px;cursor:pointer}
#onlWait button{font:17px var(--font);background:#2c2440;color:#f1e6c8;border:1px solid #5a4a6a;border-radius:4px;cursor:pointer}`;
  document.head.appendChild(st);const d=document.createElement('div');d.innerHTML=`<button id="onlBtn" type="button">🌐 <span>…</span></button><div id="onlFeed"></div>
<div id="onlPanel" role="dialog" aria-label="Chơi online"><header>${ONL_TABS.map(([t,l])=>`<button data-t="${t}"${t===2?` aria-label="${onlSrv()?'Tài khoản':'Tên'}"`:''}>${l}</button>`).join('')}<b class="ttl">Giao dịch</b><button class="x" aria-label="Đóng">✕</button></header><div id="onlBody"></div><div id="onlPick"></div><footer></footer></div>
<div id="onlInv"><span></span><button class="ok" type="button">Nhận</button><button class="no" type="button">Từ chối</button></div><div id="onlWait"><span></span><button type="button">Hủy</button></div>`;
  document.body.appendChild(d);const $=s=>d.querySelector(s);
  const U={btn:$('#onlBtn'),feed:$('#onlFeed'),panel:$('#onlPanel'),body:$('#onlBody'),pick:$('#onlPick'),foot:$('#onlPanel footer'),inv:$('#onlInv'),wait:$('#onlWait')};
  for(const el of[U.panel,U.inv,U.wait,U.btn])for(const ev of['keydown','keyup','pointerdown','touchstart','wheel'])el.addEventListener(ev,e=>e.stopPropagation(),{passive:true});
  U.btn.onclick=()=>{audio();onlOpen(onlBestTab());};
  U.panel.querySelector('.x').onclick=onlClose;U.panel.querySelectorAll('header [data-t]').forEach(b=>b.onclick=()=>onlOpen(+b.dataset.t));
  U.inv.querySelector('.ok').onclick=()=>{audio();onlAccept();};U.inv.querySelector('.no').onclick=onlDecline;
  U.wait.querySelector('button').onclick=()=>{if(ONL.duel)ONL.duel.cancel=1;};
  ONL.ui=U;return U;}
function onlOpen(t){if(scene!=='map'&&scene!=='title'){toast('Ra bản đồ rồi mở bảng online');return;}const U=onlBuildUI();ONL.tab=t|0;if(ONL.tab!==7&&ONL.tab!==3)ONL.ctab=ONL.tab;ONL.open=true;U.panel.style.display='flex';ONL.un[ONL.tab]=0;if(ONL.tab===5&&!ONL.dmTo&&ONL.dm.size){let bk='',bt=-1;for(const[k,L]of ONL.dm){const at=(ONL.dmUn.get(k)?1e15:0)+(L.length?L[L.length-1].at:0);if(at>bt){bt=at;bk=k;}}ONL.dmTo=bk;}if(ONL.tab===5&&ONL.dmTo)ONL.dmUn.delete(ONL.dmTo);if(ONL.tab===5&&!ONL.dmTo)ONL.un[5]=[...ONL.dmUn.values()].reduce((a,b)=>a+b,0);if(ONL.tab===7)onlTrReq(ONL.tsub|0,1);onlUnread();held.length=0;onlRender();}
function onlClose(){ONL.open=false;if(ONL.ui)ONL.ui.panel.style.display='none';try{cv.focus();}catch(_){}}
function onlFeed(nm,t,me,sys){const U=onlBuildUI(),el=document.createElement('div');if(sys)el.className='sys';const i=document.createElement('i');i.textContent=nm+': ';el.appendChild(i);el.appendChild(document.createTextNode(t));
  U.feed.appendChild(el);while(U.feed.children.length>3)U.feed.firstChild.remove();setTimeout(()=>{el.style.opacity='0';setTimeout(()=>el.remove(),700);},sys?10000:6000);}
function onlUI(){onlUIq=1;}
function onlStatus(r){return r.sc==='battle'?'đang đánh quái':r.sc==='arena'?'ở đấu trường':r.sc==='pvp'?'đang đấu PvP':r.sc==='menu'?'đang xem menu':r.sc==='title'?'ở màn hình chờ':'trên bản đồ';}
function onlRender(){const U=onlBuildUI();if(!ONL.open)return;U.panel.classList.toggle('tr',ONL.tab===7);U.panel.setAttribute('aria-label',ONL.tab===7?'Giao dịch':'Chơi online');U.panel.querySelectorAll('header [data-t]').forEach(b=>{const t=+b.dataset.t;b.classList.toggle('on',t===ONL.tab);b.classList.toggle('un',t!==ONL.tab&&!!ONL.un[t]);});
  const B=U.body,Ft=U.foot,Pk=U.pick;B.textContent='';Ft.textContent='';Pk.textContent='';Pk.style.display='none';
  const note=t=>{const p=document.createElement('p');p.className='note';p.textContent=t;B.appendChild(p);return p;};
  const btn=(t,f,par=B)=>{const b=document.createElement('button');b.className='b';b.type='button';b.textContent=t;b.onclick=()=>{audio();f(b);};par.appendChild(b);return b;};
  const msgs=L=>{for(const m of L){const p=document.createElement('p');if(m.me)p.className='me';else if(m.sys)p.className='sys';const i=document.createElement('i');i.textContent=m.nm+': ';
      if(!m.me&&!m.sys&&onlSoc()){i.className='nm';i.title='Nhắn riêng hoặc mời vào tổ đội';i.onclick=()=>{ONL.pick=m.nm;onlRender();};}
      p.appendChild(i);p.appendChild(document.createTextNode(m.t));B.appendChild(p);}setTimeout(()=>{B.scrollTop=B.scrollHeight;},0);};
  const input=(ph,fn,{max=120,lab='Gửi',lab2,fn2}={})=>{const inp=document.createElement('input');inp.maxLength=max;inp.placeholder=ONL.room?ph:'Chưa kết nối';inp.disabled=!ONL.room;inp.enterKeyHint='send';
    const go=f=>{const v=onlClean(inp.value);if(!v)return;if(f(v)!==false)inp.value='';inp.focus();};
    Ft.appendChild(inp);btn(lab,()=>go(fn),Ft).disabled=!ONL.room;if(lab2)btn(lab2,()=>go(fn2),Ft).disabled=!ONL.room;
    inp.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();go(fn);}});
    if(ONL.inpFocus!==false)setTimeout(()=>{if(ONL.open&&matchMedia('(pointer:fine)').matches)inp.focus();},0);return inp;};
  if(ONL.room&&ONL.dead&&ONL.err)note(ONL.err);
  if(!ONL.room){note(ONL.err||'Đang kết nối...');note('Bản online cần mở trên claude.ai. Bạn bè được chủ game chia sẻ link artifact là vào chơi cùng được.');}
  if(ONL.pick&&onlSoc()&&[0,4,6].includes(ONL.tab)){const nm=ONL.pick;Pk.style.display='flex';const sp=document.createElement('span');sp.textContent=nm+':';Pk.appendChild(sp);
    btn('Nhắn riêng',()=>onlDmOpen(nm),Pk);if(!ONL.party||ONL.party.mem.length<4)btn('Mời tổ đội',()=>{if(onlRaw({t:'pinv',to:nm})){ONL.pick=null;onlUI();}},Pk);
    if(!ONL.trade)btn('Giao dịch',()=>{if(onlRaw({t:'tinv',to:nm})){ONL.pick=null;ONL.tsub=3;onlOpen(7);}},Pk);btn('✕',()=>{ONL.pick=null;onlRender();},Pk);}
  const soc=()=>{if(onlSoc())return true;note('Tổ đội, nhắn riêng, bang hội và giao dịch chỉ có khi chơi trên server game.giangmaluc.workers.dev (hoặc app Android), không có trong bản chạy trên claude.ai.');return false;};
  if(ONL.tab===0){if(!ONL.chat.length)note('Chưa có tin nhắn. Mọi người đang mở game đều thấy tin nhắn của thầy.'+(onlSoc()?' Chạm tên một người để nhắn riêng hoặc mời vào tổ đội.':''));
    msgs(ONL.chat);input('Nhập tin nhắn...',v=>{onlSay(v);});}
  else if(ONL.tab===7){if(!soc())return;onlTrView(B,note,btn,input);}
  else if(ONL.tab===1){note('Hệ Thống đọc lần lượt từng mục trong Hướng dẫn chỉ số, mỗi phút một mục.');msgs(ONL.ch[1]);}
  else if(ONL.tab===4){if(!soc())return;const I=ONL.pinv;
    if(I&&performance.now()-I.t0<60000){const r=document.createElement('div');r.className='chips';const sp=document.createElement('span');sp.textContent=I.from+' mời thầy vào tổ đội ';r.appendChild(sp);
      btn('Đồng ý',()=>{onlRaw({t:'pans',from:I.from,ok:1});ONL.pinv=null;onlUI();},r);btn('Từ chối',()=>{onlRaw({t:'pans',from:I.from,ok:0});ONL.pinv=null;onlUI();},r);B.appendChild(r);}
    const P=ONL.party;
    if(P){note('Tổ đội ('+P.mem.length+'/4): '+P.mem.map(x=>x===P.lead?'★ '+x:x).join(', '));const r=document.createElement('div');r.className='chips';btn('Rời đội',()=>{onlRaw({t:'pleave'});},r);B.appendChild(r);}
    else note('Thầy chưa có tổ đội. Chạm tên một người trong mục Trò chuyện rồi chọn Mời tổ đội, hoặc nhập tên tài khoản ở dưới. Tổ đội tối đa 4 người, thoát game là rời đội.');
    msgs(ONL.ch[4]);
    if(P)input('Nhắn cho tổ đội...',v=>{onlRaw({t:'pmsg',m:v});});else input('Tên người chơi muốn mời...',v=>{onlRaw({t:'pinv',to:v});},{max:18,lab:'Mời'});}
  else if(ONL.tab===5){if(!soc())return;const ks=[...ONL.dm.keys()];
    if(ks.length){const r=document.createElement('div');r.className='chips';for(const k of ks){const n=ONL.dmUn.get(k);btn((ONL.dmN.get(k)||k)+(n?' ('+n+')':''),()=>{ONL.dmTo=k;onlOpen(5);},r).classList.toggle('on',k===ONL.dmTo);}
      btn('+ Người khác',()=>{ONL.dmTo='';onlRender();},r);B.appendChild(r);}
    const k=ONL.dmTo;
    if(k){const L=ONL.dm.get(k)||[];if(!L.length)note('Tin nhắn riêng với '+(ONL.dmN.get(k)||k)+' chỉ hai người thấy. Người kia phải đang online mới nhận được.');msgs(L);
      input('Nhắn riêng cho '+(ONL.dmN.get(k)||k)+'...',v=>{onlRaw({t:'dm',to:ONL.dmN.get(k)||k,m:v});});}
    else{note('Chạm tên một người trong khung chat rồi chọn Nhắn riêng, hoặc nhập tên tài khoản ở dưới.');input('Tên người chơi...',v=>{onlDmOpen(v);},{max:18,lab:'Nhắn'});}}
  else if(ONL.tab===6){if(!soc())return;const g=ONL.guild;
    if(g){const on=g.mem.filter(x=>x.on);note('Bang '+g.n+' · '+g.mem.length+' thành viên, '+on.length+' online · Bang chủ: '+g.lead);
      note('Đang online: '+on.map(x=>x.n).join(', '));const r=document.createElement('div');r.className='chips';
      btn('Rời bang',b=>{if(!b.dataset.ok){b.dataset.ok=1;b.textContent='Bấm lần nữa để rời bang';return;}onlRaw({t:'gleave'});},r);B.appendChild(r);
      msgs(ONL.ch[6]);input('Nhắn cho bang hội...',v=>{onlRaw({t:'gmsg',m:v});});}
    else{note('Thầy chưa vào bang hội nào. Lập bang mới, hoặc gia nhập một bang có sẵn (tối đa 30 thành viên).');
      if(!ONL.glist&&!ONL.glReq&&ONL.conn){ONL.glReq=1;onlRaw({t:'glist'});setTimeout(()=>{ONL.glReq=0;},5000);}
      if(ONL.glist){if(!ONL.glist.length)note('Chưa có bang hội nào.');for(const x of ONL.glist){const r=document.createElement('div');r.className='row';const sp=document.createElement('span');sp.textContent=x.n;const sm=document.createElement('small');sm.textContent=x.c+'/30 thành viên';sp.appendChild(sm);r.appendChild(sp);
        btn('Gia nhập',()=>{onlRaw({t:'gjoin',n:x.n});ONL.glist=null;},r);B.appendChild(r);}}
      if(ONL.ch[6].length)msgs(ONL.ch[6]);
      input('Tên bang hội (2-16 ký tự)',v=>{onlRaw({t:'gcreate',n:v});ONL.glist=null;},{max:16,lab:'Lập bang',lab2:'Gia nhập',fn2:v=>{onlRaw({t:'gjoin',n:v});ONL.glist=null;}});}}
  else if(ONL.tab===3){if(!ONL.top){note('Bảng xếp hạng toàn server chỉ có khi chơi bằng server riêng.');return;}
    if(!ONL.topD||Date.now()-ONL.topAt>20000){ONL.topAt=Date.now();note('Đang tải...');fetch(ONL.top).then(r=>r.json()).then(d=>{ONL.topD=Array.isArray(d)?d:[];onlUI();}).catch(()=>{ONL.topD=[];onlUI();});if(!ONL.topD)return;}
    note('Bảng xếp hạng PvP toàn server (cập nhật khi người chơi online).');
    ONL.topD.slice(0,50).forEach((r,i)=>{const row=document.createElement('div');row.className='row';const sp=document.createElement('span');sp.textContent=(i+1)+'. '+onlClean(r.nm).slice(0,18);
      const sm=document.createElement('small');sm.textContent='Lv '+(r.lv|0)+' · '+arRank(r.rp|0)+' ('+(r.rp|0)+' điểm) · '+(r.w|0)+'T/'+(r.l|0)+'B';sp.appendChild(sm);row.appendChild(sp);B.appendChild(row);});
    if(!ONL.topD.length)note('Chưa có ai trên bảng. Thắng hoặc thua một trận PvP là có tên.');}
  else if(onlSrv()&&ONL.acc){note('Tài khoản: '+ONL.acc.u+'. Tên này hiện trên đầu nhân vật và trong chat.');
    note(ONL.kick?'Tài khoản đang chơi ở máy khác: tiến trình ở máy này không được lưu lên server.':ONL.upErr?'Chưa gửi được tiến trình lên server (mất mạng?), game sẽ thử lại.':'Tiến trình được lưu lên server theo tài khoản.');
    note('Đang chơi nhân vật ô '+(ONL.slot+1)+'/'+ONL_SLOTS+'. Đổi nhân vật thì game lưu lại rồi mở màn chọn nhân vật.');
    const q3=document.createElement('button');q3.className='b';q3.textContent='Đổi nhân vật';q3.style.marginRight='6px';q3.onclick=async()=>{q3.disabled=true;try{save();}catch(_){}await onlUpload(true);try{sessionStorage.setItem('gms-onl-swap','1');}catch(_){}location.reload();};B.appendChild(q3);
    const q=document.createElement('button');q.className='b';q.textContent='Đăng xuất';q.onclick=()=>{q.disabled=true;onlLogout();};B.appendChild(q);
    if(ONL_DUAL){note('Chế độ online dùng bản lưu riêng. Về chế độ một người thì game tải lại, tiến trình online vẫn được lưu.');const q2=document.createElement('button');q2.className='b';q2.textContent='Về chế độ một người';q2.style.marginLeft='6px';q2.onclick=onlLeaveMode;B.appendChild(q2);}}
  else{note('Tên hiện trên đầu nhân vật và trong chat (tối đa 18 ký tự).');const inp=document.createElement('input');inp.maxLength=18;inp.value=onlNick();const sb=document.createElement('button');sb.className='b';sb.textContent='Lưu tên';
    sb.onclick=()=>{const v=onlClean(inp.value).slice(0,18);if(!v)return;ONL.nm=v;try{localStorage.setItem('gms-onl-nm',v);}catch(_){}onlSend(true);toast('Đã đổi tên: '+v);onlOpen(2);};
    inp.addEventListener('keydown',e=>{if(e.key==='Enter')sb.onclick();});Ft.appendChild(inp);Ft.appendChild(sb);
    if(ONL_DUAL){note('Chế độ online dùng bản lưu riêng. Về chế độ một người thì game tải lại, tiến trình online vẫn được lưu.');const q=document.createElement('button');q.className='b';q.textContent='Về chế độ một người';q.onclick=onlLeaveMode;B.appendChild(q);}}}
/* ---------- Giao dịch giữa người chơi: Chợ, giao dịch trực tiếp, Hòm thư (server/src/trade.js) ----------
   người chơi muốn mua bán trang bị và đồng hành (pet) với nhau. Đồ đem bán / đem đổi được bỏ khỏi bản lưu ngay và ghi vào G.esc
   (ký gửi, có mã n) cho tới khi server trả lời xr: ok thì xóa, không ok thì trả đồ lại. Đồ nhận được nằm trong Hòm thư,
   tự vào túi / đội / tháp khi thầy đang ở bản đồ và còn chỗ; thư đã nhận ghi trong G.mailDone để không nhận hai lần. */
Object.assign(ONL,{mkt:null,mktK:'',mktQ:'',mmine:null,mail:[],trade:null,tinv:null,tsub:0,tsel:null,tRefs:[],tS:0,mailT:0,xchkT:0,cseq:0,xseq:-1});ONL.ch[7]=[];
const ONL_TSUB=['Chợ','Bán','Đang bán','Giao dịch','Hòm thư'];
function onlNonce(){let s='';while(s.length<14)s+=Math.random().toString(36).slice(2);return s.slice(0,14);}
function onlClone(o){return JSON.parse(JSON.stringify(o));}
function onlTrOk(){return onlSoc()&&ONL.conn&&!ONL.kick&&!ONL.dead;}
/* tên + mô tả ngắn của một món (k: 'it' trang bị, 'u' đồng hành, 's' bạc) */
function onlObj(k,d){try{if(k==='s')return{nm:(d|0)+' bạc',ds:''};
  if(k==='g'){d=d||{};const a=[d.s&&d.s+' bạc',d.hp&&d.hp+' thuốc máu',d.mp&&d.mp+' thuốc linh lực',d.mer&&d.mer+' công đức'].filter(Boolean);return{nm:a.length?'Quà: '+a.join(', '):'Thư của Ban quản trị',ds:''};}
  if(k==='it')return{nm:onlClean(d.n).slice(0,40),ds:(typeof SLOTN!=='undefined'&&SLOTN[d.s]?SLOTN[d.s]+' · ':'')+itemDesc(d)};
  const sp=SPECIES[d.id],rk=typeof rankOf==='function'?rankOf(d.id):'';
  return{nm:onlClean(d.name).slice(0,40),ds:(sp?'':'(loài lạ) ')+'Lv '+(d.lv|0)+(rk?' · hạng '+rk:'')+(d.kind?' · '+onlClean(d.kind).slice(0,16):'')+(d.mhp?' · '+(d.mhp|0)+' HP':'')};}catch(_){return{nm:'?',ds:''};}}
/* những thứ đem giao dịch được: trang bị trong túi (không gồm đồ đang mặc) và đồng hành trong đội / tháp (trừ nhân vật chính) */
function onlTradables(){if(!G)return[];const L=[];for(const it of G.inv||[])L.push({k:'it',ref:it,w:'Túi'});
  for(const u of G.party||[])if(u&&u.id!=='diep')L.push({k:'u',ref:u,w:'Đội'});for(const u of G.box||[])if(u&&u.id!=='diep')L.push({k:'u',ref:u,w:'Tháp'});return L;}
function onlHas(k,ref){return k==='it'?(G.inv||[]).includes(ref):(G.party||[]).includes(ref)||(G.box||[]).includes(ref);}
function onlTake(k,ref){let A=k==='it'?G.inv:(G.party||[]).includes(ref)?G.party:G.box;const i=A?A.indexOf(ref):-1;if(i<0||(k==='u'&&ref.id==='diep'))return null;A.splice(i,1);
  return onlClone(ref);}
/* nhận một món vào bản lưu; false nếu chưa có chỗ (túi 12 món, đội 6, tháp TOWER_MAX) */
function onlGive(k,d,s){if(k==='s'){G.silver=(G.silver|0)+Math.max(0,s|0);return true;}
  /* quà của ban quản trị (admin.js): bạc, thuốc máu / linh lực, công đức */
  if(k==='g'){const n=(v,m)=>Math.max(0,Math.min(m,(d&&+d[v])|0));G.silver=(G.silver|0)+n('s',1e7);if(!G.pill)G.pill={hp:0,mp:0};G.pill.hp=(G.pill.hp|0)+n('hp',999);G.pill.mp=(G.pill.mp|0)+n('mp',999);G.merit=(G.merit|0)+n('mer',1e6);return true;}
  if(!d||typeof d!=='object')return true;
  if(k==='it'){if((G.inv||[]).length>=12)return false;G.inv.push(d);return true;}
  if(k==='u'){if(!SPECIES[d.id]||d.id==='diep')return false;d.hp=d.mhp;d.mp=d.mmp;
    if(G.party.length<6){if(d.b)d.b={};G.party.push(d);}else if((G.box||[]).length<(typeof TOWER_MAX==='number'?TOWER_MAX:50))toTower(d);else return false;
    try{allyFix();rkFix();}catch(_){}return true;}
  return true;}
function onlTrSave(){try{save();}catch(_){}onlUpload(true);}
/* ký gửi: bỏ đồ khỏi bản lưu trước rồi mới gửi lên server */
function onlEscrow(why,its,s,extra){const n=onlNonce();(G.esc||(G.esc=[])).push({n,why,its,s:s|0,at:Date.now(),...extra});return n;}
function onlEscBack(e){for(const x of e.its||[])(G.tq||(G.tq=[])).push({k:x.k,d:x.d,m:'Trả lại '+onlObj(x.k,x.d).nm});if(e.s>0)G.silver=(G.silver|0)+e.s;}
function onlXr(m){if(!G||!G.esc)return;const i=G.esc.findIndex(e=>e.n===m.n);if(i<0)return;const e=G.esc.splice(i,1)[0];
  if(!m.ok){onlEscBack(e);const t=onlClean(m.m).slice(0,160);if(t){toast(t);onlPush(7,{nm:'Chợ',t,sys:1});}}
  else if(e.why==='buy'){sfx('coin');toast('Đã mua '+(e.nm||'')+'. Đồ vào Hòm thư');}
  onlTrSave();if(e.why==='buy')onlTrReq(0,1);if(e.why==='sell')onlTrReq(2,1);onlUI();}
/* đồ nhận được (thư của server và đồ trả lại ở máy) vào bản lưu khi thầy rảnh trên bản đồ */
function onlTrTick(dt){if(!ONLM||!G)return;
  if(onlFree()&&G.tq&&G.tq.length){const left=[];let got=0;for(const q of G.tq){if(onlGive(q.k,onlClone(q.d)))got++;else left.push(q);}if(got){G.tq=left;toast('Đồ ký gửi đã trở về');onlTrSave();onlUI();}}
  if(!onlTrOk())return;
  /* hỏi lại các lần ký gửi chưa có trả lời: ngay khi nối (lại) server, và cứ 15 giây với lần ký gửi đã quá 10 giây */
  const fresh=ONL.xseq!==ONL.cseq;
  if(fresh||(G.esc&&G.esc.length&&(ONL.xchkT-=dt)<=0)){ONL.xseq=ONL.cseq;ONL.xchkT=15000;
    const ns=(G.esc||[]).filter(e=>fresh||Date.now()-e.at>10000).map(e=>e.n);if(ns.length)ONL.room.raw({t:'xchk',ns});}
  if(ONL.mail.length&&onlFree()&&(ONL.mailT-=dt)<=0){ONL.mailT=1500;const done=new Set(G.mailDone||(G.mailDone=[])),ack=[],msg=[];
    for(const e of ONL.mail){if(done.has(e.id)){ack.push(e.id);continue;}if(onlGive(e.k,e.d&&onlClone(e.d),e.s)){G.mailDone.push(e.id);ack.push(e.id);msg.push(e.k==='g'?'Ban quản trị: '+(e.m||'')+(e.d&&Object.keys(e.d).length?' ('+onlObj('g',e.d).nm+')':''):e.m||onlObj(e.k,e.k==='s'?e.s:e.d).nm);}}
    if(ack.length){if(G.mailDone.length>300)G.mailDone.splice(0,G.mailDone.length-300);onlTrSave();ONL.room.raw({t:'mack',ids:ack});const a=new Set(ack);ONL.mail=ONL.mail.filter(e=>!a.has(e.id));
      for(const t of msg)onlPush(7,{nm:'Hòm thư',t,sys:1});if(msg.length){sfx('got');toast(msg.length>1?'Nhận '+msg.length+' món từ Hòm thư':'Hòm thư: '+msg[0]);}onlUI();}
    const stuck=ONL.mail.length;if(stuck&&!ONL.mailWarn){ONL.mailWarn=1;toast('Hòm thư còn '+stuck+' món: túi / đội / tháp đã đầy');}if(!stuck)ONL.mailWarn=0;}}
function onlTrReq(sub,force){if(!onlTrOk())return;if(sub===0&&(force||!ONL.mkt))ONL.room.raw({t:'mlist',k:ONL.mktK,q:ONL.mktQ,o:force===2&&ONL.mkt?ONL.mkt.o:0});
  if(sub===2&&(force||!ONL.mmine))ONL.room.raw({t:'mmine'});}
function onlTrMsg(m){
  if(m.t==='xr'){onlXr(m);return 1;}
  if(m.t==='mail'){ONL.mail=(Array.isArray(m.list)?m.list:[]).filter(e=>e&&typeof e.id==='string'&&['it','u','s','g'].includes(e.k)).map(e=>({id:e.id,k:e.k,d:e.d&&typeof e.d==='object'?e.d:null,s:e.s|0,m:onlClean(e.m).slice(0,160),at:+e.at||0}));ONL.mailT=0;onlUI();return 1;}
  if(m.t==='mkt'){ONL.mkt={k:m.k||'',q:onlClean(m.q),o:m.o|0,tot:m.tot|0,list:(Array.isArray(m.list)?m.list:[]).filter(x=>x&&x.d&&typeof x.d==='object').map(x=>({id:String(x.id),k:x.k,d:x.d,p:x.p|0,sn:onlClean(x.sn).slice(0,18),mine:!!x.mine}))};onlUI();return 1;}
  if(m.t==='mmine'){ONL.mmine=(Array.isArray(m.list)?m.list:[]).filter(x=>x&&x.d&&typeof x.d==='object').map(x=>({id:String(x.id),k:x.k,d:x.d,p:x.p|0,exp:+x.exp||0}));onlUI();return 1;}
  if(m.t==='tinv'){const f=onlClean(m.from).slice(0,18);if(!f)return 1;ONL.tinv={from:f,t0:performance.now()};onlPush(7,{nm:'Giao dịch',t:f+' mời thầy giao dịch. Bấm nút GIAO DỊCH cạnh CHAT để đồng ý.',sys:1});return 1;}
  if(m.t==='trade'){const was=ONL.trade;if(!m.w){ONL.trade=null;ONL.tRefs=[];ONL.tS=0;}
    else{const S=x=>({its:(Array.isArray(x&&x.its)?x.its:[]).filter(i=>i&&i.d),s:(x&&x.s)|0,lock:!!(x&&x.lock),ok:!!(x&&x.ok)});ONL.trade={w:onlClean(m.w).slice(0,18),me:S(m.me),them:S(m.them)};ONL.tinv=null;
      if(!was){ONL.tsub=3;if((!ONL.open||ONL.tab!==7)&&scene==='map')onlOpen(7);else toast('Bắt đầu giao dịch với '+ONL.trade.w);}}onlUI();return 1;}
  return 0;}
/* giao dịch trực tiếp: gửi lời đề nghị (đồ vẫn trong bản lưu cho tới lúc xác nhận) */
function onlTrOffer(){ONL.tRefs=ONL.tRefs.filter(x=>onlHas(x.k,x.ref));if(ONL.tS>(G.silver|0))ONL.tS=G.silver|0;
  onlRaw({t:'toff',its:ONL.tRefs.map(x=>({k:x.k,d:onlClone(x.ref)})),s:ONL.tS});}
function onlTrConfirm(){const T=ONL.trade;if(!T||!onlTrOk())return;
  if(!ONL.tRefs.every(x=>onlHas(x.k,x.ref))||T.me.its.length!==ONL.tRefs.length){toast('Đồ trong lời đề nghị đã đổi, đặt lại rồi khóa lại');onlTrOffer();return;}
  if(T.me.s>(G.silver|0)){toast('Không đủ bạc');return;}
  const its=ONL.tRefs.map(x=>({k:x.k,d:onlTake(x.k,x.ref)}));G.silver-=T.me.s;
  const n=onlEscrow('trade',its,T.me.s);ONL.tRefs=[];onlTrSave();ONL.room.raw({t:'tok',n,its:T.me.its,s:T.me.s});toast('Đã xác nhận, chờ '+T.w);}
function onlTrSell(sel,p){if(!onlTrOk()){toast('Chưa nối được server');return false;}p=Math.floor(+String(p).replace(/[^0-9]/g,''));
  if(!(p>=1&&p<=9999999)){toast('Giá bán từ 1 đến 9.999.999 bạc');return false;}
  if(!onlHas(sel.k,sel.ref)){toast('Món này không còn trong túi / đội');ONL.tsel=null;onlUI();return false;}
  if(ONL.tRefs.some(x=>x.ref===sel.ref)){toast('Món này đang nằm trong giao dịch trực tiếp');return false;}
  const d=onlTake(sel.k,sel.ref),n=onlEscrow('sell',[{k:sel.k,d}],0);ONL.tsel=null;onlTrSave();ONL.room.raw({t:'msell',n,k:sel.k,d,p});ONL.mmine=null;sfx('coin');return true;}
function onlTrBuy(x){if(!onlTrOk()){toast('Chưa nối được server');return;}if((G.silver|0)<x.p){toast('Không đủ bạc');return;}
  G.silver-=x.p;const n=onlEscrow('buy',[],x.p,{nm:onlObj(x.k,x.d).nm});onlTrSave();ONL.room.raw({t:'mbuy',n,id:x.id,p:x.p});}
function onlTrView(B,note,btn,input){const sub=ONL.tsub|0,T=ONL.trade;
  const chips=document.createElement('div');chips.className='chips';
  ONL_TSUB.forEach((l,i)=>{const n=i===4?ONL.mail.length+((G&&G.tq)||[]).length:0;btn(l+(n?' ('+n+')':''),()=>{ONL.tsub=i;ONL.tsel=null;onlTrReq(i,1);onlRender();},chips).classList.toggle('on',i===sub);});B.appendChild(chips);
  if(!G){note('Vào game rồi mới giao dịch được.');return;}
  const esc=(G.esc||[]).length;note('Bạc: '+(G.silver|0)+(esc?' · đang chờ server xử lý '+esc+' giao dịch':''));
  const row=(o,sm,act)=>{const r=document.createElement('div');r.className='row';const sp=document.createElement('span');sp.textContent=o.nm;const s2=document.createElement('small');s2.textContent=sm;sp.appendChild(s2);r.appendChild(sp);if(act)act(r);B.appendChild(r);return r;};
  const twice=(lab,lab2,f)=>r=>btn(lab,b=>{if(!b.dataset.ok){b.dataset.ok=1;b.textContent=lab2;return;}f();},r);
  if(sub===0){const f=document.createElement('div');f.className='chips';[['','Tất cả'],['it','Trang bị'],['u','Đồng hành']].forEach(([k,l])=>btn(l,()=>{ONL.mktK=k;onlTrReq(0,1);},f).classList.toggle('on',ONL.mktK===k));B.appendChild(f);
    const M=ONL.mkt;if(!M){note('Đang tải chợ...');onlTrReq(0);}
    else{if(M.q)note('Tìm "'+M.q+'": '+M.tot+' món.');if(!M.list.length)note('Chưa có món nào. Vào mục Bán để treo bán trang bị hoặc đồng hành của thầy.');
      for(const x of M.list){const o=onlObj(x.k,x.d);row(o,o.ds+' · '+x.sn+' bán',x.mine?r=>btn('Gỡ',()=>{onlRaw({t:'mcancel',id:x.id});ONL.mkt=null;},r):twice(x.p+' bạc','Mua '+x.p+'?',()=>onlTrBuy(x)));}
      if(M.tot>M.o+M.list.length){const r=document.createElement('div');r.className='chips';btn('Trang sau',()=>{onlRaw({t:'mlist',k:ONL.mktK,q:ONL.mktQ,o:M.o+30});},r);B.appendChild(r);}
      else if(M.o>0){const r=document.createElement('div');r.className='chips';btn('Về trang đầu',()=>onlTrReq(0,1),r);B.appendChild(r);}}
    note('Mua xong đồ vào Hòm thư rồi tự vào túi. Người bán trả '+5+'% phí chợ.');
    input('Tìm theo tên...',v=>{ONL.mktQ=v;onlTrReq(0,1);},{max:24,lab:'Tìm',lab2:ONL.mktQ?'Bỏ lọc':'',fn2:()=>{ONL.mktQ='';onlTrReq(0,1);}});return;}
  if(sub===1){const L=onlTradables();if(!L.length)note('Túi đồ và đội chưa có gì bán được (đồ đang mặc và nhân vật chính không bán được).');
    else note('Chọn một món rồi nhập giá. Món đem bán rời khỏi túi / đội ngay; '+3+' ngày không ai mua thì về Hòm thư.');
    for(const x of L){const o=onlObj(x.k,x.ref),sel=ONL.tsel&&ONL.tsel.ref===x.ref;const r=row(o,x.w+' · '+o.ds+(x.k==='it'&&typeof sellPrice==='function'?' · Tạp hóa mua '+sellPrice(x.ref)+' bạc':''),r=>btn(sel?'✓ Đã chọn':'Chọn',()=>{ONL.tsel=sel?null:x;onlRender();},r));if(sel)r.style.background='#2c2440';}
    if(ONL.tsel){const o=onlObj(ONL.tsel.k,ONL.tsel.ref);input('Giá bán '+o.nm+' (bạc)',v=>onlTrSell(ONL.tsel,v),{max:7,lab:'Đăng bán'}).inputMode='numeric';}return;}
  if(sub===2){const L=ONL.mmine;if(!L){note('Đang tải...');onlTrReq(2);return;}
    if(!L.length)note('Thầy chưa treo bán món nào.');
    for(const x of L){const o=onlObj(x.k,x.d),h=Math.max(0,Math.round((x.exp-Date.now())/36e5));row(o,o.ds+' · '+x.p+' bạc · còn '+h+' giờ',r=>btn('Gỡ',()=>{onlRaw({t:'mcancel',id:x.id});},r));}return;}
  if(sub===3){const I=ONL.tinv;
    if(I&&performance.now()-I.t0<60000&&!T){const r=document.createElement('div');r.className='chips';const sp=document.createElement('span');sp.textContent=I.from+' mời thầy giao dịch ';r.appendChild(sp);
      btn('Đồng ý',()=>{onlRaw({t:'tans',from:I.from,ok:1});ONL.tinv=null;onlUI();},r);btn('Từ chối',()=>{onlRaw({t:'tans',from:I.from,ok:0});ONL.tinv=null;onlUI();},r);B.appendChild(r);}
    if(!T){note('Giao dịch trực tiếp: hai người cùng online đổi trang bị, đồng hành và bạc cho nhau. Chạm tên một người trong khung chat rồi chọn Giao dịch, hoặc nhập tên tài khoản ở dưới.');
      msgs7();input('Tên người chơi muốn giao dịch...',v=>{onlRaw({t:'tinv',to:v});},{max:18,lab:'Mời'});return;}
    const side=(t,S)=>{const h=document.createElement('p');h.className='note';h.textContent=t+(S.ok?' · ĐÃ XÁC NHẬN':S.lock?' · đã khóa':' · đang chọn');h.style.color=S.ok?'#a8f0b0':S.lock?'#ffd870':'';B.appendChild(h);
      if(!S.its.length&&!S.s)note('(chưa đưa gì)');for(const x of S.its){const o=onlObj(x.k,x.d);row(o,o.ds);}if(S.s)row({nm:S.s+' bạc'},'');};
    side('Thầy đưa',T.me);side(T.w+' đưa',T.them);
    const r=document.createElement('div');r.className='chips';
    if(!T.me.ok){if(!T.me.lock)btn('Khóa',()=>onlRaw({t:'tlock'}),r);else if(T.them.lock)btn('Xác nhận',b=>{if(!b.dataset.ok){b.dataset.ok=1;b.textContent='Chắc chắn? Bấm lần nữa';return;}onlTrConfirm();},r);else{const sp=document.createElement('span');sp.textContent='Chờ '+T.w+' khóa ';r.appendChild(sp);}}
    else{const sp=document.createElement('span');sp.textContent='Chờ '+T.w+' xác nhận ';r.appendChild(sp);}
    btn('Hủy giao dịch',()=>onlRaw({t:'tcancel'}),r);B.appendChild(r);
    note('Hai bên khóa rồi mới xác nhận được. Đổi đồ hay bạc thì cả hai phải khóa lại. Xác nhận xong đồ rời túi, giao dịch xong đồ của bên kia vào Hòm thư.');
    if(!T.me.ok&&!T.me.lock){const h=document.createElement('p');h.className='note';h.textContent='Chọn đồ đem đổi (tối đa 6 món):';B.appendChild(h);
      for(const x of onlTradables()){const o=onlObj(x.k,x.ref),on=ONL.tRefs.some(y=>y.ref===x.ref);row(o,x.w+' · '+o.ds,r=>btn(on?'Bỏ ra':'Đưa',()=>{if(on)ONL.tRefs=ONL.tRefs.filter(y=>y.ref!==x.ref);else{if(ONL.tRefs.length>=6){toast('Tối đa 6 món');return;}ONL.tRefs.push({k:x.k,ref:x.ref});}onlTrOffer();},r)).style.background=on?'#2c2440':'';}
      input('Số bạc đưa thêm',v=>{ONL.tS=Math.max(0,Math.min(G.silver|0,Math.floor(+String(v).replace(/[^0-9]/g,''))||0));onlTrOffer();},{max:8,lab:'Đặt bạc'}).inputMode='numeric';}
    msgs7();return;}
  if(sub===4){const L=ONL.mail,Q=G.tq||[];note('Đồ mua được, đồ giao dịch, đồ gỡ khỏi chợ và bạc bán được đều về đây, rồi tự vào túi / đội / tháp khi thầy ở bản đồ và còn chỗ (túi 12 món, đội 6, tháp '+(typeof TOWER_MAX==='number'?TOWER_MAX:50)+').');
    if(!L.length&&!Q.length)note('Hòm thư trống.');
    for(const e of L){const o=onlObj(e.k,e.k==='s'?e.s:e.d);row(o,(e.m||'')+(e.k==='it'&&(G.inv||[]).length>=12?' · Túi đầy':''));}
    for(const e of Q){const o=onlObj(e.k,e.d);row(o,(e.m||'Trả lại')+' · chờ chỗ trống');}
    msgs7();}
  function msgs7(){const L=ONL.ch[7].slice(-20);if(!L.length)return;const h=document.createElement('p');h.className='note';h.textContent='Nhật ký giao dịch:';B.appendChild(h);
    for(const m of L){const p=document.createElement('p');p.className='sys';const i=document.createElement('i');i.textContent=m.nm+': ';p.appendChild(i);p.appendChild(document.createTextNode(m.t));B.appendChild(p);}}}
let onlLastVis='',onlLastRender=0,onlRectK='';
function onlUIFrame(){if(!ONLM){if(ONL.ui){ONL.ui.btn.style.display='none';ONL.ui.feed.style.display='none';}return;}const U=onlBuildUI();const showBtn=false;
  const n=ONL.room?ONL.peers.size+1:0,lab=(ONL.room?(ONL.conn?n+' online':ONL.dead?'ngắt kết nối':'đang nối...'):'offline')+'|'+ONL.unread+'|'+showBtn;
  if(lab!==onlLastVis){onlLastVis=lab;U.btn.style.display=showBtn?'block':'none';U.btn.firstElementChild.textContent=ONL.room?(ONL.conn?n+' online':ONL.dead?'ngắt kết nối':'đang nối...'):'offline';
    let bd=U.btn.querySelector('b');if(ONL.unread){if(!bd){bd=document.createElement('b');U.btn.appendChild(bd);}bd.textContent=String(Math.min(99,ONL.unread));}else if(bd)bd.remove();}
  U.feed.style.display=scene==='map'&&!DLG&&!CH?'flex':'none';
  if(scene==='map'||scene==='title'){const r=cv.getBoundingClientRect(),k=r.width/W,key=[r.left,r.top,r.width,r.height,PORT,scene].join();
    if(key!==onlRectK){onlRectK=key;U.btn.style.right=Math.round(innerWidth-r.right+4*k)+'px';U.btn.style.top=Math.round(r.top+(scene==='title'?6:62)*k)+'px';U.btn.style.fontSize=Math.max(10,Math.round(4.2*k))+'px';
      U.feed.style.left=Math.round(r.left+4*k)+'px';U.feed.style.bottom=Math.round(innerHeight-r.top-(H-(PORT?26:6))*k)+'px';}}
  if(ONL.open&&scene!=='map'&&scene!=='title')onlClose();
  const I=ONL.inv,showInv=!!I&&!I.no&&G&&scene!=='arena'&&scene!=='arsel';U.inv.style.display=showInv?'flex':'none';
  if(showInv){const t=I.nm+' thách đấu thầy!'+(onlFree()?'':' (xong việc đang làm rồi nhận)');if(U.inv.firstElementChild.textContent!==t)U.inv.firstElementChild.textContent=t;}
  if(I&&performance.now()-I.t0>45000&&!I.no){ONL.inv=null;}
  const D=ONL.duel,wm=D&&D.waitMsg?D.waitMsg:D&&D.st==='ask'?'Chờ '+D.nm+' nhận lời...':D&&D.st==='go'?'Ra bản đồ để vào trận với '+D.nm:'';U.wait.style.display=wm&&scene!=='arena'&&scene!=='arsel'&&!DLG?'flex':'none';
  if(wm&&U.wait.firstElementChild.textContent!==wm)U.wait.firstElementChild.textContent=wm;U.wait.querySelector('button').style.display=D&&(D.waitMsg||D.st==='ask')?'':'none';
  if(D&&D.st==='ask')U.wait.querySelector('button').onclick=()=>{ONL.duel=null;onlSend(true);onlUI();};else U.wait.querySelector('button').onclick=()=>{if(ONL.duel)ONL.duel.cancel=1;};
  const now=performance.now();if(ONL.open&&onlUIq&&now-onlLastRender>400){onlUIq=0;onlLastRender=now;const a=document.activeElement,keep=a&&a.tagName==='INPUT'?{v:a.value,s:a.selectionStart}:null;ONL.inpFocus=!!keep;onlRender();
    if(keep){const ni=ONL.ui.foot.querySelector('input');if(ni){ni.value=keep.v;ni.focus();try{ni.setSelectionRange(keep.s,keep.s);}catch(_){}}}}}
window.__onl={ONL,onlSay,onlOpen,onlClose,onlChallenge,onlArenaDuel,onlArenaTop,onlAccept,onlDecline,onlSysList,onlRaw,onlDmOpen,onlPeerFrame,onlLookFr,onlTradables,onlTrSell,onlTrBuy,onlTrConfirm,onlTrOffer,sysNow(){onlSysT=0;},get AR(){return AR},onlFree,dodge:()=>typeof arDodgeP==='function'&&arDodgeP(),upload:f=>onlUpload(f),save:()=>save(),items:()=>titleItems().map(o=>o.l)};
