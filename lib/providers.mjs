import {PROGRAMS, WSOL, isAddress,parseAccount} from '../public/calc.mjs'
import {localFetch} from './network.mjs'
const key=process.env.COINGECKO_API_KEY
const pro=!!key && process.env.COINGECKO_PLAN==='pro'
const cg='https://'+(pro?'pro-api':'api')+'.coingecko.com/api/v3'
const cgHeaders=key?{[pro?'x-cg-pro-api-key':'x-cg-demo-api-key']:key}:{}
const rpc=process.env.SOLANA_RPC_URL||'https://api.mainnet-beta.solana.com'
const delay=n=>new Promise(r=>setTimeout(r,n))
export class ServiceError extends Error {
  constructor(name,status=503){super(name);this.status=status}
}
async function request(url, opts={}, timeout=6500){
  // Read operations only. One retry on a connection timeout, never on a rate limit.
  const get=()=>localFetch(url,{...opts,redirect:'error',signal:AbortSignal.timeout(timeout)})
  const res=await get().catch(async err=>{
    if(err.name!=='TimeoutError'&&err.name!=='TypeError')throw err
    await delay(350)
    return get()
  })
  if(!res.ok) {
    const data=await res.json().catch(()=>({}))
    const err=new ServiceError(res.status===429?'rate':'provider',res.status)
    err.providerCode=data.errorCode
    throw err
  }
  return res.json()
}
const cache=new Map()
async function cached(name,fn){
  const item=cache.get(name)
  if(item && Date.now()<item.until) return item.task
  const task=fn()
  if(cache.size>=100) cache.delete(cache.keys().next().value)
  cache.set(name,{task,until:Date.now()+45000})
  try{return await task}catch(err){cache.delete(name);throw err}
}
async function accounts(wallet,program){
  const body=JSON.stringify({jsonrpc:'2.0',id:1,method:'getTokenAccountsByOwner',
    params:[wallet,{programId:program},{encoding:'jsonParsed',commitment:'confirmed'}]})
  const d=await request(rpc,{method:'POST',headers:{'content-type':'application/json'},body},7500)
  if(!Array.isArray(d?.result?.value)) throw new ServiceError('rpc')
  return d.result
}
const positive=n=> Number.isFinite(+n)&&+n>0 ? +n : null
async function markets(mints){
  const path='/networks/solana/tokens/multi/'+mints.join(',')
  return cached('gt'+path,async()=>{
    let d
    if(key) d=await request(cg+'/onchain'+path,{headers:cgHeaders}).catch(()=>null)
    if(!d?.data) d=await request('https://api.geckoterminal.com/api/v2'+path)
    if(!Array.isArray(d.data)) throw new ServiceError('markets')
    return d.data.map(t=>t.attributes).filter(t=>t&&mints.includes(t.address))
  })
}
async function prices(ids){
  const path='/simple/price?vs_currencies=usd,eur&include_24hr_vol=true&ids='
  return cached('cg'+ids.join(','),async()=>{
    const fetchIds=list=>request(cg+path+list.join(','),{headers:cgHeaders})
    let data=await fetchIds(ids).catch(()=>null)
    if(!data?.solana?.usd&&ids.length>1) data=await fetchIds(['solana'])
    if(!data?.solana?.usd) throw new ServiceError('prices')
    return data
  })
}
async function poolLookup(mints,pools){
  for(let n=0;n<mints.length;n+=25){
    const part=mints.slice(n,n+25)
    const url='https://api-v3.raydium.io/pools/info/lps?lps='+part.join(',')
    const data=await cached(url,()=>request(url))
    if(!data?.success||!Array.isArray(data.data))throw new Error('pool lookup')
    for(const pool of data.data){
      if(pool?.type==='Standard'&&part.includes(pool.lpMint?.address)&&isAddress(pool.id)
        &&isAddress(pool.mintA?.address)&&isAddress(pool.mintB?.address)){
        pools.set(pool.lpMint.address,pool)
      }
    }
  }
}
export function poolShare(pool,r,market,refs){
  const fraction=Number(r.qty)/Number(pool.lpAmount)
  const valid=fraction>0&&fraction<=1&&Number(pool.lpMint.decimals)===r.decimals
  function side(mint,amount){
    const m=market.get(mint.address)
    const usd=mint.address===WSOL?positive(refs.solana?.usd):
      positive(refs[m?.coingecko_coin_id]?.usd)||positive(m?.price_usd)
    const qty=valid?positive(amount*fraction):null
    return {mint:mint.address,symbol:String(mint.symbol||'?').replace(/[^a-zA-Z0-9._$-]/g,'').slice(0,14),
      qty,usd:qty&&usd?positive(qty*usd):null}
  }
  const a=side(pool.mintA,pool.mintAmountA),b=side(pool.mintB,pool.mintAmountB)
  return {id:pool.id,a,b,usd:a.usd&&b.usd?a.usd+b.usd:null}
}
export async function scan(wallet) {
  if(!isAddress(wallet)) throw new ServiceError('address',400)
  const replies=await Promise.allSettled(PROGRAMS.map(p=>accounts(wallet,p)))
  if(replies.every(x=>x.status==='rejected')) throw new ServiceError(
    replies.some(x=>x.reason?.status===429)?'rate':'rpc')
  const rows=[],warnings=[],slots=[],seen=new Set(),counts=new Map()
  let skipped=0,read=0
  replies.forEach((v,n)=>{
    if(v.status!=='fulfilled'){warnings.push(n?'token22':'legacy');return}
    slots.push(v.value.context?.slot)
    for(const entry of v.value.value){
      read++
      if(rows.length>=1500 || seen.has(entry.pubkey)){skipped++;continue}
      const row=parseAccount(entry,wallet,PROGRAMS[n])
      if(!row){skipped++;continue}
      seen.add(row.key)
      rows.push(row)
      if(row.kind==='token') counts.set(row.mint,1+(counts.get(row.mint)||0))
    }
  })
  if(skipped) warnings.push('partial')
  // Price the fungible set first. Do not query thousands of unsolicited mints.
  const mints=[...counts.keys()]
  if(mints.length>90) warnings.push('cap')
  const market=new Map(), pools=new Map()
  const poolJob=poolLookup(mints.slice(0,90),pools).catch(()=>warnings.push('lpError'))
  for(let n=0;n<Math.min(90,mints.length);n+=30){
    try{
      for(const token of await markets(mints.slice(n,n+30))) market.set(token.address,token)
    }catch{if(!warnings.includes('markets'))warnings.push('markets')}
  }
  await poolJob
  const missing=[...new Set([...pools.values()].flatMap(x=>[x.mintA.address,x.mintB.address])
     .filter(m=>m!==WSOL&&!market.has(m)))].slice(0,30)
  if(missing.length){
    try {for(const token of await markets(missing)) market.set(token.address,token)}
    catch{warnings.push('lpPrice')}
  }
  const ids=[...new Set(['solana',...[...market.values()].map(t=>t.coingecko_coin_id)
      .filter(id=>typeof id==='string'&&/^[a-z0-9._-]{1,90}$/.test(id))])].slice(0,40)
  const refs=await prices(ids).catch(()=>{warnings.push('prices');return {}})
  const sol={usd:positive(refs.solana?.usd),eur:positive(refs.solana?.eur)}
  for(const r of rows){
    if(r.kind!=='token') continue
    const pool=pools.get(r.mint)
    if(pool){
      r.kind='lp'
      r.pool=poolShare(pool,r,market,refs)
      r.market={symbol:r.pool.a.symbol+' / '+r.pool.b.symbol,source:'Raydium'}
      r.paper=r.pool.usd
      continue
    }
    const t=market.get(r.mint), ref=t&&Object.hasOwn(refs,t.coingecko_coin_id)?refs[t.coingecko_coin_id]:null
    if(counts.get(r.mint)>1) r.kind='duplicate'
    if(!t)continue
    const usd=positive(ref?.usd)||positive(t.price_usd)
    r.market={symbol:String(t.symbol||'').replace(/[^a-zA-Z0-9.$_-]/g,'').slice(0,15),
      usd,source:positive(ref?.usd)?'CoinGecko':'GeckoTerminal',
      liquidity:positive(t.total_reserve_in_usd),volume:positive(t.volume_usd?.h24)}
    r.paper=usd?positive(usd*Number(r.qty)):null
  }
  return {wallet,at:Date.now(),slots,read,skipped,sol,warnings,rows}
}
let nextQuote=0
export async function quote(mint,amount){
  if(!isAddress(mint)||mint===WSOL||typeof amount!=='string'||!/^[1-9]\d{0,19}$/.test(amount)
    ||BigInt(amount)>18446744073709551615n) throw new ServiceError('amount',400)
  const now=Date.now()
  if(nextQuote-now>9000) return {error:'rate'}
  const start=Math.max(now,nextQuote)
  const key=process.env.JUPITER_API_KEY
  nextQuote=start+(key?1100:2120)
  if(start>now) await delay(start-now)
  const qs=new URLSearchParams({inputMint:mint,outputMint:WSOL,amount})
  let q
  try{
    // Quote only. No signing address or execute request.
    q=await request('https://api.jup.ag/swap/v2/order?'+qs,{headers:key?{'x-api-key':key}:{}})
  }catch(e){
    if(e.status===429) return {error:'rate'}
    if(['TOKEN_NOT_TRADABLE','COULD_NOT_FIND_ANY_ROUTE','NO_ROUTES_FOUND'].includes(e.providerCode)) return {error:'noroute'}
    return {error:'unavailable'}
  }
  if(q.inputMint!==mint||q.outputMint!==WSOL||q.inAmount!==amount||
     !Number.isSafeInteger(+q.outAmount)||+q.outAmount<=0||!q.routePlan?.length) {
    return {error:q.outAmount==='0'||q.routePlan?.length===0?'noroute':'unavailable'}
  }
  const min=Number(q.otherAmountThreshold)
  return {out:+q.outAmount, min:Number.isSafeInteger(min)&&min>0?Math.min(min,+q.outAmount):+q.outAmount,
    venue:String(q.routePlan[0]?.swapInfo?.label||'Jupiter').slice(0,35),at:Date.now()}
}
