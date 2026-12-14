import {SAMPLE,isAddress,totals,LAMPORTS} from './calc.mjs'
import {copy} from './lang.mjs'
const $=q=>document.querySelector(q)
const tr=k=>copy[k]?.[lang==='ru'?1:0]||k
let lang=navigator.language.startsWith('ru')?'ru':'en', currency='USD', fee=5000, report, example=false, busy=false, action=0, controller, view='all', ignored=new Set(), limit=14, search=''
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const abbrev=(x,n=5)=>x.slice(0,n)+'…'+x.slice(-4)
const paths={
 arrow:'M4 12h16m-6-6 6 6-6 6', right:'m9 6 6 6-6 6',wallet:'M20 8H5a2 2 0 0 1 0-4h13v4M3 6v12a2 2 0 0 0 2 2h15V8m0 4h-5v4h5', shield:'M12 2 3 6v5q1 7 9 11 8-4 9-11V6Z M8 12l3 3 5-6', question:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4 3l-1 1v1m0 3v.1', spark:'M10 3Q10 12 2 12q8 0 8 9 0-9 8-9-8 0-8-9ZM19 2v6m-3-3h6',
 down:'M12 2v14m-6-6 6 6 6-6M3 16v5h18v-5',refresh:'M21 5v6h-6M3 19v-6h6M4 9a8.5 8.5 0 0 1 16-1l1 3M3 13l1 3a8.5 8.5 0 0 0 16-1',swap:'M3 8h17l-5-5m6 13H4l5 5',skip:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M8 12h8',rent:'M4 8h16l-8-5-8 5Zm2 3v6m6-6v6m6-6v6M3 20h18',calc:'M3 7h3m4 0h11M3 17h10m4 0h4M7 4h3v6H7zm6 10h3v6h-3z',ext:'M6 18 18 6M7 6h11v11',cross:'m5 5 14 14m0-14L5 19'}
paths.lp=paths.wallet
const ic=k=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>'
document.querySelectorAll('i[data-icon]').forEach(x=>x.innerHTML=ic(x.dataset.icon))
const price=()=>report.sol[currency.toLowerCase()]
function money(x,small=false){
 if(!Number.isFinite(x))return '—'
 if(x>0&&x<.01&&!small)return currency==='USD'?'<$0.01':'<€0.01'
 return new Intl.NumberFormat('en-US',{style:'currency',currency,maximumFractionDigits:small&&x<.01?8:2}).format(x)
}
const fromSol=x=>price()?money(x*price()):'—'
const fiat=x=>x&&price()&&report.sol.usd?money(x*price()/report.sol.usd,true):'—'
const sol=x=>Number(x.toFixed(9)).toLocaleString('en-US',{maximumFractionDigits:9})+' SOL'
const date=x=>new Date(x).toLocaleString(lang==='en'?'en-GB':'ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
const url=(base,label)=>'<a href="'+esc(base)+'" target="_blank" rel="noopener noreferrer">'+label+'</a>'
const scanUrl=(k,label)=>url('https://solscan.io/account/'+k,label)
const source=()=>url('https://www.coingecko.com/en/api',tr('provided'))
const groupIcon=g=>'<span class="round '+g+'">'+ic(g)+'</span>'
function translate(){
 document.documentElement.lang=lang
 document.querySelectorAll('[data-i]').forEach(x=>x.textContent=tr(x.dataset.i))
 $('#address').placeholder=tr('hint'); $('#address').ariaLabel=tr('hint')
 $('#language').textContent=lang==='en'?'RU':'EN'
 $('#currency').textContent=currency
 if(report) render()
}
function tag(key,x){return '<div class="detail"><span>'+tr(key)+'</span><b>'+x+'</b></div>'}
function modal(markup){
 $('#dialogbody').innerHTML=markup
 if(!$('#dialog').open)$('#dialog').showModal()
}
function textModal(isCalc){
 const items=isCalc?['math1','math2','math3','lpDesc']:['how1','how2','how3','how4']
 modal('<h2>'+tr(isCalc?'math':'how')+'</h2>'+items.map((k,i)=>'<p class="step"><b>'+(i+1)+'</b><span>'+tr(k)+'</span></p>').join('')+
 (isCalc?tag('cost',sol(fee/LAMPORTS)):url('https://solana.com/developers/cookbook/tokens/get-all-token-accounts','Solana Cookbook ↗'))+'<div class="credit">'+source()+'</div>')
}
const getTotals=()=>totals(report,fee,ignored)
function inspect(key){
 const r=getTotals().rows.find(x=>x.key===key)
 if(!r)return
 let parts=[tag('tokenAccount',scanUrl(r.key,abbrev(r.key,9)+' ↗')),tag('mint',url('https://solscan.io/token/'+r.mint,abbrev(r.mint,9)+' ↗')),tag('balance',esc(r.qty)),tag('deposit',sol(r.deposit/LAMPORTS))]
 if(r.pool){
  parts.push(tag('pool',scanUrl(r.pool.id,abbrev(r.pool.id,8)+' ↗')))
  for(const s of [r.pool.a,r.pool.b]){
   const u=s.qty?Number(s.qty.toPrecision(7)).toString():'—'
   parts.push('<div class="detail"><span>'+url('https://solscan.io/token/'+s.mint,esc(s.symbol)+' ↗')+'</span><b>'+u+' · '+fiat(s.usd)+'</b></div>')
  }
  parts.push(tag('price',fiat(r.paper)))
 }else if(r.market){
  parts.push(tag('price',fiat(r.paper)),tag('liquidity',fiat(r.market.liquidity)),tag('volume',fiat(r.market.volume)))
 }
 if(r.quote?.out)parts.push(tag('venue',esc(r.quote.venue)),tag('out',sol(r.quote.out/LAMPORTS)),tag('time',date(r.quote.at)))
 if(['rent','swap'].includes(r.group))parts.push(tag('cost',sol(fee/LAMPORTS)),tag('net',sol(r.net/LAMPORTS)))
 const check=!example&&!busy&&r.kind==='token'&&r.paper&&r.paper<=25
 modal('<div class="headrow">'+groupIcon(r.group)+'<h2>'+esc(r.market?.symbol||tr(r.kind==='empty'?'empty':'token'))+'</h2></div><p class="reason">'+tr(r.reason)+'</p>'+parts.join('')+
  '<p class="footnote">'+tr(r.pool?'lpDesc':r.kind==='empty'?'review':'swapreview')+'</p>'+
  (check?'<button class="primary" id="recheck">'+tr(r.quote?'retry':'check')+'</button>':'')+
  '<div class="credit">'+source()+' · '+esc(r.market?.source||'Solana')+'</div>')
 if(check) $('#recheck').onclick=async()=>{
  const btn=$('#recheck');btn.disabled=true;btn.textContent=tr('waiting')
  const id=action
  const row=report.rows.find(x=>x.key===key)
  const q=await getQuote(row)
  if(id!==action)return
  row.quote=q
  render()
  if($('#dialog').open&&btn.isConnected)inspect(key)
 }
}
const rank={swap:0,rent:1,skip:2}
function rowsHTML(){
 const rows=getTotals().rows.filter(r=>view==='all'?['swap','rent'].includes(r.group):view===r.group)
  .filter(r=>[r.mint,r.key,r.market?.symbol||'',r.program].some(s=>s.toLowerCase().includes(search.toLowerCase())))
  .sort((a,b)=>rank[a.group]-rank[b.group]||b.net-a.net||Number(!!b.quote)-Number(!!a.quote)||(b.paper||0)-(a.paper||0))
 if(!rows.length)return '<p class="none">'+tr(report.read?'none':'noitems')+'</p>'
 const skip=view==='skip'||view==='lp'
 return '<div class="grid labels"><span>'+tr('asset')+'</span><span>'+tr('balance')+'</span><span>'+tr(view==='lp'?'lpBoth':skip?'why':'type')+'</span><span>'+tr(skip?'price':'value')+'</span></div>'+
 rows.slice(0,limit).map(r=>{
  const isRent=r.kind==='empty',symbol=esc(r.market?.symbol||'')
  const name=symbol|| (isRent?tr('empty'):abbrev(r.mint))
  const badge=isRent?ic('rent'):symbol?symbol.slice(0,2).toUpperCase():ic('wallet')
  const chosen=!ignored.has(r.key)
  return '<div class="line '+(!chosen?'muted':'')+'">'+
   (!skip?'<input type="checkbox" aria-label="'+tr('total')+' '+abbrev(r.key)+'" data-pick="'+r.key+'" '+(chosen?'checked':'')+'>':'')+
   '<button class="grid '+(skip?'skipped':'')+'" data-key="'+r.key+'"><span class="asset"><span class="coin c'+(isRent?0:1+r.mint.charCodeAt(3)%4)+'">'+badge+'</span><span><b>'+name+'</b><small>'+r.program+' · '+abbrev(r.key)+'</small></span></span>'+
   '<span class="qty">'+(isRent?sol(r.deposit/LAMPORTS):esc(r.qty))+'</span><span class="kind"><span class="tokenlabel '+r.group+'">'+esc(r.pool?'Raydium LP':skip?tr(r.reason):isRent?tr('renttip'):r.quote.venue)+'</span></span>'+
   '<span class="money"><b>'+(skip?fiat(r.paper):fromSol(r.net/LAMPORTS))+'</b><small>'+(skip?'':sol(r.net/LAMPORTS))+'</small></span>'+ic('right')+'</button></div>'
 }).join('')+(rows.length>limit?'<button id="more" class="pill">'+tr('more')+' ('+(rows.length-limit)+')</button>':'')
}
function render(){
 const {total,rows,counts,rent,swap}=getTotals()
 const card=(g,value)=>'<button data-group="'+g+'" class="tile '+(view===g?'active':'')+'">'+groupIcon(g)+'<span><small>'+tr(g)+'</small><b>'+(value==null?counts[g]:fromSol(value))+'</b><small>'+(value==null?tr('skiptip'):sol(value))+'</small></span></button>'
 const lpRows=rows.filter(r=>r.pool&&r.pool.usd)
 const lpSum=lpRows.reduce((n,r)=>n+r.pool.usd,0)
 const poolBar=counts.lp?'<button class="pool-summary" data-group="lp"><span><b>'+tr('lp')+' · '+counts.lp+' &nbsp; '+(lpRows.length?'≈ '+fiat(lpSum):'')+(lpRows.length!==counts.lp?' ('+lpRows.length+'/'+counts.lp+')':'')+'</b><small>'+tr('lpHelp')+'</small></span><strong>'+tr('lpView')+ic('arrow')+'</strong></button>':''
 const wallet=report.wallet
 const c={all:counts.rent+counts.swap,...counts}
 const notices=report.warnings.map(tr)
 if(!example&&Date.now()-report.at>120000)notices.push(tr('old'))
 $('#report').hidden=false
 $('#report').innerHTML='<div class="topline"><div class="idline"><span class="flag '+(example?'':'real')+'">'+tr(example?'sample':'live')+'</span>'+scanUrl(wallet,abbrev(wallet,6)+ic('ext'))+'<span>'+date(report.at)+'</span></div><div class="actions"><button id="refresh" '+(busy?'disabled':'')+'>'+ic('refresh')+tr('refresh')+'</button><button id="export" '+(busy?'disabled':'')+'>'+ic('down')+tr('export')+'</button></div></div>'+
  (notices.length?'<div class="warning">'+notices.join(' ')+'</div>':'')+
  '<div class="cards"><div class="hero-total"><small>'+tr('estimated')+'</small><b>'+(price()?fromSol(total):sol(total))+'</b><small>'+sol(total)+'</small></div>'+card('rent',rent)+card('swap',swap)+card('skip',null)+'</div>'+
  '<div class="meta"><span>'+report.read+' '+tr('accounts')+' · '+(price()?'SOL '+money(price())+' · ':'')+source()+'</span><button id="math">'+ic('calc')+tr('math')+'</button></div>'+
  poolBar+'<div class="panel"><div class="filter"><div class="tabs">'+['all','rent','swap',...(counts.lp?['lp']:[]),'skip'].map(k=>'<button class="'+(view===k?'active':'')+'" data-group="'+k+'">'+tr(k)+' <b>'+c[k]+'</b></button>').join('')+'</div>'+
  '<select id="fee" aria-label="'+tr('cost')+'">'+[5000,25000,100000].map((n,i)=>'<option value="'+n+'" '+(n===fee?'selected':'')+'>'+tr(['base','normal','high'][i])+' · '+n.toLocaleString('en-US')+' lamports</option>').join('')+'</select></div>'+
  (view==='lp'?'<p class="lp-info">'+tr('lpDesc')+'</p>':'')+
  (view==='skip'?'<div class="excluded"><span>'+tr('skiphelp')+'</span><input id="filter" type="search" value="'+esc(search)+'" placeholder="'+tr('search')+'"></div>':'')+
  '<div id="rows">'+rowsHTML()+'</div></div>'+
  '<p class="disclaimer">'+(example?tr('sampleinfo')+' · ':'')+tr('safety')+' '+(report.slots.length?'Slot '+report.slots.join(' / '):'')+'</p>'
}
function csv(){
 const {rows}=getTotals()
 const data=[['Account','Mint','Token','Balance','Reason','Market USD','Quoted lamports','Selected net lamports','Fee budget lamports','Snapshot UTC','Data by Coingecko API'],
 ...rows.map(r=>[r.key,r.mint,r.market?.symbol,r.qty,r.pool?'Raydium LP':tr(r.reason),r.paper,r.quote?.out,ignored.has(r.key)?0:r.net,fee,new Date(report.at).toISOString(),'https://www.coingecko.com/en/api'])]
 const cell=v=>'"'+String(v??'').replace(/^[=+@\-]/,"'$&").replaceAll('"','""')+'"'
 const url=URL.createObjectURL(new Blob(['\ufeff'+data.map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
 const a=document.createElement('a');a.href=url;a.download='solpocket-'+report.wallet.slice(0,7)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)
}
async function post(route,body,signal){
 const res=await fetch('/api/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal})
 const answer=await res.json()
 if(!res.ok)throw Error(answer.error||'unavailable')
 return answer
}
async function getQuote(row,signal){
 try{return await post('quote',{mint:row.mint,amount:row.amount},signal)}
 catch(e){return {error:e.message==='rate'?'rate':'unavailable'}}
}
function error(msg){
 $('#error').hidden=!msg
 $('#error').textContent=msg
}
function progress(msg){
 $('#progress').hidden=!msg
 $('#progress').innerHTML=msg?'<span class="spin"></span>'+esc(msg)+'<button id="stop">'+tr('stop')+'</button>':''
}
function stop(){
 controller?.abort();action++;busy=false;progress('')
 $('#go').disabled=$('#sample').disabled=false
 if(report)render()
}
async function run(address){
 if(!isAddress(address)){error(tr('address'));return}
 stop();error('')
 const id=action, ctrl=controller=new AbortController()
 busy=true;$('#go').disabled=$('#sample').disabled=true
 if($('#refresh')) $('#refresh').disabled=true
 progress(tr('loading'))
 try{
  const fresh=await post('scan',{wallet:address},ctrl.signal)
  if(id!==action)return
  report=fresh;ignored.clear();view='all';limit=14;search='';example=false
  document.body.classList.add('result')
  render()
  const check=report.rows.filter(x=>x.kind==='token'&&x.paper&&x.paper<=25).sort((a,b)=>b.paper-a.paper).slice(0,5)
  for(const [i,row] of check.entries()){
    if(id!==action)return
    progress(tr('checking')+' · '+(i+1)+' / '+check.length)
    const q=await getQuote(row,ctrl.signal)
    if(id!==action)return
    row.quote=q;render()
    if(q.error==='rate') break
    if(i<check.length-1) await new Promise(resolve=>setTimeout(resolve,2100))
  }
 }catch(e){if(id===action)error((copy[e.message]?tr(e.message):tr('offline'))+(report?' '+tr('stale'):''))}
 finally{if(id===action)stop()}
}
$('#search').onsubmit=e=>{e.preventDefault();if(!busy)run($('#address').value.trim())}
$('#address').oninput=()=>error('')
$('#sample').onclick=()=>{$('#address').value=SAMPLE;run(SAMPLE)}
$('#about').onclick=()=>textModal(false)
$('#dialog').onclick=e=>{if(e.target===$('#dialog'))$('#dialog').close()}
$('#currency').onclick=()=>{currency=currency==='USD'?'EUR':'USD';translate()}
$('#language').onclick=()=>{lang=lang==='en'?'ru':'en';error('');translate()}
$('#progress').onclick=e=>{if(e.target.closest('#stop'))stop()}
$('#report').onclick=e=>{
 const b=e.target.closest('button')
 if(!b)return
 if(b.dataset.group){const poolBar=b.classList.contains('pool-summary');view=b.dataset.group;limit=14;search='';render();if(poolBar) $('.panel').scrollIntoView({block:'nearest',behavior:'smooth'})}
 else if(b.dataset.key)inspect(b.dataset.key)
 else if(b.id==='math')textModal(true)
 else if(b.id==='refresh'){$('#address').value=report.wallet;run(report.wallet)}
 else if(b.id==='export')csv()
 else if(b.id==='more'){limit+=30;render()}
}
$('#report').onchange=e=>{
 const x=e.target
 if(x.id==='fee'){fee=+x.value;render()}
 if(x.dataset.pick){ignored[x.checked?'delete':'add'](x.dataset.pick);render();$('[data-pick="'+x.dataset.pick+'"]')?.focus({preventScroll:true})}
}
$('#report').oninput=e=>{
 if(e.target.id==='filter'){search=e.target.value;limit=14;$('#rows').innerHTML=rowsHTML()}
}
translate()
fetch('/example.json').then(r=>r.json()).then(data=>{if(!action&&!report){report=data;example=true;render()}}).catch(()=>{})
setInterval(()=>{if(report&&!example&&!busy&&Date.now()-report.at>120000&&!$('#filter:focus')&&!$('.warning'))render()},20000)
