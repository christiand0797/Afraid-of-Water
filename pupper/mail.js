// ===== Inbox helper: Gmail / Outlook, read-only, sorted into simple groups =====
const MCAT=[['all','📬 All'],['personal','💌 People'],['work','💼 Work'],['bills','🧾 Bills'],['orders','📦 Orders'],['plans','📅 Plans'],['social','📱 Social'],['security','🔐 Codes'],['updates','🔔 Updates'],['promos','🏷️ Promos']];
let MAIL=null,mF={cat:'all',sender:'',unread:false,q:'',view:'list',acct:''},mailPending=false;
async function mailLoad(force){try{MAIL=await(force?api('mail/sync',{}):api('mail/status'))}catch(x){MAIL=MAIL||{on:{},accounts:[],msgs:[]};if(force)toast(x.msg||'Could not refresh email')}renderMail()}
function mailFiltered(){const q=mF.q.toLowerCase();return(MAIL?.msgs||[]).filter(m=>(mF.cat==='all'||m.cat===mF.cat)&&(!mF.sender||m.from_addr===mF.sender)&&(!mF.unread||m.unread)&&(!mF.acct||m.acct===mF.acct)&&(!q||(m.subject+' '+m.from_name+' '+m.from_addr+' '+m.snippet).toLowerCase().includes(q)))}
function mailWhen(t){const d=new Date(t),n=new Date();return d.toDateString()===n.toDateString()?d.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):d.toLocaleDateString(undefined,{month:'short',day:'numeric'})}
function renderMail(){const el=$('mailBox');if(!el)return;const M=MAIL;
 if(!M){el.innerHTML='<p class="mute">Checking…</p>';return}
 const on=M.on||{},accts=M.accounts||[];
 const conn=`<div class="row" style="gap:6px;flex-wrap:wrap;margin:6px 0">${on.google?'<button class="mini" data-mailadd="google">＋ Gmail</button>':''}${on.microsoft?'<button class="mini" data-mailadd="microsoft">＋ Outlook / Hotmail</button>':''}${accts.length?'<button class="mini" id="mailSync">↻ Refresh</button>':''}</div>`;
 if(!on.google&&!on.microsoft&&!accts.length){el.innerHTML='<p class="mute">Email sorting isn\'t switched on for this app yet. When it is, you can connect Gmail or Outlook here and see mail grouped by people, work, bills, orders, social and more.</p>';return}
 if(!accts.length){el.innerHTML='<p class="mute" style="margin:4px 0">Connect your email and Pawsitive sorts the last 30 days into simple groups. Read-only: it can\'t send, delete or change anything, and only sees sender, subject and a short preview.</p>'+conn+(window.__PAWS_NATIVE__?'<p class="mute" style="font-size:12px">Connecting opens your browser. Finish there, come back here and tap Refresh.</p>':'');return}
 const all=M.msgs||[],cnt=c=>c==='all'?all.length:all.filter(m=>m.cat===c).length,unread=all.filter(m=>m.unread).length;
 const senders={};for(const m of all.filter(m=>mF.cat==='all'||m.cat===mF.cat)){const k=m.from_addr;(senders[k]=senders[k]||{n:0,u:0,name:m.from_name||m.from_addr,addr:k}).n++;if(m.unread)senders[k].u++}
 const top=Object.values(senders).sort((a,b)=>b.n-a.n);const L=mailFiltered();
 el.innerHTML=`<div class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:6px">${accts.map(a=>`<span class="tag" title="${esc(a.email)}">${a.provider==='google'?'Gmail':'Outlook'} · ${esc(a.email)}${a.err?` · <b style="color:#c2255c">${a.err==='reconnect'?'reconnect needed':'sync error'}</b>`:''} <button class="mini" data-mailrm="${esc(a.id)}" aria-label="Disconnect" style="min-height:0;padding:0 4px;background:none">×</button></span>`).join('')}</div>${conn}
 <div class="mailchips">${MCAT.map(([k,n])=>{const c=cnt(k);return c||k==='all'?`<button class="chip ${mF.cat===k?'on':''}" data-mcat="${k}">${n} <b>${c}</b></button>`:''}).join('')}</div>
 <div class="row" style="gap:6px;margin:8px 0;flex-wrap:wrap"><input id="mailQ" placeholder="Search mail…" value="${esc(mF.q)}" style="flex:1 1 140px">
  <select id="mailSender" style="flex:1 1 140px;width:auto"><option value="">All senders</option>${top.slice(0,40).map(s=>`<option value="${esc(s.addr)}" ${mF.sender===s.addr?'selected':''}>${esc(s.name)} (${s.n})</option>`).join('')}</select>
  ${accts.length>1?`<select id="mailAcct" style="width:auto"><option value="">All inboxes</option>${accts.map(a=>`<option value="${esc(a.id)}" ${mF.acct===a.id?'selected':''}>${esc(a.email)}</option>`).join('')}</select>`:''}</div>
 <div class="row" style="gap:6px;margin-bottom:6px"><button class="chip ${mF.unread?'on':''}" id="mailUnread">Unread only · ${unread}</button><div class="seg" style="margin:0;flex:1"><button data-mview="list" class="${mF.view==='list'?'on':''}">Messages</button><button data-mview="senders" class="${mF.view==='senders'?'on':''}">By sender</button></div></div>
 ${mF.view==='senders'?top.slice(0,30).map(s=>`<div class="task mrow" data-msender="${esc(s.addr)}" style="cursor:pointer"><div class="grow"><div class="t">${esc(s.name)}</div><span class="mute" style="font-size:12px">${esc(s.addr)}</span></div><b>${s.n}</b>${s.u?`<span class="tag" style="margin-left:6px">${s.u} new</span>`:''}</div>`).join('')
  :(L.length?L.slice(0,80).map(m=>`<a class="mailrow ${m.unread?'unread':''}" href="${esc(m.link)}" target="_blank" rel="noopener"><div class="row"><b class="grow" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(m.from_name||m.from_addr)}</b><span class="mute" style="font-size:12px;flex:none">${mailWhen(m.date)}</span></div><div style="font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(m.subject)}</div><div class="mute" style="font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${(MCAT.find(c=>c[0]===m.cat)||['',''])[1].split(' ')[0]} ${esc(m.snippet)}</div></a>`).join(''):'<p class="mute">Nothing matches these filters.</p>')}
 <p class="mute" style="font-size:12px;margin:8px 0 0">Last 30 days · tap a message to open it in your mail app.</p>`;
 const q=$('mailQ');if(q)q.oninput=()=>{mF.q=q.value;const pos=q.selectionStart;renderMail();const n=$('mailQ');n.focus();n.setSelectionRange(pos,pos)};
 const se=$('mailSender');if(se)se.onchange=()=>{mF.sender=se.value;renderMail()};const ac=$('mailAcct');if(ac)ac.onchange=()=>{mF.acct=ac.value;renderMail()};
 mailHome()}
function mailHome(){const c=$('mailHomeChip');if(!c)return;const all=MAIL?.msgs||[];if(!(MAIL?.accounts||[]).length){c.hidden=true;return}
 const u=all.filter(m=>m.unread),by=k=>u.filter(m=>m.cat===k).length;c.hidden=false;c.innerHTML=`📬 ${u.length} unread${by('personal')?` · 💌 ${by('personal')} people`:''}${by('bills')?` · 🧾 ${by('bills')} bills`:''}${by('work')?` · 💼 ${by('work')} work`:''}`}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-mailadd],[data-mailrm],[data-mcat],[data-mview],[data-msender],#mailSync,#mailUnread,#mailHomeChip');if(!b)return;const d=b.dataset;
 if(d.mailadd){try{const r=await api('mail/start',{provider:d.mailadd});if(window.__PAWS_NATIVE__){mailPending=true;toast('Finish connecting in your browser, then come back')}(window.__pawsExternal||((u)=>location.href=u))(r.url)}catch(x){toast(x.msg||'Could not start')}}
 else if(d.mailrm){if(!confirm('Disconnect this email? Its sorted messages are removed from Pawsitive (your real mail is untouched).'))return;try{MAIL=await api('mail/remove',{id:d.mailrm});renderMail();toast('Disconnected')}catch{toast('Could not disconnect')}}
 else if(d.mcat){mF.cat=d.mcat;mF.sender='';renderMail()}
 else if(d.mview){mF.view=d.mview;renderMail()}
 else if(d.msender){mF.sender=d.msender;mF.view='list';renderMail()}
 else if(b.id==='mailSync'){toast('Checking mail…');mailLoad(true)}
 else if(b.id==='mailUnread'){mF.unread=!mF.unread;renderMail()}
 else if(b.id==='mailHomeChip'){go('friends');setTimeout(()=>$('mailCard')?.scrollIntoView({behavior:'smooth'}),150)}});
(function(){try{const q=new URLSearchParams(location.search),r=q.get('mail');if(!r)return;history.replaceState(null,'',location.pathname);setTimeout(()=>{
 // Opened from the native app this page runs in a browser without the app's session; say so instead of showing a bare sign-in form.
 if(typeof TOK!=='undefined'&&!TOK){showAuth(r==='ok'?'Email connected. Close this window and go back to the Pawsitive app.':({cancelled:'Email connection cancelled.',norefresh:'Please try connecting again.',toomany:'You can connect up to 5 inboxes.'}[r]||'Could not connect email. Try again.'));return}
 go('friends');toast({ok:'Email connected 📬 sorting your inbox…',cancelled:'Email connection cancelled',norefresh:'Please try connecting again',toomany:'You can connect up to 5 inboxes'}[r]||'Could not connect email. Try again.');mailLoad(r==='ok')},600)}catch{}})();
setTimeout(()=>{if(typeof TOK!=='undefined'&&TOK)mailLoad(false)},2500);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&mailPending){mailPending=false;toast('Checking your inbox…');mailLoad(true)}});
