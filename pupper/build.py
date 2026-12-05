import re,json
s=open('index.html').read()
def rep(a,b,cnt=1):
    global s
    assert s.count(a)==cnt,(a[:80],s.count(a))
    s=s.replace(a,b)
rep('<meta name="theme-color"','<link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="icon" href="/icon-192.png"><meta name="apple-mobile-web-app-status-bar-style" content="default">\n<meta name="theme-color"')
# header right side: weather chip
rep('<span class="bones" id="bones">🦴 0</span></div>','<div class="row" style="gap:6px"><span class="bones" id="wxChip" hidden></span><span class="bones" id="bones">🦴 0</span></div></div>')
rep('.flake{','.drop{position:absolute;top:-20px;width:2px;height:16px;border-radius:2px;background:rgba(255,255,255,.75);animation:rain linear infinite}@keyframes rain{to{transform:translate(-30px,320px)}}\n.flake{')
# home weather card + notif banner
rep('''  <div class="card">
    <div class="row"><h3 class="grow" style="font-size:20px">Coming up</h3>''','''  <div class="card" id="wxCard"><div id="wxBody"></div></div>
  <div class="card">
    <div class="row"><h3 class="grow" style="font-size:20px">Coming up</h3>''')
# Me: notifications + weather cards
rep('''  <div class="card">
    <h3 style="font-size:20px">Hard day corner</h3>''','''  <div class="card">
    <h3 style="font-size:20px">Reminders on your phone</h3>
    <p class="mute" id="nStatus" style="margin:4px 0 8px"></p>
    <ol id="nSteps" class="mute" hidden style="margin:0 0 10px;padding-left:20px"><li>Tap the Share button at the bottom of Safari</li><li>Choose <b>Add to Home Screen</b>, then Add</li><li>Open Pupper from your Home Screen and come back here</li></ol>
    <button class="pri" id="nOn" style="width:100%">Turn on notifications</button>
    <button id="nTest" style="width:100%;margin-top:8px" hidden>Send a test notification</button>
    <label class="row" style="margin-top:12px"><input type="checkbox" id="nDaily" style="width:22px;height:22px;flex:none;accent-color:var(--coral)"><span class="grow">Daily hello from your puppy at</span><input type="time" id="nDailyAt" style="width:auto"></label>
    <label class="row" style="margin-top:8px"><input type="checkbox" id="nCyc" style="width:22px;height:22px;flex:none;accent-color:var(--coral)"><span class="grow">Heads-up 2 days before a predicted period</span></label>
  </div>
  <div class="card">
    <h3 style="font-size:20px">Weather</h3>
    <p class="mute" id="wStatus" style="margin:4px 0 8px">Shows live weather in the header and on Home, and makes it rain or snow in your puppy's yard.</p>
    <div class="row"><button class="pri grow" id="wOn">Use my location</button></div>
    <div class="seg" id="wUnit"><button data-unit="f">°F</button><button data-unit="c">°C</button></div>
  </div>
  <div class="card">
    <h3 style="font-size:20px">Hard day corner</h3>''')
rep('''      <button id="restoreBtn" style="margin-top:8px;width:100%">Restore</button>''','''      <button id="restoreBtn" style="margin-top:8px;width:100%">Restore</button>
      <p class="mute" style="margin:12px 0 4px">New phone? Enter the sync code from the old one:</p>
      <div class="row"><input id="codeIn" placeholder="Sync code" autocomplete="off" autocapitalize="off"><button id="codeBtn" style="flex:none">Load</button></div>''')
# copy updates
rep('Alarms ring while Pawsitive is open. Tap 📲 to also add it to your iPhone Calendar so your phone alerts you even when Pawsitive is closed.','With notifications on (in Me), reminders and alarms pop up on your phone even when Pawsitive is closed. Tap 📲 to also copy one into your iPhone Calendar.')
rep('Reminders ring while Pawsitive is open; 📲 adds a daily alarm to your iPhone.','With notifications on, your phone reminds you at each dose time, even when Pupper is closed.')
# sync layer
a=s.index('let ref=null,timer=0;');b=s.index("$('syncNote').textContent='Saved to your account, so it follows you to any device.'}catch{}})();")+len("$('syncNote').textContent='Saved to your account, so it follows you to any device.'}catch{}})();")
s=s[:a]+r'''let timer=0,sTimer=0,UK='';const UK_KEY='pupper-ukey';try{UK=localStorage.getItem(UK_KEY)||''}catch{}
if(!/^[a-z0-9]{16,40}$/.test(UK)){UK=Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>'abcdefghijkmnpqrstuvwxyz23456789'[b%32]).join('');try{localStorage.setItem(UK_KEY,UK)}catch{}}
const api=(p,b)=>fetch('/api/'+p,b?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({key:UK,...b})}:undefined).then(r=>r.ok?r.json():Promise.reject(r.status));
function setSync(ok){const el=document.getElementById('syncNote');if(el)el.textContent=ok?'Synced to the cloud. Your sync code: '+UK+' (save it to restore on a new phone).':'Saved on this phone. It will sync when you are back online.'}
function save(){S.ts=Date.now();try{localStorage.setItem(KEY,JSON.stringify(S))}catch{}
  clearTimeout(timer);timer=setTimeout(()=>api('state',{state:S}).then(()=>setSync(true)).catch(()=>setSync(false)),1200);
  clearTimeout(sTimer);sTimer=setTimeout(()=>pushSchedule(),1800)}
async function pullState(){const r=await fetch('/api/state?key='+UK).then(r=>r.json());if(r&&r.state&&r.ts>(S.ts||0)){S=fix(r.state);applyTheme();render();return true}return false}
setTimeout(()=>pullState().then(got=>{if(!got)save();setSync(true)}).catch(()=>setSync(false)),0);'''+s[b:]
# AI steps
a=s.index("try{const sample=window.claude?.use");b=s.index("}}catch{}",a)+len("}}catch{}")
s=s[:a]+"try{const r=await api('steps',{task:t.t});if(Array.isArray(r.steps))steps=r.steps.filter(x=>typeof x==='string').slice(0,6)}catch{}"+s[b:]
# ics
a=s.index("async function saveIcs(name,body){");e='toast("Couldn\'t save the file here")}}}';b=s.index(e,a)+len(e)
s=s[:a]+"""async function saveIcs(name,body){try{const r=await api('ics',{name,body});toast('Opening Calendar… tap "Add All"');setTimeout(()=>{location.href=r.url},400)}catch{toast("Couldn't make the calendar file. Check your connection.")}}"""+s[b:]
# fix(): add notif/wx
rep("for(const k of ['pup','look','theme','room','cycle'])","s.notif=Object.assign({on:false,daily:true,dailyAt:'10:00',cycle:true},s.notif);s.wx=Object.assign({on:false,lat:null,lon:null,unit:'f'},s.wx);for(const k of ['pup','look','theme','room','cycle'])")
# wake lock in focus
rep("$('fgo').onclick=()=>{if(focusEnd)return;","let wl=null;$('fgo').onclick=()=>{if(focusEnd)return;try{navigator.wakeLock?.request('screen').then(w=>wl=w).catch(()=>{})}catch{}")
rep("if(left<=0){clearInterval(tick);focusEnd=0;","if(left<=0){clearInterval(tick);focusEnd=0;try{wl?.release()}catch{}wl=null;")
rep("$('fstop').onclick=()=>{if(!focusEnd)return;clearInterval(tick);focusEnd=0;","$('fstop').onclick=()=>{if(!focusEnd)return;clearInterval(tick);focusEnd=0;try{wl?.release()}catch{}wl=null;")
# weather particles at end of applyTheme deco build
rep(" $('deco').innerHTML=d;"," $('deco').innerHTML=d+wxParticles(bg);")
# badge in renderHome
rep(" $('homeUp').innerHTML=(parts.join('')"," badge();$('homeUp').innerHTML=(notifBanner()+parts.join('')")
mod=open('/home/claude/pupper/mod2.js').read()
rep("applyTheme();render();clockTick();",mod+"applyTheme();render();clockTick();")
open('val/app.html','w').write(s)
print(len(s))
