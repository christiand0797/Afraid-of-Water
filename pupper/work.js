// ===== Work: multiple jobs, schedules, clock in/out, hours, pay =====
const WCOLORS=['#c2683d','#6b8a3e','#4f7fb8','#b3472f','#8a5cb8','#d4a017','#2f8f8a','#c2255c'];
const WEMO=['💼','☕','🛍️','🍽️','🏥','🐶','📚','💻','🚗','💇','🏋️','🎨'];
function wFix(){const w=S.work=S.work&&typeof S.work==='object'&&!Array.isArray(S.work)?S.work:{},isD=x=>{if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x))return false;const d=parseD(x);return !isNaN(+d)&&day(d)===x},isT=x=>typeof x==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(x);
 w.jobs=(Array.isArray(w.jobs)?w.jobs:[]).filter(j=>j&&typeof j==='object').map((j,i)=>Object.assign({},j,{id:String(j.id||uid()),name:String(j.name||'Job').slice(0,40),rate:Math.max(0,+j.rate||0),type:['hourly','salary'].includes(j.type)?j.type:'hourly',freq:['weekly','biweekly','semimonthly','monthly'].includes(j.freq)?j.freq:'biweekly',payday:isD(j.payday)?j.payday:'',emoji:String(j.emoji||'💼').slice(0,4),color:(isAnim(j.color)||/^#[0-9a-f]{6}$/i.test(j.color||''))?j.color:WCOLORS[i%WCOLORS.length],tips:!!j.tips,tipsInPay:!!j.tipsInPay,otAfter:Math.max(0,Number.isFinite(+j.otAfter)?+j.otAfter:40),otMult:Math.max(1,+j.otMult||1.5)}));
 const ids=new Set(w.jobs.map(j=>j.id));
 w.shifts=(Array.isArray(w.shifts)?w.shifts:[]).filter(x=>x&&typeof x==='object'&&isD(x.date)&&isT(x.start)&&isT(x.end)).map(x=>Object.assign({},x,{id:String(x.id||uid()),job:ids.has(String(x.job))?String(x.job):'',brk:Math.max(0,+x.brk||0),tips:Math.max(0,+x.tips||0),note:String(x.note||'').slice(0,60),off:!!x.off,clock:!!x.clock}));
 w.checks=(Array.isArray(w.checks)?w.checks:[]).filter(c=>c&&typeof c==='object'&&isD(c.d)).map(c=>({id:String(c.id||uid()),job:String(c.job||''),d:c.d,amt:Math.max(0,+c.amt||0),exp:Math.max(0,+c.exp||0)}));
 w.wk=Number.isFinite(+w.wk)?Math.max(-104,Math.min(104,Math.floor(+w.wk))):0;w.remind=w.remind!==false;if(window.__PAWS_NATIVE__)w.remind=false;
 if(w.clock&&(typeof w.clock!=='object'||!ids.has(String(w.clock.job))||!Number.isFinite(+w.clock.at)))w.clock=null;
 if(w.lastJob&&!ids.has(String(w.lastJob)))delete w.lastJob;return w}
const wJob=id=>S.work.jobs.find(j=>j.id===id);
const tmin=t=>{const[h,m]=String(t||'0:0').split(':').map(Number);return h*60+(m||0)};
function shiftHrs(s){let a=tmin(s.start),b=tmin(s.end);if(b<a)b+=1440;return Math.max(0,(b-a-(+s.brk||0))/60)}
const hrsTxt=h=>{const H=Math.floor(h+1e-9),M=Math.round((h-H)*60);return M?`${H}h ${M}m`:`${H}h`};
const weekStart=(ds,off=0)=>{const d=parseD(ds),wd=(d.getDay()+6)%7;return addD(ds,-wd+off*7)};// Monday
const shiftEndAt=s=>{let at=doseTime(s.end,s.date);if(tmin(s.end)<tmin(s.start))at+=864e5;return at};
const worked=s=>!s.off&&(s.clock||Date.now()>=shiftEndAt(s));
// pay for a set of shifts of one job, with weekly overtime
function payFor(job,shifts,span='week'){let tot=0,hrs=0,tips=0;const byWeek={};for(const s of shifts){const h=shiftHrs(s);hrs+=h;tips+=+s.tips||0;const k=weekStart(s.date);byWeek[k]=(byWeek[k]||0)+h}
 const rate=+job.rate||0;
 if(job.type==='salary'){const weeks={week:1,pay:({weekly:1,biweekly:2,semimonthly:52/24,monthly:52/12})[job.freq]||2,month:52/12,year:52}[span]||1;return{hrs,tips,ot:0,gross:Math.round((rate/52*weeks+(job.tipsInPay?tips:0))*100)/100}}
 let ot=0;
 for(const k in byWeek){const h=byWeek[k],lim=+job.otAfter||0;if(lim&&h>lim){ot+=h-lim;tot+=lim*rate+(h-lim)*rate*(+job.otMult||1.5)}else tot+=h*rate}
 return{hrs,tips,ot,gross:Math.round((tot+(job.tipsInPay?tips:0))*100)/100}}
function semiPair(job){const d=parseD(job.payday);if(!d||isNaN(+d))return[15,'last'];const a=d.getDate();if(a===1)return[1,15];if(a===15||a>=28)return[15,'last'];return a<=15?[a,a+15]:[a-15,a]}
function semiPaydays(job,from){const pair=semiPair(job),d=parseD(from),out=[];for(let k=-1;k<=1;k++){const y=d.getFullYear(),m=d.getMonth()+k,last=new Date(y,m+1,0).getDate();for(const q of pair){const dd=q==='last'?last:Math.min(q,last);out.push(day(new Date(y,m,dd)))}}out.sort();const prev=[...out].reverse().find(x=>x<=from)||out[0],next=out.find(x=>x>from)||day(new Date(d.getFullYear(),d.getMonth()+2,1));return[prev,next]}
function paydays(job,fromDs){// returns [prev, next] payday around fromDs
 if(!job.payday)return[null,null];if(job.freq==='semimonthly')return semiPaydays(job,fromDs);const f=job.freq||'biweekly';let p=job.payday;const step=(d,dir)=>{const t=parseD(d);
  if(f==='weekly')t.setDate(t.getDate()+7*dir);else if(f==='biweekly')t.setDate(t.getDate()+14*dir);
  else if(f==='monthly'){const dd=parseD(job.payday).getDate();t.setDate(1);t.setMonth(t.getMonth()+dir);t.setDate(Math.min(dd,new Date(t.getFullYear(),t.getMonth()+1,0).getDate()))}
  else{const dd=t.getDate(),last=new Date(t.getFullYear(),t.getMonth()+1,0).getDate();if(dir>0){if(dd<15)t.setDate(15);else if(dd<last)t.setDate(last);else{t.setDate(1);t.setMonth(t.getMonth()+1);t.setDate(15)}}else{if(dd>15)t.setDate(15);else t.setDate(0)}}
  return day(t)};
 let g=0;while(p>fromDs&&g++<400)p=step(p,-1);while(step(p,1)<=fromDs&&g++<800)p=step(p,1);return[p,step(p,1)]}
function jobPeriod(job){const[prev,next]=paydays(job,day());const sh=S.work.shifts.filter(s=>s.job===job.id&&worked(s)&&(!prev||s.date>=prev));return{prev,next,...payFor(job,sh,'pay')}}
let wEditJob=null,wEditShift=null,wView='up';
function renderWork(){const w=wFix();workHome();if(!$('wSum'))return;const t=day();
 const clockBtn=w.clock?`<button class="pri" id="wClockOut" style="width:100%">⏹ Clock out of ${esc(wJob(w.clock.job)?.name||'work')} · <span id="wClockT">${hrsTxt((Date.now()-w.clock.at)/36e5)}</span></button>`
  :(w.jobs.length?`<div class="row" style="gap:6px;flex-wrap:wrap">${w.jobs.map(j=>`<button class="mini${isAnim(j.color)?' wstripe-btn':''}" data-wclock="${j.id}" style="${isAnim(j.color)?`--wg:${animGrad(j.color)}`:`border-left:5px solid ${j.color}`}">▶ Clock in · ${esc(j.emoji||'💼')} ${esc(j.name)}</button>`).join('')}</div>`:'');
 const ws=weekStart(t,w.wk),days=[...Array(7)].map((_,i)=>addD(ws,i));
 const wkSh=w.shifts.filter(s=>s.date>=ws&&s.date<=days[6]&&!s.off);let wkH=0,wkPay=0;
 for(const j of w.jobs){const p=payFor(j,wkSh.filter(s=>s.job===j.id),'week');wkH+=p.hrs;wkPay+=p.gross+(j.tipsInPay?0:p.tips)}
 const next=w.shifts.filter(s=>!s.off&&shiftEndAt(s)>Date.now()).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start))[0];
 $('wSum').innerHTML=`<div><span>${w.wk===0?'This week':w.wk<0?'That week':'Coming week'}</span><b>${hrsTxt(wkH)}</b><span>${fmtMoney(wkPay)} est.</span></div><div><span>Next shift</span><b style="font-size:17px">${next?esc(wJob(next.job)?.name||'Shift'):'None yet'}</b><span>${next?(next.date===t?'Today':fmtD(next.date))+' · '+fmtT(next.start):'Add your schedule ↓'}</span></div>`;
 $('wClock').innerHTML=clockBtn;
 $('wWeekLbl').textContent=`${parseD(ws).toLocaleDateString(undefined,{month:'short',day:'numeric'})} – ${parseD(days[6]).toLocaleDateString(undefined,{month:'short',day:'numeric'})}`;
 $('wWeek').innerHTML=days.map(d=>{const L=w.shifts.filter(s=>s.date===d).sort((a,b)=>a.start.localeCompare(b.start));return `<div class="wday ${d===t?'today':''}" data-wday="${d}"><b>${parseD(d).toLocaleDateString(undefined,{weekday:'narrow'})}</b><small>${parseD(d).getDate()}</small>${L.map(s=>{const j=wJob(s.job)||{},c=j.color||'#999';return `<i class="wblk${s.off?' off':''}${isAnim(c)?' wanim':''}" style="background:${isAnim(c)?animGrad(c):c}" data-wshift="${s.id}" title="${esc(j.name||'')}">${fmtT(s.start).replace(':00','').replace(' ','').toLowerCase()}</i>`}).join('')}</div>`}).join('');
 // jobs
 $('wJobs').innerHTML=w.jobs.length?w.jobs.map(j=>{const p=jobPeriod(j),wk=payFor(j,wkSh.filter(s=>s.job===j.id)),anim=isAnim(j.color);return `<div class="wjob${anim?' wstripe':''}" style="${anim?`--wg:${animGrad(j.color)}`:`border-left:6px solid ${j.color}`}"><div class="row"><span style="font-size:24px">${esc(j.emoji||'💼')}</span><div class="grow"><b>${esc(j.name)}</b><div class="mute" style="font-size:13px">${j.type==='salary'?fmtMoney(j.rate)+'/yr':fmtMoney(j.rate)+'/hr'}${j.tips?' + tips':''} · ${hrsTxt(wk.hrs)} this week${wk.ot?` · ${hrsTxt(wk.ot)} OT`:''}</div></div><button class="mini" data-wjedit="${j.id}" aria-label="Edit job">✎</button></div>
  <div class="wpay"><span>Since last payday<b>${hrsTxt(p.hrs)} · ${fmtMoney(p.gross)}${p.tips&&!j.tipsInPay?` + ${fmtMoney(p.tips)} tips`:''}</b></span>${p.next?`<span>Next payday<b>${p.next===t?'Today! 🎉':fmtD(p.next)}</b></span>`:'<span class="mute">Add a payday to see paychecks</span>'}</div>
  ${p.next?`<button class="mini" data-wcheck="${j.id}">💵 Log paycheck</button>`:''}</div>`}).join(''):'<p class="mute">Add each job once — name, pay rate and payday — then add shifts or clock in.</p>';
 // shifts list
 const isPast=s=>worked(s)||(s.off&&shiftEndAt(s)<=Date.now());
 const list=w.shifts.filter(s=>wView==='up'?!isPast(s):isPast(s)).sort((a,b)=>wView==='up'?(a.date+a.start).localeCompare(b.date+b.start):(b.date+b.start).localeCompare(a.date+a.start)).slice(0,30);
 $('wTabs').querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.wv===wView));
 $('wList').innerHTML=list.length?list.map(s=>{const j=wJob(s.job)||{name:'?',color:'#999'},h=shiftHrs(s),anim=isAnim(j.color);return `<div class="task${anim?' wstripe':''}" style="${anim?`--wg:${animGrad(j.color)}`:`border-left:5px solid ${j.color};padding-left:8px`}${s.off?';opacity:.55':''}"><div class="grow"><div class="t">${esc(j.emoji||'')} ${esc(j.name)}${s.off?' · <s>called off</s>':''}</div><span class="mute">${s.date===t?'Today':fmtD(s.date)} · ${fmtT(s.start)}–${fmtT(s.end)} · ${hrsTxt(h)}${s.tips?` · ${fmtMoney(s.tips)} tips`:''}${s.note?' · '+esc(s.note):''}</span></div><button class="mini" data-wsedit="${s.id}" aria-label="Edit shift">✎</button></div>`}).join(''):`<p class="mute">${wView==='up'?'No upcoming shifts. Add your schedule below.':'Worked shifts show up here.'}</p>`;
 // totals
 const mo=t.slice(0,7),yr=t.slice(0,4);$('wTotals').innerHTML=w.jobs.length?`<table class="wtab"><tr><th></th><th>This month</th><th>This year</th></tr>${w.jobs.map(j=>{const m=payFor(j,w.shifts.filter(s=>s.job===j.id&&worked(s)&&s.date.startsWith(mo)),'month'),y=payFor(j,w.shifts.filter(s=>s.job===j.id&&worked(s)&&s.date.startsWith(yr)),'year');return `<tr><td>${esc(j.emoji||'')} ${esc(j.name)}</td><td>${hrsTxt(m.hrs)}<br><b>${fmtMoney(m.gross+(j.tipsInPay?0:m.tips))}</b></td><td>${hrsTxt(y.hrs)}<br><b>${fmtMoney(y.gross+(j.tipsInPay?0:y.tips))}</b></td></tr>`}).join('')}</table><p class="mute" style="font-size:12px;margin:6px 0 0">Estimates before taxes. Paychecks you log appear below.</p>`:'';
 const ch=w.checks.slice(-12).reverse();$('wChecks').innerHTML=ch.length?ch.map(c=>`<div class="mrow"><div class="grow"><b>${esc(wJob(c.job)?.name||'Job')}</b> <span class="mute">${fmtD(c.d)}</span></div><b>${fmtMoney(c.amt)}</b><span class="mute" style="margin-left:6px;font-size:12px">${c.exp?'est. '+fmtMoney(c.exp):''}</span><button class="mini" data-wchdel="${c.id}" aria-label="Delete" style="margin-left:6px">✕</button></div>`).join(''):'';
 $('wJobSel').innerHTML=w.jobs.map(j=>`<option value="${j.id}">${esc(j.emoji||'')} ${esc(j.name)}</option>`).join('');$('wShiftAdd').hidden=!w.jobs.length;$('wRemind').checked=w.remind}
function workHome(){const c=$('workCard');if(!c)return;const w=S.work,t=day();if(!w||!w.jobs.length){c.hidden=true;return}
 const L=w.shifts.filter(s=>!s.off&&shiftEndAt(s)>Date.now()&&s.date<=addD(t,2)).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start)).slice(0,3);c.hidden=!L.length&&!w.clock;
 $('workHome').innerHTML=(w.clock?`<p style="margin:4px 0"><b>⏱ On the clock at ${esc(wJob(w.clock.job)?.name||'work')}</b> since ${new Date(w.clock.at).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})}</p>`:'')+L.map(s=>{const j=wJob(s.job)||{},anim=isAnim(j.color);return `<div class="task${anim?' wstripe':''}" style="${anim?`--wg:${animGrad(j.color)}`:`border-left:5px solid ${j.color};padding-left:8px`}"><div class="grow"><div class="t">${esc(j.emoji||'')} ${esc(j.name||'')}</div><span class="mute">${s.date===t?'Today':fmtD(s.date)} · ${fmtT(s.start)}–${fmtT(s.end)}</span></div></div>`}).join('')}
function wJobForm(j){wEditJob=j?j.id:null;$('wjN').value=j?.name||'';$('wjR').value=j?.rate??'';$('wjT').value=j?.type||'hourly';$('wjRL').textContent=j?.type==='salary'?'Salary per year ($)':'Hourly rate ($)';$('wjF').value=j?.freq||'biweekly';$('wjP').value=j?.payday||'';$('wjE').value=j?.emoji||WEMO[S.work.jobs.length%WEMO.length];
 $('wjTips').checked=!!j?.tips;$('wjTipsIn').checked=!!j?.tipsInPay;$('wjOT').value=j?.otAfter??40;const wc=(j?.color)||WCOLORS[S.work.jobs.length%WCOLORS.length];$('wjC').innerHTML=animSw(wc,'wcol','job color')+WCOLORS.map(c=>`<button type="button" class="${wc===c?'on':''}" data-wcol="${c}" style="background:${c}" aria-pressed="${wc===c}" aria-label="Color"></button>`).join('');
 $('wjDel').hidden=!j;$('wjGo').textContent=j?'Save job':'Add job';$('wJobAdd').open=true}
function wShiftForm(s,date){wEditShift=s?s.id:null;const j0=S.work.jobs[0];$('wJobSel').value=s?.job||S.work.lastJob||j0?.id||'';$('wsD').value=s?.date||date||day();$('wsS').value=s?.start||'09:00';$('wsE').value=s?.end||'17:00';$('wsB').value=s?.brk??0;$('wsTip').value=s?.tips||'';$('wsN').value=s?.note||'';$('wsRep').value='0';
 $('wsRepRow').hidden=!!s;$('wsDel').hidden=!s;$('wsOff').hidden=!s;$('wsOff').textContent=s?.off?'Undo call-off':'Called off';$('wsGo').textContent=s?'Save shift':'Add shift';$('wShiftAdd').open=true;wTipVis()}
function wTipVis(){const j=wJob($('wJobSel').value);$('wsTipL').hidden=!(j&&j.tips)}
function wShiftReset(){wEditShift=null;$('wShiftForm').reset();$('wsD').value='';$('wsGo').textContent='Add shift';$('wsDel').hidden=true;$('wsOff').hidden=true;$('wsRepRow').hidden=false}
function wJobReset(){wEditJob=null;$('wJobForm').reset();$('wjC').innerHTML='';$('wjGo').textContent='Add job';$('wjDel').hidden=true}
function workRem(out,now){const w=S.work;if(!w||!w.remind)return;const t=day();for(const s of w.shifts){if(s.off||s.date<t||s.date>addD(t,14))continue;const j=wJob(s.job);if(!j)continue;
 const at=doseTime(s.start,s.date)-60*6e4;if(at>now)out.push({id:'shift:'+s.id,at,title:`${j.emoji||'💼'} ${j.name} in 1 hour`,body:`${fmtT(s.start)}–${fmtT(s.end)} · you've got this!`});
 let e=doseTime(s.end,s.date);if(tmin(s.end)<tmin(s.start))e+=864e5;if(j.tips&&e+15*6e4>now)out.push({id:'shiftend:'+s.id,at:e+15*6e4,title:`${j.emoji||'💼'} Shift done — nice work!`,body:'Tap to log your tips while you remember.'})}
 for(const j of w.jobs){const[,nx]=paydays(j,t);if(nx&&nx>=t){const at=doseTime('09:00',nx);if(at>now)out.push({id:'payday:'+j.id+'@'+nx,at,title:'💵 Payday!',body:`${j.name} pays today. Log your paycheck in Work.`})}}}
function wCSV(){const rows=[['Job','Date','Start','End','Break (min)','Hours','Tips','Note']];for(const s of [...S.work.shifts].filter(worked).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start))){const j=wJob(s.job);rows.push([j?.name||'',s.date,s.start,s.end,s.brk||0,shiftHrs(s).toFixed(2),s.tips||0,s.note||''])}
 const csv=rows.map(r=>r.map(v=>{v=String(v);if(/^[=+\-@]/.test(v))v="'"+v;return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v}).join(',')).join('\n');
 const f=new File([csv],'work-hours.csv',{type:'text/csv'});if(navigator.canShare&&navigator.canShare({files:[f]}))navigator.share({files:[f],title:'Work hours'}).catch(()=>{});else{const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download='work-hours.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}}
$('wJobForm').onsubmit=e=>{e.preventDefault();const w=S.work,col=$('wjC').querySelector('.on')?.dataset.wcol||WCOLORS[0];
 const o={name:$('wjN').value.trim().slice(0,40),rate:Math.max(0,Math.round((+$('wjR').value||0)*100)/100),type:$('wjT').value,freq:$('wjF').value,payday:$('wjP').value,emoji:($('wjE').value||'💼').slice(0,4),tips:$('wjTips').checked,tipsInPay:$('wjTipsIn').checked,otAfter:Math.max(0,+$('wjOT').value||0),otMult:1.5,color:col};if(!o.name)return;
 if(wEditJob)Object.assign(wJob(wEditJob)||{},o);else{w.jobs.push({id:uid(),...o});try{sfx('pop')}catch{}}wJobReset();$('wJobAdd').open=false;save();renderWork();toast('Job saved 💼')};
$('wjDel').onclick=()=>{if(!wEditJob)return;const n=S.work.shifts.filter(s=>s.job===wEditJob).length;if(!confirm(`Delete this job${n?` and its ${n} shift${n==1?'':'s'}`:''}?`))return;S.work.shifts=S.work.shifts.filter(s=>s.job!==wEditJob);S.work.checks=S.work.checks.filter(c=>c.job!==wEditJob);S.work.jobs=S.work.jobs.filter(j=>j.id!==wEditJob);wJobReset();$('wJobAdd').open=false;save();renderWork()};
$('wShiftForm').onsubmit=e=>{e.preventDefault();const w=S.work,o={job:$('wJobSel').value,date:$('wsD').value,start:$('wsS').value,end:$('wsE').value,brk:Math.max(0,+$('wsB').value||0),tips:Math.max(0,Math.round((+$('wsTip').value||0)*100)/100),note:$('wsN').value.trim().slice(0,60)};if(!o.job||!o.date||!o.start||!o.end)return;w.lastJob=o.job;
 if(wEditShift){const s=w.shifts.find(s=>s.id===wEditShift);if(s){Object.assign(s,o);wView=worked(s)?'past':'up'}}else{const rep=+$('wsRep').value||0;for(let i=0;i<=rep;i++)w.shifts.push({id:uid(),...o,date:addD(o.date,7*i)});wView=worked(o)?'past':'up';toast(rep?`Added ${rep+1} weekly shifts 📅`:'Shift added')}
 if(w.shifts.length>3000)w.shifts=w.shifts.sort((a,b)=>a.date.localeCompare(b.date)).slice(-3000);wShiftReset();$('wShiftAdd').open=false;save();renderWork();if(typeof pushSchedule==='function')pushSchedule()};
$('wsDel').onclick=()=>{if(!wEditShift)return;S.work.shifts=S.work.shifts.filter(s=>s.id!==wEditShift);wShiftReset();$('wShiftAdd').open=false;save();renderWork()};
$('wsOff').onclick=()=>{const s=S.work.shifts.find(x=>x.id===wEditShift);if(!s)return;s.off=!s.off;wShiftReset();$('wShiftAdd').open=false;save();renderWork()};
$('wJobSel').onchange=wTipVis;$('wjT').onchange=()=>{$('wjRL').textContent=$('wjT').value==='salary'?'Salary per year ($)':'Hourly rate ($)'};$('wRemind').onchange=e=>{S.work.remind=e.target.checked;save();if(typeof pushSchedule==='function')pushSchedule()};
document.addEventListener('click',e=>{const b=e.target.closest('#v-work [data-wclock],#v-work [data-wjedit],#v-work [data-wcol],#v-work [data-wshift],#v-work [data-wsedit],#v-work [data-wday],#v-work [data-wcheck],#v-work [data-wchdel],#v-work [data-wv],#wClockOut,#wPrev,#wNext,#wNewJob,#wNewShift,#wCSV');if(!b)return;const d=b.dataset,w=S.work;
 if(d.wclock){w.clock={job:d.wclock,at:Date.now()};save();renderWork();toast('Clocked in ⏱ have a good shift!')}
 else if(b.id==='wClockOut'){const c=w.clock;if(!c)return;const a=new Date(c.at),z=new Date(),p=n=>String(n).padStart(2,'0');const brk=Math.max(0,Math.round(+prompt('Minutes of unpaid break? (0 if none)','0')||0));const j=wJob(c.job);let tips=0;if(j&&j.tips)tips=Math.max(0,Math.round((+prompt('Tips today? ($)','')||0)*100)/100);
  w.shifts.push({id:uid(),job:c.job,date:day(a),start:p(a.getHours())+':'+p(a.getMinutes()),end:p(z.getHours())+':'+p(z.getMinutes()),brk,tips,clock:1});w.clock=null;wView='past';save();renderWork();reward(3,4,'Shift logged! Proud of you 💪')}
 else if(d.wjedit)wJobForm(wJob(d.wjedit));
 else if(b.id==='wNewJob')wJobForm(null);
 else if(d.wcol){b.parentElement.querySelectorAll('button').forEach(x=>{const on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)})}
 else if(d.wshift||d.wsedit){e.stopPropagation();wShiftForm(w.shifts.find(s=>s.id===(d.wshift||d.wsedit)));$('wShiftAdd').scrollIntoView({behavior:'smooth',block:'center'})}
 else if(d.wday){if(!w.jobs.length)return wJobForm(null);wShiftForm(null,d.wday);$('wShiftAdd').scrollIntoView({behavior:'smooth',block:'center'})}
 else if(b.id==='wNewShift')wShiftForm(null);
 else if(b.id==='wPrev'){w.wk--;renderWork()}else if(b.id==='wNext'){w.wk++;renderWork()}
 else if(d.wv){wView=d.wv;renderWork()}
 else if(d.wcheck){const j=wJob(d.wcheck),p=jobPeriod(j),exp=p.gross;const v=parseFloat(prompt(`Paycheck amount from ${j.name}?${exp?` (estimate before taxes: ${fmtMoney(exp)})`:''}`,'')||'');if(!(v>0))return;w.checks.push({id:uid(),job:j.id,d:day(),amt:Math.round(v*100)/100,exp});w.checks=w.checks.slice(-200);save();renderWork();reward(3,3,'Payday! 💵')}
 else if(d.wchdel){w.checks=w.checks.filter(c=>c.id!==d.wchdel);save();renderWork()}
 else if(b.id==='wCSV')wCSV()});
$('wShiftAdd').addEventListener('toggle',()=>{if($('wShiftAdd').open&&!wEditShift&&!$('wsD').value)wShiftForm(null)});
$('wJobAdd').addEventListener('toggle',()=>{if($('wJobAdd').open&&!wEditJob&&!$('wjC').children.length)wJobForm(null)});
document.addEventListener('click',e=>{if(e.target.closest('[data-gowork]'))go('work')});
setInterval(()=>{if(S.work?.clock&&$('wClockT'))$('wClockT').textContent=hrsTxt((Date.now()-S.work.clock.at)/36e5)},30000);
wFix();
