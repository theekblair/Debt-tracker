import './style.css';
const root=document.querySelector('#app');
const key='dukacredit-v1';
const url='https://xzxkxcwxynpftbovcvsf.supabase.co';
const apiKey='sb_publishable_HKyHVXEXJfdJ10OPUMN93w_k6CqjNRJ';
let ready=false,busy=false;
async function request(path,method='GET',body){
 const res=await fetch(url+path,{method,headers:{apikey:apiKey,Authorization:'Bearer '+apiKey,'Content-Type':'application/json',Prefer:'return=representation'},...(body?{body:JSON.stringify(body)}:{})});
 const data=await res.json().catch(()=>null);if(!res.ok)throw Error(data?.message||data?.details||'Request failed');return data;
}
async function load(){
 const paths=['/customers?select=*&order=created_at.desc','/debts?select=*&order=created_at.asc','/repayments?select=*&order=created_at.asc','/settings?select=*&id=eq.1'];
 const [cs,ds,ps,prefs]=await Promise.all(paths.map(p=>request('/rest/v1'+p)));
 db={shop:prefs[0]?.business_name||'Debt Tracker',customers:[],payments:[]};
 for(const c of cs){const debts=ds.filter(d=>d.customer_id===c.id),ids=debts.map(d=>d.id),payments=ps.filter(p=>ids.includes(p.debt_id));
 const history=[...debts.map(d=>({date:d.created_at.slice(0,10),type:'Credit',amount:Number(d.amount),note:d.description||''})),...payments.map(p=>({date:p.created_at.slice(0,10),type:'Payment',amount:Number(p.amount),note:(p.method||'')+' '+(p.note||'')}))].sort((x,y)=>x.date.localeCompare(y.date));
 db.customers.push({id:c.id,name:c.name,phone:c.phone||'',credit:debts.reduce((v,d)=>v+Number(d.amount),0),paid:payments.reduce((v,p)=>v+Number(p.amount),0),due:debts.map(d=>d.due_date).filter(Boolean).sort()[0]||date(),history,debts,payments});
 db.payments.push(...payments.map(p=>({date:p.created_at.slice(0,10),amount:Number(p.amount),customer:c.id})));
 }
}
async function init(){try{await load()}catch(e){notice='Could not load cloud records: '+e.message}ready=true;render()}
async function persist(f){
 const c=current(),n=Number(f.amount);
 if(modal==='new'){const id=uid();await request('/rest/v1/customers','POST',{id,name:f.name,phone:f.phone});await request('/rest/v1/debts','POST',{customer_id:id,amount:n,description:f.note,due_date:f.due})}
 else if(modal==='credit')await request('/rest/v1/debts','POST',{customer_id:c.id,amount:n,description:f.note,due_date:f.due||c.due});
 else if(modal==='pay'){let left=n;for(const d of c.debts){const paid=c.payments.filter(p=>p.debt_id===d.id).reduce((v,p)=>v+Number(p.amount),0),part=Math.min(left,Number(d.amount)-paid);if(part>0){await request('/rest/v1/repayments','POST',{debt_id:d.id,amount:part,method:f.method,note:f.note});left-=part}if(left<=0)break}}
 else if(modal==='settings')await request('/rest/v1/settings?id=eq.1','PATCH',{business_name:f.shop});
 await load();
}
const button=(t,a,cls='')=>'<button type="button" class="'+cls+'" data-a="'+a+'">'+t+'</button>';
const stat=(t,v,s)=>'<article class="stat"><small>'+t+'</small><strong>'+v+'</strong><span>'+s+'</span></article>';
const field=(label,name,type='text',value='',required=true)=>'<label>'+label+'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+(required?'required':'')+' '+(type==='number'?'min="1" step="1"':'')+'></label>';
const badge=c=>'<span class="badge '+status(c).toLowerCase().replace(' ','-')+'">'+status(c)+'</span>';
const current=()=>db.customers.find(c=>c.id===selected);
function render(){
if(!ready){root.innerHTML='<p>Loading…</p>';return}
let all=db.customers, active=all.filter(c=>bal(c)>0),over=active.filter(c=>status(c)==='Overdue'),week=new Date();week.setDate(week.getDate()-7);
let collected=db.payments.filter(p=>p.date>=days(-7)).reduce((s,p)=>s+p.amount,0);
let list=all.filter(c=>(filter==='All'||status(c)===filter)&&[c.name,c.phone].join(' ').toLowerCase().includes(q.toLowerCase()));
root.innerHTML='<header class="top"><div><small>DUKA CREDIT · OPEN ACCESS</small><h1>'+esc(db.shop)+'</h1></div>'+button('Settings','settings','subtle')+'</header><main>'+
'<div class="stats">'+stat('Total owed',money(active.reduce((s,c)=>s+bal(c),0)),active.length+' active accounts')+stat('Overdue balance',money(over.reduce((s,c)=>s+bal(c),0)),over.length+' overdue customers')+stat('Collected this week',money(collected),'Last 7 days')+'</div>'+
'<section class="panel"><div class="sectionhead"><h2>Debtor accounts</h2>'+button('+ Add debtor','new','primary')+'</div><input id="search" placeholder="Search name or phone" value="'+esc(q)+'"><div class="filters">'+['All','Overdue','Due Soon','Cleared','Active'].map(f=>button(f,'filter:'+f,filter===f?'primary':'subtle')).join('')+'</div>'+
(list.length?list.map(c=>'<article class="account"><div class="sectionhead"><strong>'+esc(c.name)+'</strong>'+badge(c)+'</div><small>'+esc(c.phone)+' · Due '+esc(c.due)+'</small><h2>'+money(bal(c))+'</h2><div class="actions">'+button('View statement','view:'+c.id,'subtle')+button('Payment','pay:'+c.id,'primary')+button('Add credit','credit:'+c.id,'subtle')+'</div></article>').join(''):'<p class="empty">No debtor accounts found.</p>')+'</section></main>'+
(notice?'<div class="toast">'+esc(notice)+'</div>':'')+dialog();
}
function dialog(){if(!modal)return '';let c=current(),body='',title='';
if(modal==='new'){title='Add new debtor';body=field('Customer / business name','name')+field('Phone number','phone','tel')+field('Items taken / note','note')+field('Credit amount (UGX)','amount','number')+field('Due date','due','date',days(7))+'<div class="actions">'+[3,7,14,30].map(n=>button('+'+n+' days','due:'+n,'subtle')).join('')+'</div>'}
if(modal==='pay'&&c){title='Record payment';body='<p>'+esc(c.name)+' · Remaining '+money(bal(c))+'</p>'+field('Amount received (UGX)','amount','number')+button('Pay full balance','full','subtle')+'<label>Payment method<select name="method"><option>Cash</option><option>MTN MoMo</option><option>Airtel Money</option></select></label>'+field('Note / reference','note','text','',false)}
if(modal==='credit'&&c){title='Add more credit';body='<p>'+esc(c.name)+'</p>'+field('Additional credit (UGX)','amount','number')+field('Items taken / note','note')+field('Update due date','due','date',c.due,false)}
if(modal==='settings'){title='Shop settings';body=field('Shop name','shop','text',db.shop)+'<p>Records are stored in Supabase for your signed-in account.</p>'}
if(modal==='view'&&c){title='Statement';body='<h3>'+esc(c.name)+'</h3><p>'+esc(c.phone)+' · Due '+esc(c.due)+'</p><p>Credit: '+money(c.credit)+'<br>Paid: '+money(c.paid)+'<br>Balance: '+money(bal(c))+'</p><h3>History</h3>'+(c.history||[]).map(h=>'<p>'+esc(h.date)+' · '+esc(h.type)+' · '+money(h.amount)+' · '+esc(h.note)+'</p>').join('')+'<div class="actions"><a href="tel:'+encodeURIComponent(c.phone)+'">Call debtor</a>'+button('Copy reminder','remind','subtle')+button('Payment','pay:'+c.id,'primary')+button('Add credit','credit:'+c.id,'subtle')+'</div>'}
return '<div class="overlay"><section class="dialog"><div class="sectionhead"><h2>'+title+'</h2>'+button('×','close','subtle')+'</div>'+(modal==='view'?body:'<form id="editor">'+body+'<button class="primary" type="submit">Save</button></form>')+'</section></div>'}
root.addEventListener('click',async e=>{let b=e.target.closest('[data-a]');if(!b)return;let [a,id]=b.dataset.a.split(':');notice='';
if(a==='filter')filter=id;else if(a==='close')modal='';else if(a==='due'){root.querySelector('[name=due]').value=days(Number(id));return}else if(a==='full'){root.querySelector('[name=amount]').value=bal(current());return}else if(a==='remind'){let c=current();try{await navigator.clipboard.writeText('Hello '+c.name+', your outstanding balance is '+money(bal(c))+'. Thank you.');notice='Reminder copied'}catch{notice='Could not copy reminder'}}else{if(id)selected=id;modal=a}render()});
root.addEventListener('input',e=>{if(e.target.id==='search'){q=e.target.value;let pos=e.target.selectionStart;render();let s=root.querySelector('#search');s.focus();s.setSelectionRange(pos,pos)}});
root.addEventListener('submit',async e=>{
 e.preventDefault();if(busy)return;const f=Object.fromEntries(new FormData(e.target));if(e.target.id!=='editor')return;
 const n=Number(f.amount),c=current();if(modal==='pay'&&(n<=0||n>bal(c))){alert('Enter an amount within the outstanding balance');return}
 busy=true;try{const wasNew=modal==='new';await persist(f);modal='';notice='Saved to cloud';if(wasNew){filter='All';q=''}}catch(err){notice='Save failed: '+err.message;alert(notice)}finally{busy=false;render()}
});
init();
