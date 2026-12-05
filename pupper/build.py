import re,json,os
BASE=os.path.dirname(os.path.abspath(__file__))
def rd(p): return open(os.path.join(BASE,p),encoding='utf-8').read()
s=rd('index.html')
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
    <ol id="nSteps" class="mute" hidden style="margin:0 0 10px;padding-left:20px"><li>Tap the Share button at the bottom of Safari</li><li>Choose <b>Add to Home Screen</b>, then Add</li><li>Open Pawsitive from your Home Screen and come back here</li></ol>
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
''')
rep('<button id="meStudio" style="width:100%;margin-top:10px">Open Style Studio ✨</button>','<button id="meStudio" style="width:100%;margin-top:10px">Open Style Studio ✨</button>\n    <div class="row" style="margin-top:10px"><span class="mute grow" id="acctName"></span><button id="logoutBtn" style="flex:none">Log out</button></div>\n    <details style="margin-top:10px"><summary class="mute" style="font-weight:800;cursor:pointer">🔒 Privacy &amp; security</summary>\n    <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:8px"><button id="pwChange" class="mini">Change password</button><button id="logoutAll" class="mini">Log out on all devices</button><button id="pinSet" class="mini">App lock PIN</button><button id="tfaBtn" class="mini">Two-step sign-in</button></div>\n    <p class="mute" style="font-size:13px;margin:8px 0 0">Your password is scrambled on your phone before it is sent, and only a salted hash is stored. Sessions are random keys you can revoke here. Bank links (if on) are encrypted and never reach the app.</p></details>\n    <button id="delAcct" class="mini" style="margin-top:10px;background:none;color:var(--mute);text-decoration:underline">Delete my account and data</button>')
rep('<nav class="tabs" id="tabs">','''<style>
.auth{position:fixed;inset:0;z-index:30;background:linear-gradient(var(--sky) 55%,var(--grass) 55%);display:grid;place-items:center;padding:20px;padding-top:calc(20px + env(safe-area-inset-top));overflow:auto}
.auth[hidden]{display:none}.auth .box{background:var(--card);border-radius:28px;padding:22px;width:100%;max-width:380px;box-shadow:0 10px 40px rgba(0,0,0,.15)}
.auth img{width:96px;height:96px;border-radius:24px;display:block;margin:0 auto 10px;box-shadow:0 6px 18px rgba(0,0,0,.15)}
.auth label{display:block;font-size:13px;color:var(--mute);margin-top:10px}
</style>
<div class="auth" id="auth" hidden><div class="box">
  <img src="/apple-touch-icon.png" alt="">
  <h1 style="font-size:32px;text-align:center">Pawsitive</h1>
  <p class="mute" style="text-align:center;margin:4px 0 12px">A little pet that helps you take care of you.</p>
  <div class="seg"><button type="button" id="aReg" class="on">New here</button><button type="button" id="aLog">I have an account</button></div>
  <form id="aForm" autocomplete="on">
    <label>Username<input id="aUser" name="username" autocomplete="username" autocapitalize="off" autocorrect="off" spellcheck="false" required minlength="3" maxlength="24"></label>
    <label>Password<input id="aPass" name="password" type="password" autocomplete="new-password" required minlength="8" maxlength="200"></label>
    <label id="aPass2Row">Password again<input id="aPass2" type="password" autocomplete="new-password" maxlength="200"></label>
    <p id="aErr" style="color:#d6336c;font-weight:700;min-height:1.2em;margin:10px 0 4px"></p>
    <button class="pri" id="aGo" style="width:100%">Create my account</button>
  </form>
  <p class="mute" style="font-size:12px;margin:12px 0 0;text-align:center">Your data is private to your account. Passwords are stored scrambled (hashed), never as plain text.</p>
</div></div>
<nav class="tabs" id="tabs">''')
# copy updates
rep('Alarms ring while Pawsitive is open. Tap 📲 to also add it to your iPhone Calendar so your phone alerts you even when Pawsitive is closed.','With notifications on (in Me), reminders and alarms pop up on your phone even when Pawsitive is closed. Tap 📲 to also copy one into your iPhone Calendar.')
rep('Reminders ring while Pawsitive is open; 📲 adds a daily alarm to your iPhone.','With notifications on, your phone reminds you at each dose time, even when Pawsitive is closed.')
# sync layer
a=s.index('let ref=null,timer=0;');b=s.index("$('syncNote').textContent='Saved to your account, so it follows you to any device.'}catch{}})();")+len("$('syncNote').textContent='Saved to your account, so it follows you to any device.'}catch{}})();")
s=s[:a]+rd('sync.js')+s[b:]
# AI steps
a=s.index("try{const sample=window.claude?.use");b=s.index("}}catch{}",a)+len("}}catch{}")
s=s[:a]+"try{const r=await api('steps',{task:t.t});if(Array.isArray(r.steps))steps=r.steps.filter(x=>typeof x==='string').slice(0,6)}catch{}"+s[b:]
# ics
a=s.index("async function saveIcs(name,body){");e='toast("Couldn\'t save the file here")}}}';b=s.index(e,a)+len(e)
s=s[:a]+"""async function saveIcs(name,body){try{const r=await api('ics',{name,body});toast('Opening Calendar… tap "Add All"');const u=(window.__PAWS_API__||'')+r.url;setTimeout(()=>{if(window.__pawsExternal)window.__pawsExternal(u);else location.href=u},400)}catch{toast("Couldn't make the calendar file. Check your connection.")}}"""+s[b:]
# fix(): add notif/wx
rep("for(const k of ['pup','look','theme','room','cycle'])","s.notif=Object.assign({on:false,daily:true,dailyAt:'10:00',cycle:true},s.notif);s.wx=Object.assign({on:false,lat:null,lon:null,unit:'f'},s.wx);for(const k of ['pup','look','theme','room','cycle'])")
# wake lock in focus
rep("$('fgo').onclick=()=>{if(focusEnd)return;","let wl=null;$('fgo').onclick=()=>{if(focusEnd)return;try{navigator.wakeLock?.request('screen').then(w=>wl=w).catch(()=>{})}catch{}")
rep("if(left<=0){clearInterval(tick);focusEnd=0;","if(left<=0){clearInterval(tick);focusEnd=0;try{wl?.release()}catch{}wl=null;")
rep("$('fstop').onclick=()=>{if(!focusEnd)return;clearInterval(tick);focusEnd=0;","$('fstop').onclick=()=>{if(!focusEnd)return;clearInterval(tick);focusEnd=0;try{wl?.release()}catch{}wl=null;")
# weather particles at end of applyTheme deco build
# badge in renderHome
rep("moneyHome();$('homeUp').innerHTML=(parts.join('')","moneyHome(); badge();$('homeUp').innerHTML=(notifBanner()+parts.join('')")
mod=rd('mod2.js')+'\n'+rd('money2.js')+'\n'+rd('work.js')+'\n'+rd('mail.js')+'\n'+rd('ui.js')
rep("applyTheme();render();clockTick();",mod+"applyTheme();render();clockTick();")
open(os.path.join(BASE,'app.html'),'w',encoding='utf-8',newline='\r\n').write(s)
print(len(s))
