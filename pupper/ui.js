// ===== Tidy layout: fold-away cards and one-tap ＋ add buttons =====
// Nothing is removed: every card can be folded or opened, and each "add" form
// sits behind a round ＋ in its card's header (the ＋ turns into × to close it).
const UIK='paws-ui';let UIS={};try{UIS=JSON.parse(localStorage.getItem(UIK)||'{}')}catch{}
const uiSave=()=>{try{localStorage.setItem(UIK,JSON.stringify(UIS))}catch{}};
const UI_OPEN={'v-quests':3,'v-work':2,'v-money':2,'v-me':3,'v-cal':3,'v-health':2,'v-friends':2};
const ADDRX=/^\s*(＋|\+|add\b|add\s|log\s|new\s)/i;
function uiHeader(c){const kids=[...c.children];for(const k of kids.slice(0,3)){if(/^H[23]$/.test(k.tagName))return k;if(k.classList.contains('row')&&k.querySelector('h2,h3'))return k}return null}
function uiAddDetails(c){return [...c.querySelectorAll('details')].find(d=>{const s=d.querySelector(':scope > summary');return s&&ADDRX.test(s.textContent)&&d.closest('.card')===c})}
function tidyCards(){for(const v of document.querySelectorAll('.view')){const lim=UI_OPEN[v.id];if(lim==null)continue;let n=0;
 for(const c of v.querySelectorAll(':scope > .card')){if(c.dataset.tidy)continue;let h=uiHeader(c);if(!h)continue;c.dataset.tidy='1';n++;
  if(h.tagName!=='DIV'){const r=document.createElement('div');r.className='row';h.replaceWith(r);r.appendChild(h);h.classList.add('grow');h=r}
  h.classList.add('chead');const title=(h.querySelector('h2,h3')||h).textContent.trim().slice(0,32),key=v.id+':'+title;c.dataset.foldKey=key;
  const tools=document.createElement('span');tools.className='ctools';h.appendChild(tools);
  const det=uiAddDetails(c);
  if(det&&!c.hasAttribute('data-noplus')){det.classList.add('addbox');const pl=document.createElement('button');pl.type='button';pl.className='cplus';pl.setAttribute('aria-label','Add');pl.textContent='＋';tools.appendChild(pl);
   const sync=()=>{pl.classList.toggle('x',det.open);pl.textContent=det.open?'×':'＋';pl.setAttribute('aria-label',det.open?'Close':'Add')};
   pl.onclick=e=>{e.stopPropagation();if(c.classList.contains('folded'))uiFold(c,key,false);det.open=!det.open;sync();if(det.open)setTimeout(()=>{const i=det.querySelector('input:not([type=hidden]):not([type=checkbox]),select,textarea');i&&i.focus({preventScroll:true});det.scrollIntoView({behavior:'smooth',block:'nearest'})},60)};
   det.addEventListener('toggle',sync);sync()}
  if(c.querySelectorAll(':scope > *').length>1){const fb=document.createElement('button');fb.type='button';fb.className='cfold';fb.setAttribute('aria-label','Fold or open this card');fb.textContent='⌄';tools.appendChild(fb);
   fb.onclick=e=>{e.stopPropagation();uiFold(c,key,!c.classList.contains('folded'))};
   const want=key in UIS?UIS[key]:n>lim;if(want)uiFold(c,key,true,true)}}}}
function uiFold(c,key,fold,quiet){c.classList.toggle('folded',fold);if(!quiet){UIS[key]=fold;uiSave()}const fb=c.querySelector('.cfold');if(fb)fb.textContent=fold?'›':'⌄'}
// tapping a folded card's title opens it
document.addEventListener('click',e=>{const h=e.target.closest('.card.folded > .chead');if(!h||e.target.closest('button,a,input,select'))return;const c=h.parentElement;uiFold(c,c.dataset.foldKey||((c.closest('.view')?.id||'')+':'+(h.querySelector('h2,h3')||h).textContent.trim().slice(0,32)),false)});
// after an add form is submitted, fold it away again so the list stays the focus
document.addEventListener('submit',e=>{const d=e.target.closest('details.addbox');if(d)setTimeout(()=>{if(!e.defaultPrevented)return;d.open=false},0)},true);
const ti=document.getElementById('taskIn');if(ti){const f=ti.form,up=()=>f.classList.toggle('typing',!!ti.value.trim());ti.addEventListener('input',up);f.addEventListener('submit',()=>setTimeout(up,0))}
tidyCards();setTimeout(tidyCards,800);
