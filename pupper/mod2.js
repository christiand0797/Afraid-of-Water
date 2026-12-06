window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();window.__installEvt=e;try{renderStart()}catch{}});window.addEventListener('appinstalled',()=>{window.__installEvt=null;try{toast('Installed! Open Pawsitive from your home screen 🐾');renderStart()}catch{}});
// ===== installable app: notifications, schedule, badge, weather =====
const isIOS=/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
let swReg=null;
if(!window.__PAWS_NATIVE__&&'serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').then(r=>{swReg=r;notifUI();resync()}).catch(()=>{});
const b64u=x=>{const b=atob((x+'='.repeat((4-x.length%4)%4)).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(b,c=>c.charCodeAt(0))};
const permOK=()=>'Notification' in window&&Notification.permission==='granted';
function scheduleItems(){const out=[],now=Date.now();
 for(let i=0;i<14;i++){const ds=addD(day(),i);
  for(const e of S.events){if(!e.time||e.before<0||!occurs(e,ds))continue;const at=doseTime(e.time,ds)-e.before*6e4;
   if(at>now-6e4)out.push({id:e.id+'@'+ds,at,title:(e.kind==='alarm'?'⏰ ':e.kind==='appt'?'📅 ':'🔔 ')+e.t,body:(e.before?(BEF[e.before]||e.before+' min before')+' · ':'')+fmtT(e.time)+(i?' · '+fmtD(ds):'')})}
  for(const md of S.meds)for(const tm of md.times){const at=doseTime(tm,ds);if(at>now&&!takenNear(md,at))out.push({id:'med:'+md.id+'@'+ds+tm,at,title:'💊 Time for '+md.name,body:(md.dose?md.dose+' · ':'')+S.pup.name+' is cheering you on'})}
  if(typeof surpriseFor==='function'){const x=surpriseFor(ds);if(x){const at=new Date(parseD(ds));at.setHours(x.hour,x.min,0,0);if(+at>now)out.push({id:'surp@'+ds,at:+at,title:`${x.k[1]} A surprise delivery!`,body:`${S.pup.name} is holding something for you. Come see!`})}}
  if(S.notif.affirm!==false&&typeof affOf==='function'){const at=doseTime('08:30',ds);if(at>now)out.push({id:'affirm@'+ds,at,title:'Your daily reminder 💖',body:affOf(affDayIdx())})}
  if(S.notif.daily){const at=doseTime(S.notif.dailyAt||'10:00',ds);if(at>now)out.push({id:'daily@'+ds,at,title:S.pup.name+' misses you 🐶',body:['Got a minute for one tiny quest?','Drink some water with me?','Come say hi! My tail is wagging.','How are you feeling today?','You are doing better than you think.'][(parseD(ds).getDate())%5]})}}
 if(S.streaks&&S.streaks.length)for(let i=0;i<14;i++){const ds=addD(day(),i),at=doseTime(S.notif.streakAt||'20:00',ds);if(at<=now)continue;const left=S.streaks.filter(p=>i>0||!p.days[day()]);if(!left.length)continue;out.push({id:'stk@'+ds+left.length,at,title:'🔥 Keep your streaks going',body:'Still to send: '+left.slice(0,5).map(p=>p.name).join(', ')+(left.length>5?' and more':'')})}
 for(const md of S.meds)if(md.left!=null&&md.left<=5){const at=doseTime('10:00',addD(day(),doseTime('10:00')>now?0:1));out.push({id:'refill:'+md.id+'@'+day(at>now?undefined:undefined)+md.left,at,title:'💊 Refill '+md.name+' soon',body:'About '+md.left+' left. A quick call or app refill now saves stress later.'})}
 const C=cycleInfo();if(S.notif.cycle&&C.next){const at=doseTime('09:00',addD(C.next,-2));if(at>now)out.push({id:'cyc@'+C.next,at,title:'🌸 Period may start in about 2 days',body:'Maybe pack supplies. Be gentle with yourself.'})}
 for(const b of (S.money.bills||[])){
  if(!b.rep||b.rep==='none'){billRem(out,now,b,b.due);continue}
  let ds=billDue(b),g=0;while(g++<40&&ds<=addD(day(),40)){billRem(out,now,b,ds);ds=nextRep(ds,b.rep)}}
 try{workRem(out,now)}catch(e){}
 for(const o of (S.money.owed||[])){if(o.paid||!o.due)continue;const at=doseTime('09:00',o.due);
  if(at>now)out.push({id:'owe:'+o.id+'@'+o.due,at,title:((o.dir||'in')==='in'?'💸 ':'💸 You owe ')+o.t+(o.dir==='out'?'':' owes you'),body:fmtMoney(o.amt)+((o.dir||'in')==='in'?' · a gentle nudge is fine':' · due '+fmtD(o.due))})}
 for(const p of (S.streaks||[])){const bd=stkBday(p);if(bd==null||bd>14)continue;
  const at=doseTime('09:00',addD(day(),bd));
  if(at>now)out.push({id:'bday:'+p.id+'@'+bd,at,title:'🎂 '+(bd===0?p.name+"'s birthday is today":p.name+"'s birthday in "+bd+(bd===1?' day':' days')),body:bd===0?'Send something sweet 💛':'A little plan now keeps it easy.'})}
 {const t=day(),left=(S.streaks||[]).filter(p=>!(p.days&&p.days[t]));
  if(left.length){const at=doseTime('23:15',t);
   if(at>now&&at>doseTime(S.notif.streakAt||'20:00',t))out.push({id:'stklast@'+t,at,title:'⏰ Last call for streaks',body:left.length+' left: '+left.slice(0,4).map(p=>p.name).join(', ')+(left.length>4?' and '+(left.length-4)+' more':'')})}}
 return out.sort((a,b)=>a.at-b.at).slice(0,450)}
async function pushSchedule(){if(window.__PAWS_NATIVE__||!S.notif.on)return;try{await api('schedule',{items:scheduleItems()})}catch{}}
async function subscribe(){const {key}=await api('vapid');let sub=await swReg.pushManager.getSubscription();
 if(!sub)sub=await swReg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64u(key)});await api('subscribe',{sub:sub.toJSON()})}
async function resync(){if(S.notif.on&&permOK()&&swReg?.pushManager){try{await subscribe();await pushSchedule()}catch{}}}
async function enableNotif(){
 if(isIOS&&!standalone){$('nSteps').hidden=false;notifUI();return toast('First add Pawsitive to your Home Screen')}
 if(!('Notification' in window)||!swReg||!swReg.pushManager)return toast("This browser can't show notifications");
 const perm=await Notification.requestPermission();
 if(perm!=='granted'){notifUI();return toast('Notifications are blocked. Allow them in Settings → Notifications → Pawsitive')}
 try{await subscribe();S.notif.on=true;save();await pushSchedule();
  await api('test',{title:S.pup.name+' says hi! 🐶',body:"Notifications are on. I'll remind you about your stuff."});toast('Notifications on!');chime()}
 catch{toast("Couldn't turn on notifications. Try again in a moment.")}
 notifUI()}
function notifUI(){if(window.__PAWS_NATIVE__){const c=$('nOn')&&$('nOn').closest('.card');if(c)c.hidden=true;return}const on=S.notif.on&&permOK(),st=$('nStatus');if(!st)return;
 if(on)st.textContent='On. Reminders, alarms, meds and your daily hello pop up on your phone even when Pawsitive is closed.';
 else if(isIOS&&!standalone){st.textContent='To get reminders on your iPhone, first add Pawsitive to your Home Screen (iOS 16.4 or newer).';$('nSteps').hidden=false}
 else if('Notification' in window&&Notification.permission==='denied')st.textContent='Notifications are blocked. Turn them on in your phone Settings → Notifications → Pawsitive.';
 else st.textContent='Off. Turn them on so reminders reach you when Pawsitive is closed.';
 $('nOn').textContent=on?'Notifications are on ✓':'Turn on notifications';$('nOn').disabled=on;$('nTest').hidden=!on;
 $('nDaily').checked=!!S.notif.daily;$('nCyc').checked=!!S.notif.cycle;if(document.activeElement!==$('nDailyAt'))$('nDailyAt').value=S.notif.dailyAt||'10:00'}
function notifBanner(){if(window.__PAWS_NATIVE__)return '';return S.notif.on&&permOK()?'':'<button class="chip" data-gonotif="1" style="margin-bottom:6px">🔔 Turn on phone reminders</button>'}
function badge(){try{if(!navigator.setAppBadge)return;let n=0;const t=nowHM();
 for(const md of S.meds)for(const tm of md.times){const at=doseTime(tm);if(Date.now()>at&&!takenNear(md,at))n++}
 n+=evOn(day()).filter(e=>e.time&&e.time>=t).length;n?navigator.setAppBadge(n):navigator.clearAppBadge()}catch{}}
$('nOn').onclick=enableNotif;
$('nTest').onclick=()=>api('test',{title:'Woof! 🐶',body:'This is what your reminders look like.'}).then(r=>toast(r.sent?'Sent! Check your notifications':'No device subscribed yet')).catch(()=>toast('Could not send'));
$('nDaily').onchange=e=>{S.notif.daily=e.target.checked;save()};$('nCyc').onchange=e=>{S.notif.cycle=e.target.checked;save()};
$('nDailyAt').onchange=e=>{if(e.target.value){S.notif.dailyAt=e.target.value;save()}};
$('pwChange').onclick=async()=>{const old=prompt('Current password:');if(!old)return;const nw=prompt('New password (8+ characters):');if(!nw)return;if(nw.length<8)return toast('Use at least 8 characters');if(prompt('Type the new password again:')!==nw)return toast("Those didn't match");
 try{toast('One sec…');await api('password',{old:await stretch(ME,old),password:await stretch(ME,nw)});toast('Password changed. Other devices were signed out 🔒')}catch(x){toast(x.msg||'Could not change it. Try again.')}};
$('logoutAll').onclick=async()=>{if(!confirm('Sign out of Pawsitive on every phone and computer, including this one?'))return;try{await api('logout-all',{})}catch{}try{localStorage.removeItem(KEY)}catch{}forget();S=fix({});signedOut('Signed out everywhere.');applyTheme();render()};
// ---- optional app lock PIN (kept on this device only, as a salted PBKDF2 hash) ----
const pinKey='paws-pin';async function pinHash(pin,salt){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveBits']);const b=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(salt),iterations:150000},k,256);return btoa(String.fromCharCode(...new Uint8Array(b)))}
function pinRec(){try{return JSON.parse(localStorage.getItem(pinKey)||'null')}catch{return null}}
let pinHiddenAt=0,pinFails=0;
function pinLock(){const r=pinRec();if(!r||document.getElementById('pinOv'))return;const o=document.createElement('div');o.id='pinOv';o.className='pinov';o.innerHTML=`<div class="pinbox"><div style="font-size:44px">🔒</div><b style="font-size:20px">Pawsitive is locked</b><input id="pinIn" type="password" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="PIN" aria-label="PIN"><button class="pri" id="pinGo">Unlock</button><p class="mute" id="pinErr" style="min-height:1.2em;margin:0"></p><button class="mini" id="pinForgot" style="background:none;color:var(--mute)">Forgot PIN? Log out</button></div>`;document.body.appendChild(o);
 const go=async()=>{const v=$('pinIn').value;if(Date.now()<(r.lockUntil||0))return $('pinErr').textContent='Too many tries. Wait a minute.';if(await pinHash(v,r.salt)===r.h){pinFails=0;o.remove()}else{pinFails++;$('pinIn').value='';$('pinErr').textContent='Not quite — try again.';if(pinFails>=5){r.lockUntil=Date.now()+60000;pinFails=0;try{localStorage.setItem(pinKey,JSON.stringify(r))}catch{}}}};
 $('pinGo').onclick=go;$('pinIn').onkeydown=e=>{if(e.key==='Enter')go()};$('pinForgot').onclick=()=>{try{localStorage.removeItem(pinKey)}catch{}o.remove();$('logoutBtn').click()};setTimeout(()=>$('pinIn').focus(),50)}
$('pinSet').onclick=async()=>{const r=pinRec();if(r){if(!confirm('Turn off the app lock PIN?'))return;try{localStorage.removeItem(pinKey)}catch{}return toast('App lock off')}
 const p=prompt('Choose a 4–8 digit PIN. Pawsitive will ask for it when you open the app.');if(!p)return;if(!/^\d{4,8}$/.test(p))return toast('Use 4 to 8 digits');if(prompt('Type the PIN again:')!==p)return toast("Those didn't match");
 const salt=Math.random().toString(36).slice(2)+Date.now();try{localStorage.setItem(pinKey,JSON.stringify({salt,h:await pinHash(p,salt)}))}catch{}toast('App lock on 🔒')};
document.addEventListener('visibilitychange',()=>{if(document.hidden)pinHiddenAt=Date.now();else if(pinHiddenAt&&Date.now()-pinHiddenAt>60000)pinLock()});
if(TOK)pinLock();
$('tfaBtn').onclick=async()=>{try{const st=await api('2fa/status');
 if(st.on){const pw=prompt('Two-step sign-in is ON. To turn it off, type your password:');if(!pw)return;await api('2fa/disable',{password:await stretch(ME,pw)});toast('Two-step sign-in turned off');tfaUI();return}
 const r=await api('2fa/setup',{});const ov=document.createElement('div');ov.className='pinov';ov.innerHTML=`<div class="pinbox" style="width:min(340px,90vw)"><div style="font-size:40px">🔐</div><b style="font-size:20px">Two-step sign-in</b><p class="mute" style="margin:0">1. Tap the button below to add Pawsitive to your iPhone Passwords app (or Google Authenticator), or copy the key into any authenticator app.</p><a class="pri" href="${r.uri}" style="display:block;padding:12px;border-radius:14px;text-decoration:none">Add to my authenticator</a><code style="font-size:13px;word-break:break-all;user-select:all;background:var(--soft);padding:8px;border-radius:10px">${r.secret.replace(/(.{4})/g,'$1 ').trim()}</code><p class="mute" style="margin:0">2. Type the 6-digit code it shows:</p><input id="tfaCode" inputmode="numeric" maxlength="6" placeholder="123456" autocomplete="one-time-code"><button class="pri" id="tfaGo">Turn on</button><p class="mute" id="tfaErr" style="min-height:1.2em;margin:0"></p><button class="mini" id="tfaX">Cancel</button></div>`;document.body.appendChild(ov);
 $('tfaX').onclick=()=>ov.remove();$('tfaGo').onclick=async()=>{try{await api('2fa/enable',{code:$('tfaCode').value});ov.remove();toast('Two-step sign-in is on 🔐');tfaUI()}catch(x){$('tfaErr').textContent=x.msg||'Try again'}}}catch(x){toast(x.msg||'Could not reach the server')}};
async function tfaUI(){try{const st=await api('2fa/status');$('tfaBtn').textContent=st.on?'Two-step sign-in: on ✓':'Turn on two-step sign-in'}catch{}}
setTimeout(()=>{if(TOK)tfaUI()},3000);
$('logoutBtn').onclick=async()=>{try{const sub=await swReg?.pushManager?.getSubscription();await api('logout',{endpoint:sub?.endpoint});await sub?.unsubscribe()}catch{}
 try{localStorage.removeItem(KEY)}catch{}forget();S=fix({});signedOut();applyTheme();render();toast('Logged out')};
$('delAcct').onclick=async()=>{const pw=prompt('This permanently deletes your account, puppy, notes and health logs. Type your password to confirm.');if(!pw)return;
 try{await api('delete-account',{password:await stretch(ME,pw)});try{localStorage.removeItem(KEY);localStorage.removeItem('paws-lastuser')}catch{}forget();S=fix({});signedOut();applyTheme();render();toast('Your account and data were deleted')}catch(x){toast(x.msg||'Could not delete. Try again.')}};

// weather (Open-Meteo, no key needed)
const WC={0:['☀️','Clear'],1:['🌤️','Mostly clear'],2:['⛅','Partly cloudy'],3:['☁️','Cloudy'],45:['🌫️','Foggy'],48:['🌫️','Foggy'],51:['🌦️','Light drizzle'],53:['🌦️','Drizzle'],55:['🌦️','Drizzle'],56:['🌧️','Freezing drizzle'],57:['🌧️','Freezing drizzle'],61:['🌧️','Light rain'],63:['🌧️','Rain'],65:['🌧️','Heavy rain'],66:['🌧️','Freezing rain'],67:['🌧️','Freezing rain'],71:['🌨️','Light snow'],73:['🌨️','Snow'],75:['❄️','Heavy snow'],77:['🌨️','Snow grains'],80:['🌦️','Showers'],81:['🌧️','Showers'],82:['⛈️','Heavy showers'],85:['🌨️','Snow showers'],86:['❄️','Snow showers'],95:['⛈️','Thunderstorms'],96:['⛈️','Thunderstorms'],99:['⛈️','Thunderstorms']};
let WX=null;try{WX=JSON.parse(localStorage.getItem('pupper-wx'))}catch{}
const isRain=c=>[51,53,55,56,57,61,63,65,66,67,80,81,82,95,96,99].includes(c),isSnow=c=>[71,73,75,77,85,86].includes(c);
function wxKind(){const f=S.theme.wxfx||'live';if(f==='off')return'';if(f!=='live')return f;if(!WX?.cur)return'';const c=WX.cur.weather_code,w=WX.cur.wind_speed_10m||0;
 if([95,96,99].includes(c))return'storm';if(isRain(c))return'rain';if(isSnow(c))return'snow';if([45,48].includes(c))return'fog';if(w>=28)return'wind';if(c<=1&&new Date().getHours()>=7&&new Date().getHours()<19)return'clear';return''}
function wxFX(bg){const k=wxKind(),R=Math.random,n=(m,f)=>[...Array(m)].map(f).join('');const out=typeof INDOOR!=='undefined'&&INDOOR.has(bg);
 const sc=$('scene');sc.dataset.wx=k||'';if(!k)return'';
 if(out){// indoors: weather visible only through the window + cozy reactions
  return k==='rain'||k==='storm'?'<div class="winfx rain"></div>'+(k==='storm'?'<div class="flash" style="opacity:0;mix-blend-mode:screen"></div>':''):k==='snow'?'<div class="winfx snow"></div>':''}
 let d='';
 if(k==='rain'||k==='storm'){d+='<div class="dim"></div>'+n(k==='storm'?44:30,()=>`<div class="drop" style="left:${R()*105}%;animation-duration:${.5+R()*.4}s;animation-delay:-${R()*2}s"></div>`)+n(6,()=>`<div class="ripple" style="left:${8+R()*84}%;bottom:${4+R()*22}%;animation-delay:-${R()*1.4}s"></div>`);if(k==='storm')d+='<div class="flash"></div>'}
 if(k==='snow'&&bg!=='snow')d+=n(22,()=>`<div class="flake" style="left:${R()*100}%;animation-duration:${5+R()*5}s;animation-delay:-${R()*8}s"></div>`)+'<div class="snowpile"></div>';
 if(k==='fog')d+=[0,1,2].map(i=>`<div class="fog" style="bottom:${12+i*22}%;animation-duration:${16+i*6}s;opacity:${.8-i*.2}"></div>`).join('');
 if(k==='wind')d+=n(9,()=>`<div class="leaf" style="top:${15+R()*60}%;animation-duration:${2.5+R()*2.5}s;animation-delay:-${R()*4}s">${['🍂','🍃','🍁'][R()*3|0]}</div>`);
 if(k==='clear'&&bg!=='night'&&bg!=='space')d+='<div class="rays"></div>'+((WX?.cur?.temperature_2m??0)>(S.wx.unit==='fahrenheit'?88:31)?'<div class="heat"></div>':'');
 if(bg==='night'&&!k)d+='';return d}
function wxPetReact(){const k=$('scene')?.dataset.wx,t=WX?.cur?.temperature_2m,cold=t!=null&&t<(S.wx.unit==='fahrenheit'?40:4),pet=$('pupbox');if(!pet)return;
 pet.classList.toggle('shiver',!!cold&&!INDOOR.has($('scene').className.match(/bg-(\w+)/)?.[1]));
 let u=$('umbHat');const need=(k==='rain'||k==='storm')&&!INDOOR.has($('scene').className.match(/bg-(\w+)/)?.[1]);
 if(need&&!u){u=document.createElement('div');u.id='umbHat';u.className='umb';u.textContent='☂️';pet.appendChild(u)}else if(!need&&u)u.remove()}
async function getWeather(){const W=S.wx;if(W.lat==null)return;
 const u=`https://api.open-meteo.com/v1/forecast?latitude=${W.lat}&longitude=${W.lon}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&temperature_unit=${W.unit==='c'?'celsius':'fahrenheit'}&wind_speed_unit=mph&timezone=auto&forecast_days=4`;
 const j=await fetch(u).then(r=>r.json());if(!j.current)throw 0;WX={t:Date.now(),unit:W.unit,cur:j.current,daily:j.daily};try{localStorage.setItem('pupper-wx',JSON.stringify(WX))}catch{}applyTheme();renderWx()}
function locate(){if(!navigator.geolocation)return toast('Location is not available here');$('wStatus').textContent='Finding you…';
 navigator.geolocation.getCurrentPosition(p=>{S.wx.on=true;S.wx.lat=+p.coords.latitude.toFixed(2);S.wx.lon=+p.coords.longitude.toFixed(2);save();getWeather().then(()=>toast('Weather is on ☀️')).catch(()=>toast("Couldn't load the weather"))},
  ()=>{$('wStatus').textContent='Location was blocked. Allow it in Settings → Privacy & Security → Location Services → Safari Websites (or Pawsitive).'},{timeout:15000,maximumAge:36e5})}
function advice(c,hi,lo,rain){const f=S.wx.unit==='c'?x=>x*9/5+32:x=>x;
 if(isSnow(c))return'Snow! Warm socks and a cozy drink. I want to play in it!';if(rain>=50||isRain(c))return'Grab an umbrella or a hood today ☔';
 if(f(lo)<35)return'Brr! Bundle up in your warmest coat.';if(f(hi)>88)return'Hot one! Drink extra water and find some shade.';if(f(hi)>=60&&rain<30)return'Lovely out. A short walk would feel nice.';return'Maybe bring a light jacket.'}
function renderWx(){const card=$('wxBody'),u='°'+(S.wx.unit==='c'?'C':'F');
 [...$('wUnit').children].forEach(b=>b.classList.toggle('on',b.dataset.unit===S.wx.unit));
 if(!S.wx.on||!WX?.cur){$('wxChip').hidden=true;card.innerHTML='<div class="row"><div class="grow"><b>Weather</b><div class="mute">See today\'s weather and let it rain or snow in the yard.</div></div><button class="pri" data-wxon="1">Show weather</button></div>';return}
 const c=WX.cur,[ic,nm]=WC[c.weather_code]||['🌡️',''],D=WX.daily;$('wxChip').hidden=false;$('wxChip').textContent=ic+' '+Math.round(c.temperature_2m)+u;
 $('wStatus').textContent='On. Updated '+new Date(WX.t).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})+'.';$('wOn').textContent='Refresh my location';
 card.innerHTML=`<div class="row"><div style="font-size:44px;line-height:1">${ic}</div><div class="grow"><b style="font-size:22px">${Math.round(c.temperature_2m)}${u} · ${nm}</b><div class="mute">Feels like ${Math.round(c.apparent_temperature)}${u} · High ${Math.round(D.temperature_2m_max[0])}${u} / Low ${Math.round(D.temperature_2m_min[0])}${u} · ${D.precipitation_probability_max[0]??0}% rain</div></div></div>
 <p style="margin:8px 0 6px;font-weight:700">🐶 ${advice(c.weather_code,D.temperature_2m_max[0],D.temperature_2m_min[0],D.precipitation_probability_max[0]??0)}</p>
 <div class="row" style="justify-content:space-between">${[1,2,3].map(i=>`<div style="text-align:center;flex:1"><div class="mute">${parseD(D.time[i]).toLocaleDateString(undefined,{weekday:'short'})}</div><div style="font-size:22px">${(WC[D.weather_code[i]]||['🌡️'])[0]}</div><div style="font-size:14px;font-weight:800">${Math.round(D.temperature_2m_max[i])}° <span class="mute">${Math.round(D.temperature_2m_min[i])}°</span></div></div>`).join('')}</div>`}
$('wOn').onclick=locate;
$('wUnit').onclick=e=>{const b=e.target.closest('button');if(!b)return;S.wx.unit=b.dataset.unit;save();if(S.wx.on)getWeather().catch(()=>{});else renderWx()};
document.addEventListener('click',e=>{if(e.target.closest('[data-wxon]'))locate();if(e.target.closest('[data-gonotif]'))go('me')});
setInterval(()=>{if(S.wx.on&&!document.hidden)getWeather().catch(()=>{})},30*6e4);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){resync();if(S.wx.on&&(!WX||Date.now()-WX.t>15*6e4))getWeather().catch(()=>{})}});
setTimeout(()=>{renderWx();notifUI();if(S.wx.on&&(!WX||Date.now()-WX.t>15*6e4||WX.unit!==S.wx.unit))getWeather().catch(()=>{})},0);
