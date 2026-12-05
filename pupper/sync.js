let timer=0,sTimer=0,TOK='',ME='',REM=null;
try{TOK=localStorage.getItem('paws-token')||'';ME=localStorage.getItem('paws-user')||'';REM=JSON.parse(localStorage.getItem('paws-remember')||'null')}catch{}

// ----- stay signed in on this phone -----
// The session token (random, revocable, stored hashed on the server) is mirrored
// into IndexedDB so "clear website data" or a lost localStorage entry doesn't
// sign her out. Her password, or anything that works like it, is never stored:
// "Log out everywhere" and changing the password really do end every session.
const idb=()=>new Promise((ok,no)=>{try{if(!window.indexedDB)return no(0);const q=indexedDB.open('paws',1);q.onupgradeneeded=()=>q.result.createObjectStore('k');q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)}catch(e){no(e)}});
const idbOp=(mode,fn)=>idb().then(db=>new Promise((ok,no)=>{try{const tx=db.transaction('k',mode),r=fn(tx.objectStore('k'));tx.oncomplete=()=>{db.close();ok(r?r.result:null)};tx.onerror=()=>{db.close();no(tx.error)};tx.onabort=()=>{db.close();no(tx.error)}}catch(e){db.close();no(e)}})).catch(()=>null);
const idbGet=k=>idbOp('readonly',s=>s.get(k));
const idbSet=(k,v)=>idbOp('readwrite',s=>s.put(v,k));
const idbDel=k=>idbOp('readwrite',s=>s.delete(k));
const GONE='paws-forgotten';
const wasForgotten=()=>{try{return localStorage.getItem(GONE)==='1'}catch{return false}};
function remember(u){REM={u,t:TOK};try{localStorage.removeItem(GONE);localStorage.removeItem('paws-remember');localStorage.setItem('paws-lastuser',u)}catch{}idbSet('remember',REM)}
// the tombstone is written first: a tab torn down before IndexedDB commits must
// still not resurrect the session on the next launch
function forget(){REM=null;try{localStorage.setItem(GONE,'1');localStorage.removeItem('paws-remember')}catch{}idbDel('remember')}
async function remembered(){if(wasForgotten()){idbDel('remember');return null}
 if(REM&&REM.u&&(REM.t||REM.k))return REM;const r=await idbGet('remember');if(wasForgotten())return null;if(r&&r.u&&(r.t||r.k))REM=r;return REM}

// Empty in the browser (same origin). The packaged iOS/Android app injects its
// production origin because its own origin is capacitor://localhost.
const API_BASE=(typeof window!=='undefined'&&typeof window.__PAWS_API__==='string')?window.__PAWS_API__:'';
const raw=(p,b)=>fetch(API_BASE+'/api/'+p,{method:b?'POST':'GET',headers:Object.assign({'content-type':'application/json'},TOK?{authorization:'Bearer '+TOK}:{}),body:b?JSON.stringify(b):undefined})
 .then(async r=>{const j=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(j.error||'error'),{msg:j.error,status:r.status});return j});
let silent=null;
function signInSilently(){
  if(silent)return silent;
  silent=(async()=>{const rec=await remembered();if(!rec)return 'none';
    if(rec.t){try{const r=await fetch(API_BASE+'/api/me',{headers:{authorization:'Bearer '+rec.t}});if(r.status===401){forget();return 'bad'}if(!r.ok)return 'offline';
      TOK=rec.t;ME=rec.u;try{localStorage.setItem('paws-token',TOK);localStorage.setItem('paws-user',ME)}catch{}acctUI();setSync(true);return 'ok'}catch{return 'offline'}}
    if(!rec.k)return 'none';
    try{const r=await fetch(API_BASE+'/api/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:rec.u,password:rec.k})});
      const j=await r.json().catch(()=>({}));
      if(r.status===401||r.status===403){forget();return 'bad'}
      if(r.status===429)return 'locked';
      if(!r.ok||!j.token)return 'offline';
      TOK=j.token;ME=j.username||rec.u;
      try{localStorage.setItem('paws-token',TOK);localStorage.setItem('paws-user',ME)}catch{}
      remember(ME);acctUI();setSync(true);return 'ok';
    }catch{return 'offline'}})();
  return silent.then(r=>{silent=null;return r},()=>{silent=null;return 'offline'});
}
const api=(p,b)=>raw(p,b).catch(async e=>{
  if(e.status===401&&TOK&&!/^(login|register)$/.test(p)){
    const r=await signInSilently();
    if(r==='ok')return raw(p,b);
    if(r==='none')signedOut('Please sign in again.');
    else if(r==='bad')signedOut('Your saved login stopped working. Please sign in again.');
    else if(r==='locked')signedOut('Too many sign-in tries just now. Try again in a few minutes.');
  }
  throw e;
});
function setSync(ok){const el=document.getElementById('syncNote');if(el)el.textContent=ok?'Saved to your account. Log in on any phone to see your stuff.':'Saved on this phone. It will sync when you are back online.'}
function save(){S.ts=Date.now();try{localStorage.setItem(KEY,JSON.stringify(S))}catch{}
  if(!TOK)return;clearTimeout(timer);timer=setTimeout(()=>api('state',{state:S}).then(()=>setSync(true)).catch(()=>setSync(false)),1200);
  clearTimeout(sTimer);sTimer=setTimeout(()=>pushSchedule(),1800)}
async function pullState(){const r=await api('state');if(r&&r.state&&r.ts>(S.ts||0)){S=fix(r.state);applyTheme();render();return true}return false}
function signedOut(msg){TOK='';ME='';try{localStorage.removeItem('paws-token');localStorage.removeItem('paws-user')}catch{}showAuth(msg)}
function showAuth(msg){const a=document.getElementById('auth');if(a){a.hidden=false;document.body.style.overflow='hidden';
  const e=document.getElementById('aErr');if(e&&msg)e.textContent=msg;
  const u=document.getElementById('aUser');try{if(u&&!u.value)u.value=localStorage.getItem('paws-lastuser')||''}catch{}}}
let authMode='register';
async function stretch(user,pw){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveBits']);
 const b=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode('pawsitive:'+user.trim().toLowerCase()),iterations:210000},k,256));
 return btoa(String.fromCharCode(...b)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
function authInit(){const a=document.getElementById('auth');
 const setMode=m=>{authMode=m;document.getElementById('aReg').classList.toggle('on',m==='register');document.getElementById('aLog').classList.toggle('on',m==='login');
  document.getElementById('aPass').autocomplete=m==='register'?'new-password':'current-password';document.getElementById('aGo').textContent=m==='register'?'Create my account':'Log in';
  document.getElementById('aPass2Row').hidden=m!=='register';document.getElementById('aErr').textContent=''};
 document.getElementById('aReg').onclick=()=>setMode('register');document.getElementById('aLog').onclick=()=>setMode('login');
 document.getElementById('aForm').onsubmit=async e=>{e.preventDefault();const u=document.getElementById('aUser').value.trim().toLowerCase(),pw=document.getElementById('aPass').value,err=document.getElementById('aErr'),btn=document.getElementById('aGo');
  if(!/^[a-z0-9_.]{3,24}$/.test(u)){err.textContent='Usernames are 3 to 24 letters, numbers, dots or underscores.';return}
  if(pw.length<8){err.textContent='Passwords need at least 8 characters.';return}
  if(authMode==='register'&&pw!==document.getElementById('aPass2').value){err.textContent="Those passwords don't match.";return}
  btn.disabled=true;err.textContent='';
  try{btn.textContent='One sec…';const kept=await stretch(u,pw);let r=await api(authMode,{username:u,password:kept});while(r&&r.need2fa){const code=prompt('Two-step sign-in: type the 6-digit code from your authenticator app');if(!code)throw Object.assign(new Error(),{msg:'Sign-in needs your 6-digit code.'});try{r=await api(authMode,{username:u,password:kept,code})}catch(x){if(x.status===403){toast(x.msg||'Code didn\'t match');r={need2fa:true};continue}throw x}}if(!r.token)throw Object.assign(new Error(),{msg:'Could not sign in.'});TOK=r.token;ME=r.username;localStorage.setItem('paws-token',TOK);localStorage.setItem('paws-user',ME);remember(ME);
   a.hidden=true;document.body.style.overflow='';document.getElementById('aPass').value='';document.getElementById('aPass2').value='';
   if(authMode==='login'){S=fix({});S.ts=0;try{localStorage.removeItem(KEY)}catch{}applyTheme();render()}else if(!S.name)S.name=''
   setSync(true);await resumeSession();toast(authMode==='register'?'Welcome! First, pick your pet and give them a name 🐶':'Welcome back! 🐶');if(authMode==='register')setTimeout(()=>go('studio'),600)}
  catch(x){err.textContent=x.msg||"Couldn't reach the server. Check your connection."}btn.disabled=false;btn.textContent=authMode==='register'?'Create my account':'Log in'};
 try{if(localStorage.getItem('paws-lastuser'))setMode('login')}catch{}
 (async()=>{
   if(TOK){a.hidden=true;remembered().then(r=>{if(!r||r.k||r.t!==TOK)remember(ME)});try{const got=await pullState();if(!got)save();setSync(true)}catch{setSync(false)}return}
   const rec=await remembered();
   if(!rec){showAuth();return}
   a.hidden=true;document.body.style.overflow='';
   const r=await signInSilently();
   if(r==='ok'){await resumeSession();setSync(true);if(typeof toast==='function')toast('Welcome back! 🐶');return}
   if(r==='none'){showAuth();return}
   if(r==='locked'){setSync(false);showAuth('Too many sign-in tries just now. Try again in a few minutes.');return}
   if(r==='offline'){setSync(false);const again=()=>{if(TOK)return;signInSilently().then(x=>{if(x==='ok'){setSync(true);resumeSession()}})};
     window.addEventListener('online',again);document.addEventListener('visibilitychange',()=>{if(!document.hidden)again()});return}
   showAuth('Your saved login stopped working. Please sign in again.');
 })()}
function resumeSession(){acctUI();if(typeof resync==='function')resync();return pullState().then(g=>{if(!g)save();return g}).catch(()=>{})}
function acctUI(){const n=document.getElementById('acctName');if(n)n.textContent=ME?'Signed in as '+ME+' · stays signed in on this phone':''}
setTimeout(()=>{authInit();acctUI()},0);
