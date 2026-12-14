export const WSOL = 'So11111111111111111111111111111111111111112'
export const NATIVE22 = '9pan9bMn5HatX4EJdBwg9VgCa7Uz5HL8N1m5D3NdXejP'
export const PROGRAMS = ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA','TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb']
export const SAMPLE = '4kg8oh3jdNtn7j2wcS7TrUua31AgbLzDVkBZgTAe44aF'
export const LAMPORTS = 1e9
const base58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
export function isAddress(s) {
  if(typeof s !== 'string'||s.length<32||s.length>44) return false
  let n=0n
  for(const c of s){
    let idx=base58.indexOf(c)
    if(idx<0) return false
    n=n*58n+BigInt(idx)
  }
  return (s.match(/^1*/)[0].length + (n===0n?0:Math.ceil(n.toString(16).length/2)))===32
}
export function units(raw, decimals) {
  if(!decimals) return raw
  const digits=raw.padStart(decimals+1,'0')
  return (digits.slice(0,-decimals)+'.'+digits.slice(-decimals)).replace(/0+$/,'').replace(/\.$/,'')
}
export function parseAccount(x, owner, program) {
  const a=x.account, i=a?.data?.parsed?.info
  const t=i?.tokenAmount, decimals=t?.decimals, amount=t?.amount
  if(!i || a.owner!==program || !PROGRAMS.includes(program) || i.owner!==owner ||
     !isAddress(x.pubkey) || !isAddress(i.mint) || !Number.isSafeInteger(a.lamports) || a.lamports<0 ||
     !Number.isInteger(decimals)||decimals<0||decimals>255||
     typeof amount!=='string'|| !/^\d{1,20}$/.test(amount)) return null
  const extensions=i.extensions??[]
  const row={key:x.pubkey,mint:i.mint,program:program===PROGRAMS[0]?'SPL':'Token-2022',
    decimals,amount,qty:units(amount,decimals),deposit:a.lamports}
  const code=(kind)=>({...row,kind})
  if(!['initialized','frozen'].includes(i.state)) return code('unknown')
  if(i.isNative||[WSOL,NATIVE22].includes(i.mint)) return code('wrapped')
  if(amount==='0'&&i.closeAuthority&&i.closeAuthority!==owner) return code('authority')
  if(!Array.isArray(extensions)||extensions.some(e=>{
    if(e.extension==='immutableOwner') return false
    if(e.extension==='transferFeeAmount') return String(e.state?.withheldAmount)!=='0'
    return true
  })) return code('extension')
  if(amount==='0') return code('empty')
  if(i.state==='frozen')return code('frozen')
  if(i.delegate) return code('delegated')
  if(!decimals) return code('collectible')
  return code('token')
}
export function classify(r, solUsd, fee=5000) {
  if(r.kind==='lp')return {group:'lp',reason:'lp',net:0}
  if(r.kind==='empty')return {group:r.deposit>fee?'rent':'skip',reason:r.deposit>fee?'empty':'fee',net:Math.max(0,r.deposit-fee)}
  if(r.kind!=='token')return {group:'skip',reason:r.kind,net:0}
  const q=r.quote
  const omit=reason=>({group:'skip',reason,net:0})
  if(!q) return omit(!r.market?.usd?'unpriced':r.paper>25?'large':'unchecked')
  if(q.error) return omit(q.error)
  if(!Number.isSafeInteger(q.out)||q.out<=0) return omit('unavailable')
  const floor=Math.min(q.min, Number(BigInt(q.out)*99n/100n))
  const net=floor-fee
  if(net<=0) return omit('fee')
  if(!r.market?.usd||!solUsd||!r.paper) return omit('unpriced')
  if(r.paper>25) return omit('large')
  const ratio=q.out/LAMPORTS*solUsd/r.paper
  if(ratio>1.3||ratio<0.7) return omit('gap')
  return {group:'swap',reason:'quoted',net}
}
export function totals(report, fee, ignored=new Set()){
  const counts={rent:0,swap:0,skip:0,lp:0}
  const sums={rent:0n,swap:0n,lp:0n}
  const rows=report.rows.map(r=>{
    const verdict=classify(r,report.sol?.usd,fee)
    counts[verdict.group]++
    if(verdict.group!=='skip'&&!ignored.has(r.key)) sums[verdict.group]+=BigInt(verdict.net)
    return {...r,...verdict}
  })
  return {rows,counts,rent:Number(sums.rent)/LAMPORTS,swap:Number(sums.swap)/LAMPORTS,
    total:Number(sums.rent+sums.swap)/LAMPORTS}
}
