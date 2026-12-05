let timer=0,sTimer=0,TOK='',ME='';try{TOK=localStorage.getItem('paws-token')||'';ME=localStorage.getItem('paws-user')||''}catch{}
const api=(p,b)=>fetch('/api/'+p,{method:b?'POST':'GET',headers:Object.assign({'content-type':'application/json'},TOK?{authorization:'Bearer '+TOK}:{}),body:b?JSON.stringify(b):undefined})
 .then(async r=>{const j=await r.json().catch(()=>({}));if(r.status===401&&TOK&&!/^(login|register)$/.test(p)){signedOut();throw 401}if(!r.ok)throw Object.assign(new Error(j.error||'error'),{msg:j.error});return j});
function setSync(ok){const el=document.getElementById('syncNote');if(el)el.textContent=ok?'Saved to your account. Log in on any phone to see your stuff.':'Saved on this phone. It will sync when you are back online.'}
function save(){S.ts=Date.now();try{localStorage.setItem(KEY,JSON.stringify(S))}catch{}
  if(!TOK)return;clearTimeout(timer);timer=setTimeout(()=>api('state',{state:S}).then(()=>setSync(true)).catch(()=>setSync(false)),1200);
  clearTimeout(sTimer);sTimer=setTimeout(()=>pushSchedule(),1800)}
async function pullState(){const r=await api('state');if(r&&r.state&&r.ts>(S.ts||0)){S=fix(r.state);applyTheme();render();return true}return false}
function signedOut(){TOK='';ME='';try{localStorage.removeItem('paws-token');localStorage.removeItem('paws-user')}catch{}showAuth()}
function showAuth(){const a=document.getElementById('auth');if(a){a.hidden=false;document.body.style.overflow='hidden'}}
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
  try{btn.textContent='One sec…';const r=await api(authMode,{username:u,password:await stretch(u,pw)});TOK=r.token;ME=r.username;localStorage.setItem('paws-token',TOK);localStorage.setItem('paws-user',ME);
   a.hidden=true;document.body.style.overflow='';document.getElementById('aPass').value='';document.getElementById('aPass2').value='';
   if(authMode==='login'){S=fix({});S.ts=0;try{localStorage.removeItem(KEY)}catch{}if(!(await pullState().catch(()=>false))){applyTheme();render()}}else{if(!S.name)S.name='';save()}
   acctUI();setSync(true);if(typeof resync==='function')resync();toast(authMode==='register'?'Welcome! First, pick your puppy and give them a name 🐶':'Welcome back! 🐶');if(authMode==='register')setTimeout(()=>go('studio'),600)}
  catch(x){err.textContent=x.msg||"Couldn't reach the server. Check your connection."}btn.disabled=false;btn.textContent=authMode==='register'?'Create my account':'Log in'};
 if(TOK){a.hidden=true;pullState().then(got=>{if(!got)save();setSync(true)}).catch(()=>setSync(false))}else showAuth()}
function acctUI(){const n=document.getElementById('acctName');if(n)n.textContent=ME?'Signed in as '+ME:''}
setTimeout(()=>{authInit();acctUI()},0);
