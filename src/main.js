import './style.css';
const root=document.querySelector('#app');
const key='dukacredit-v1';
let db;try{db=JSON.parse(localStorage.getItem(key))||{shop:'Kassanda General Hardware',customers:[],payments:[]}}catch{db={shop:'Kassanda General Hardware',customers:[],payments:[]}}
let filter='All',q='',selected=null,modal='',page='accounts',notice='';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>'UGX '+Number(n||0).toLocaleString('en-UG');
const today=()=>new Date().toLocaleDateString('en-CA');
const date=()=>{let d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const uid=()=>crypto.randomUUID();
const bal=c=>c.credit-c.paid;
const status=c=>bal(c)<=0?'Cleared':c.due<date()?'Overdue':c.due<=days(7)?'Due Soon':'Active';
function days(n){let d=new Date();d.setDate(d.getDate()+n);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
function save(){try{localStorage.setItem(key,JSON.stringify(db));notice='Saved on this device';return true}catch{notice='Unable to save on this device';return false}}
const button=(t,a,cls='')=>'<button type="button" class="'+cls+'" data-a="'+a+'">'+t+'</button>';
const stat=(t,v,s)=>'<article class="stat"><small>'+t+'</small><strong>'+v+'</strong><span>'+s+'</span></article>';
const field=(label,name,type='text',value='',required=true)=>'<label>'+label+'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+(required?'required':'')+' '+(type==='number'?'min="1" step="1"':'')+'></label>';
const badge=c=>'<span class="badge '+status(c).toLowerCase().replace(' ','-')+'">'+status(c)+'</span>';
const current=()=>db.customers.find(c=>c.id===selected);
function render(){
let all=db.customers, active=all.filter(c=>bal(c)>0),over=active.filter(c=>status(c)==='Overdue'),week=new Date();week.setDate(week.getDate()-7);
let collected=db.payments.filter(p=>p.date>=days(-7)).reduce((s,p)=>s+p.amount,0);
let list=all.filter(c=>(filter==='All'||status(c)===filter)&&[c.name,c.phone].join(' ').toLowerCase().includes(q.toLowerCase()));
root.innerHTML='<header class="top"><div><small>DUKA CREDIT · LOCAL STORAGE</small><h1>'+esc(db.shop)+'</h1></div>'+button('Settings','settings','subtle')+'</header><main>'+
'<div class="stats">'+stat('Total owed',money(active.reduce((s,c)=>s+bal(c),0)),active.length+' active accounts')+stat('Overdue balance',money(over.reduce((s,c)=>s+bal(c),0)),over.length+' overdue customers')+stat('Collected this week',money(collected),'Last 7 days')+'</div>'+
'<section class="panel"><div class="sectionhead"><h2>Debtor accounts</h2>'+button('+ Add debtor','new','primary')+'</div><input id="search" placeholder="Search name or phone" value="'+esc(q)+'"><div class="filters">'+['All','Overdue','Due Soon','Cleared','Active'].map(f=>button(f,'filter:'+f,filter===f?'primary':'subtle')).join('')+'</div>'+
(list.length?list.map(c=>'<article class="account"><div class="sectionhead"><strong>'+esc(c.name)+'</strong>'+badge(c)+'</div><small>'+esc(c.phone)+' · Due '+esc(c.due)+'</small><h2>'+money(bal(c))+'</h2><div class="actions">'+button('View statement','view:'+c.id,'subtle')+button('Payment','pay:'+c.id,'primary')+button('Add credit','credit:'+c.id,'subtle')+'</div></article>').join(''):'<p class="empty">No debtor accounts found.</p>')+'</section></main>'+
(notice?'<div class="toast">'+esc(notice)+'</div>':'')+dialog();
}
function dialog(){if(!modal)return '';let c=current(),body='',title='';
if(modal==='new'){title='Add new debtor';body=field('Customer / business name','name')+field('Phone number','phone','tel')+field('Items taken / note','note')+field('Credit amount (UGX)','amount','number')+field('Due date','due','date',days(7))+'<div class="actions">'+[3,7,14,30].map(n=>button('+'+n+' days','due:'+n,'subtle')).join('')+'</div>'}
if(modal==='pay'&&c){title='Record payment';body='<p>'+esc(c.name)+' · Remaining '+money(bal(c))+'</p>'+field('Amount received (UGX)','amount','number')+button('Pay full balance','full','subtle')+'<label>Payment method<select name="method"><option>Cash</option><option>MTN MoMo</option><option>Airtel Money</option></select></label>'+field('Note / reference','note','text','',false)}
if(modal==='credit'&&c){title='Add more credit';body='<p>'+esc(c.name)+'</p>'+field('Additional credit (UGX)','amount','number')+field('Items taken / note','note')+field('Update due date','due','date',c.due,false)}
if(modal==='settings'){title='Shop settings';body=field('Shop name','shop','text',db.shop)+'<p>Records are stored in this browser. Supabase is not connected.</p>'}
if(modal==='view'&&c){title='Statement';body='<h3>'+esc(c.name)+'</h3><p>'+esc(c.phone)+' · Due '+esc(c.due)+'</p><p>Credit: '+money(c.credit)+'<br>Paid: '+money(c.paid)+'<br>Balance: '+money(bal(c))+'</p><h3>History</h3>'+(c.history||[]).map(h=>'<p>'+esc(h.date)+' · '+esc(h.type)+' · '+money(h.amount)+' · '+esc(h.note)+'</p>').join('')+'<div class="actions"><a href="tel:'+encodeURIComponent(c.phone)+'">Call debtor</a>'+button('Copy reminder','remind','subtle')+button('Payment','pay:'+c.id,'primary')+button('Add credit','credit:'+c.id,'subtle')+'</div>'}
return '<div class="overlay"><section class="dialog"><div class="sectionhead"><h2>'+title+'</h2>'+button('×','close','subtle')+'</div>'+(modal==='view'?body:'<form id="editor">'+body+'<button class="primary" type="submit">Save</button></form>')+'</section></div>'}
root.addEventListener('click',async e=>{let b=e.target.closest('[data-a]');if(!b)return;let [a,id]=b.dataset.a.split(':');notice='';
if(a==='filter')filter=id;else if(a==='close')modal='';else if(a==='due'){root.querySelector('[name=due]').value=days(Number(id));return}else if(a==='full'){root.querySelector('[name=amount]').value=bal(current());return}else if(a==='remind'){let c=current();try{await navigator.clipboard.writeText('Hello '+c.name+', your outstanding balance is '+money(bal(c))+'. Thank you.');notice='Reminder copied'}catch{notice='Could not copy reminder'}}else{if(id)selected=id;modal=a}render()});
root.addEventListener('input',e=>{if(e.target.id==='search'){q=e.target.value;let pos=e.target.selectionStart;render();let s=root.querySelector('#search');s.focus();s.setSelectionRange(pos,pos)}});
root.addEventListener('submit',e=>{if(e.target.id!=='editor')return;e.preventDefault();let f=Object.fromEntries(new FormData(e.target)),c=current(),n=Number(f.amount),d=date();if(modal==='new'){if(!n||n<1)return;db.customers.unshift({id:uid(),name:f.name,phone:f.phone,credit:n,paid:0,due:f.due,history:[{date:d,type:'Credit',amount:n,note:f.note}]});filter='All';q=''}
else if(modal==='pay'&&c){if(n<=0||n>bal(c)){alert('Enter an amount within the outstanding balance');return}c.paid+=n;c.history.push({date:d,type:'Payment',amount:n,note:f.method+' '+f.note});db.payments.push({date:d,amount:n,customer:c.id})}
else if(modal==='credit'&&c){if(n<=0)return;c.credit+=n;if(f.due)c.due=f.due;c.history.push({date:d,type:'Credit',amount:n,note:f.note})}
else if(modal==='settings')db.shop=f.shop;
if(save())modal='';render()});
render();