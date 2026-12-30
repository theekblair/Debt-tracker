import './style.css';
import { accountSummary } from './accounting.js';
const app=document.querySelector('#app');
const key='ssemakula-credit-ui-v1';
let data={accounts:[],transactions:[]};
const dbOpen=()=>new Promise((resolve,reject)=>{const q=indexedDB.open('debt-tracker-records',1);q.onupgradeneeded=()=>q.result.createObjectStore('records');q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});
const dbRead=async()=>{const db=await dbOpen();return new Promise((resolve,reject)=>{const t=db.transaction('records','readonly'),q=t.objectStore('records').get(key);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);t.oncomplete=()=>db.close();});};
const dbWrite=async value=>{const db=await dbOpen();return new Promise((resolve,reject)=>{const t=db.transaction('records','readwrite');t.objectStore('records').put(value,key);t.oncomplete=()=>{db.close();resolve(true)};t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error);});};
const valid=v=>v&&Array.isArray(v.accounts)&&Array.isArray(v.transactions);
let ready=false;
async function init(){let local=null,backup=null;try{local=JSON.parse(localStorage.getItem(key))}catch{}try{backup=await dbRead()}catch{};if(valid(local)&&valid(backup))data=(local.savedAt||0)>=(backup.savedAt||0)?local:backup;else if(valid(local))data=local;else if(valid(backup))data=backup;ready=true;render();}
let page='login',pin='',active=null,filter='All',search='',modal='',method='Cash';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>'UGX '+Number(n).toLocaleString('en-US');
const today=()=>new Date().toLocaleDateString('en-CA');
const dateISO=(days=0)=>{let d=new Date();d.setDate(d.getDate()+days);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const fmt=s=>s?new Date(s.length===10?s+'T12:00:00':s).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):'—';
const save=async()=>{data.savedAt=Date.now();let localOK=false,dbOK=false;try{localStorage.setItem(key,JSON.stringify(data));localOK=true}catch{}try{await dbWrite(data);dbOK=true}catch{}if(!localOK&&!dbOK){alert('Unable to save on this device. Enable site storage and try again.');return false}return true};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const tx=a=>data.transactions.filter(t=>t.account===a.id);
const summary=a=>accountSummary(a,data.transactions,dateISO(),dateISO(3));
const badge=s=>`<span class="status ${s.toLowerCase().replace(' ','-')}">${s}</span>`;
const btn=(label,action,extra='')=>`<button type="button" class="primary" data-action="${action}" ${extra}>${label}</button>`;
function render(){
if(page==='login'){app.innerHTML=`<main class="login"><div class="brand"><span class="mark">SH</span> Ssemakula Hardware</div><section class="panel"><p class="eyebrow">CREDIT BOOK</p><h1>Shop login</h1><p>Enter your 4-digit PIN.</p><div class="dots">${[0,1,2,3].map(i=>`<span class="${i<pin.length?'filled':''}"></span>`).join('')}</div><div class="pad">${[1,2,3,4,5,6,7,8,9,'Clear',0,'⌫'].map(n=>`<button data-key="${n}">${n}</button>`).join('')}</div><small>UI demo · PIN 1234</small></section></main>`;return}
let accounts=data.accounts.map(a=>({...a,...summary(a)})), total=accounts.reduce((s,a)=>s+a.balance,0), overdue=accounts.filter(a=>a.status==='Overdue'), week=data.transactions.filter(t=>t.type==='payment'&&t.at.slice(0,10)>=dateISO(-6)).reduce((s,t)=>s+t.amount,0);
let content='';
if(page==='Dashboard'){
let shown=accounts.filter(a=>(filter==='All'||a.status===filter)&&(a.name+' '+a.phone).toLowerCase().includes(search.toLowerCase()));
content=`<div class="eyebrow">SSEMAKULA HARDWARE</div><h1>Credit dashboard</h1><div class="stats"><article><span>Total owed to shop</span><strong>${money(total)}</strong><small>${accounts.filter(a=>a.balance>0).length} active accounts</small></article><article><span>Overdue balance</span><strong>${money(overdue.reduce((s,a)=>s+a.balance,0))}</strong><small>${overdue.length} overdue customers</small></article><article><span>Collected this week</span><strong>${money(week)}</strong><small>Last 7 days</small></article></div><div class="toolbar"><h2>Debtor accounts</h2>${btn('+ Add new debtor','add')}</div><input id="search" placeholder="Search name or phone" value="${esc(search)}"><div class="filters">${['All','Active','Overdue','Due Soon','Cleared'].map(f=>`<button data-filter="${f}" class="${filter===f?'active':''}">${f} ${accounts.filter(a=>f==='All'||a.status===f).length}</button>`).join('')}</div><div id="accountList">${accountList(shown)}</div><section class="panel"><h2>Recent activity</h2>${recentActivity()}</section>`;
}
if(page==='Account'){
let a=data.accounts.find(x=>x.id===active);if(!a){page='Dashboard';return render()}let s=summary(a);
content=`<button data-action="back">← All debtors</button><div class="toolbar"><div><h1>${esc(a.name)}</h1><p>${esc(a.phone)} · Due ${fmt(a.due)}</p></div>${badge(s.status)}</div><section class="panel"><small>Remaining balance</small><h1>${money(s.balance)}</h1><div class="stats"><article><span>Total credit</span><strong>${money(s.credit)}</strong></article><article><span>Total paid</span><strong>${money(s.paid)}</strong></article></div><div class="actions">${s.balance>0?btn('Record payment','pay'):''}${btn('+ Add credit','credit')}<a class="action" href="tel:${esc(a.phone)}">Call debtor</a>${btn('Copy reminder','remind')}</div></section><section class="panel"><h2>Statement & payment history</h2>${history(a)}</section>`;
}
app.innerHTML=`<main><header><div class="brand"><span class="mark">SH</span> Ssemakula Hardware</div><button data-action="lock">Lock</button></header><div class="content">${content}</div><footer>Local UI demo · stored on this device</footer></main>${modal?dialog():''}`;
}
function recentActivity(){return data.transactions.slice().reverse().slice(0,10).map(t=>{let a=data.accounts.find(x=>x.id===t.account);return a?`<div class="line"><span><b>${esc(a.name)}</b><small>${t.type==='credit'?'Credit added':'Payment received'} · ${fmt(t.at)}</small></span><b>${t.type==='credit'?'+':'−'} ${money(t.amount)}</b></div>`:''}).join('')||'<p>No activity yet.</p>'}
function accountList(list){return list.length?list.map(a=>`<button class="account" data-account="${a.id}"><span><b>${esc(a.name)}</b><small>${esc(a.phone)} · Due ${fmt(a.due)}</small>${badge(a.status)}</span><span><b>${money(a.balance)}</b><small>Remaining →</small></span></button>`).join(''):'<section class="panel"><p>No matching debtor accounts. Add a debtor to start.</p></section>'}
function history(a){return tx(a).slice().reverse().map(t=>`<div class="line"><span><b>${t.type==='credit'?'Credit added':'Payment received'}</b><small>${esc(t.note)} · ${fmt(t.at)}</small></span><b>${t.type==='credit'?'+':'−'} ${money(t.amount)}</b></div>`).join('')||'<p>No transactions.</p>'}
function dialog(){let a=data.accounts.find(x=>x.id===active),s=a?summary(a):null;let title=modal==='add'?'Add new debtor':modal==='pay'?'Record payment':'Add more credit';
let fields=modal==='add'?`<label>Customer / business name<input name="name" required></label><label>Phone number<input name="phone" type="tel" required></label><label>Items taken / note<input name="note" required></label><label>Total credit amount (UGX)<input name="amount" type="number" min="1" step="1" required></label>`:modal==='pay'?`<p>${esc(a.name)} · Remaining ${money(s.balance)}</p><label>Amount received (UGX)<input name="amount" type="number" min="1" max="${s.balance}" required></label><button type="button" data-action="full">Pay full balance</button><label>Payment method<select name="method"><option>Cash</option><option>MTN MoMo</option><option>Airtel Money</option></select></label><label>Note / reference (optional)<input name="note"></label>`:`<p>${esc(a.name)}</p><label>Additional credit (UGX)<input name="amount" type="number" min="1" required></label><label>Items taken / note<input name="note" required></label>`;
if(modal!=='pay')fields+=`<label>Due date ${modal==='credit'?'(optional)':''}<input name="due" type="date" value="${modal==='add'?dateISO(7):a.due}" ${modal==='add'?'required':''}></label><div class="filters">${[3,7,14,30].map(n=>`<button type="button" data-days="${n}">+${n} days</button>`).join('')}</div>`;
return `<div class="overlay"><section class="sheet"><div class="toolbar"><h2>${title}</h2><button data-action="close">✕</button></div><form id="entry">${fields}<button class="primary" type="submit">${modal==='add'?'Save debtor account':modal==='pay'?'Confirm payment':'Add to balance'}</button></form></section></div>`}
app.addEventListener('click',async e=>{let b=e.target.closest('button');if(!b)return;
if(b.dataset.key!==undefined){let k=b.dataset.key;if(k==='Clear')pin='';else if(k==='⌫')pin=pin.slice(0,-1);else pin+=k;if(pin.length===4){if(pin==='1234')page='Dashboard';pin=''}render();return}
if(b.dataset.account){active=b.dataset.account;page='Account';render();return}
if(b.dataset.filter){filter=b.dataset.filter;render();return}
if(b.dataset.days){document.querySelector('#entry [name=due]').value=dateISO(Number(b.dataset.days));return}
let action=b.dataset.action;if(action==='full'){document.querySelector('#entry [name=amount]').value=summary(data.accounts.find(a=>a.id===active)).balance;return}
if(action==='remind'){let a=data.accounts.find(x=>x.id===active),s=summary(a);let msg='Hello '+a.name+', this is a reminder from Ssemakula Hardware. Your outstanding balance is '+money(s.balance)+', due '+fmt(a.due)+'. Thank you.';try{await navigator.clipboard.writeText(msg);alert('Reminder copied')}catch{prompt('Copy reminder:',msg)}return}
if(action==='lock'){page='login';pin='';modal=''}else if(action==='back'){page='Dashboard';active=null}else if(action==='close')modal='';else if(['add','pay','credit'].includes(action))modal=action;render()});
app.addEventListener('input',e=>{if(e.target.id==='search'){search=e.target.value;let list=data.accounts.map(a=>({...a,...summary(a)})).filter(a=>(filter==='All'||a.status===filter)&&(a.name+' '+a.phone).toLowerCase().includes(search.toLowerCase()));document.querySelector('#accountList').innerHTML=accountList(list)}});
app.addEventListener('submit',async e=>{if(e.target.id!=='entry')return;e.preventDefault();let previous=JSON.stringify(data),previousActive=active,previousPage=page;let f=new FormData(e.target),amount=Number(f.get('amount')),a=data.accounts.find(x=>x.id===active),at=new Date().toISOString();if(!Number.isSafeInteger(amount)||amount<=0){alert('Enter a positive whole amount in UGX.');return;}
if(modal==='add'){a={id:uid(),name:f.get('name').trim(),phone:f.get('phone').trim(),due:f.get('due')};if(!a.name||!a.phone||!f.get('note').trim()){alert('Complete all required fields.');return;}data.accounts.unshift(a);data.transactions.push({id:uid(),account:a.id,type:'credit',amount,note:f.get('note'),at});active=a.id;page='Account'}
else if(modal==='pay'&&a){if(amount>summary(a).balance)return;data.transactions.push({id:uid(),account:a.id,type:'payment',amount,method:f.get('method'),note:[f.get('method'),f.get('note')].filter(Boolean).join(' · '),at})}
else if(modal==='credit'&&a){if(!f.get('note').trim())return;data.transactions.push({id:uid(),account:a.id,type:'credit',amount,note:f.get('note'),at});if(f.get('due'))a.due=f.get('due')}
if(!await save()){data=JSON.parse(previous);active=previousActive;page=previousPage;return}modal='';render()});
init();