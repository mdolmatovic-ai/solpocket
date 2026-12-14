import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {isAddress,totals,parseAccount,classify,units,PROGRAMS,WSOL,SAMPLE} from '../public/calc.mjs'
import {api} from '../lib/api.mjs'
import {scan,poolShare} from '../lib/providers.mjs'
const mint='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
function account(extra={},program=PROGRAMS[0],lamports=2300000){
 const info={owner:SAMPLE,mint,state:'initialized',tokenAmount:{amount:'0',decimals:6},...extra}
 return {pubkey:mint,account:{owner:program,lamports,data:{parsed:{info}}}}
}
const read=(extra={},program=PROGRAMS[0])=>parseAccount(account(extra,program),SAMPLE,program)
test('public keys are exactly 32 decoded bytes',()=>{
 for(const a of [SAMPLE,mint,'1'.repeat(32),WSOL]) assert.ok(isAddress(a))
 for(const a of ['a','1'.repeat(33), 'o'.repeat(44)+'0', 's'.repeat(88), 'not a wallet',null,7])assert.equal(isAddress(a),false)
})
test('unrounded u64 and decimal quantities',()=>{
 assert.equal(units('18446744073709551615',9),'18446744073.709551615')
 assert.equal(units('12',9),'0.000000012')
 assert.equal(units('0',6),'0')
})
test('uses actual lamports and charges one base fee',()=>{
 const r=read()
 assert.equal(classify(r,60).net,2295000)
 assert.equal(classify(r,60,25000).net,2275000)
 assert.equal(read({state:'frozen'}).kind,'empty')
 assert.equal(read({closeAuthority:WSOL}).kind,'authority')
 assert.equal(read({closeAuthority:SAMPLE}).kind,'empty')
 assert.equal(read({mint:WSOL}).kind,'wrapped')
 assert.equal(read({owner:mint}),null)
})
test('Token-2022 withheld amounts and unrecognised extensions stay out',()=>{
 const make=(extension,state)=>read({extensions:[{extension,state}]},PROGRAMS[1]).kind
 assert.equal(make('transferFeeAmount',{withheldAmount:'1'}),'extension')
 assert.equal(make('transferFeeAmount',{withheldAmount:'0'}),'empty')
 assert.equal(make('immutableOwner'),'empty')
 assert.equal(make('confidentialTransferAccount'),'extension')
})
test('no NFTs, delegated or frozen balances in sale estimates',()=>{
 const tokenAmount={amount:'1',decimals:6}
 assert.equal(read({tokenAmount,state:'frozen'}).kind,'frozen')
 assert.equal(read({tokenAmount,delegate:WSOL}).kind,'delegated')
 assert.equal(read({tokenAmount:{amount:'1',decimals:0}}).kind,'collectible')
})
test('route bounds, fee floor and outlier check',()=>{
 const r={kind:'token',paper:10,market:{usd:1},quote:{out:100000000,min:99700000}}
 assert.equal(classify(r,100).net,98995000)
 assert.equal(classify({...r,quote:{...r.quote,min:98000000}},100).net,97995000)
 assert.equal(classify(r,50).reason,'gap')
 assert.equal(classify({...r,paper:30},100).reason,'large')
 assert.equal(classify({...r,quote:{min:30,out:30}},100).reason,'fee')
 for(const error of ['noroute','unavailable','rate'])assert.equal(classify({...r,quote:{error}},100).reason,error)
 assert.equal(classify({...r,quote:null},100).net,0)
})
test('scan validates inputs before contacting providers',async()=>{
 for(const [route,body,status] of [['scan','{}',400],['quote','{"amount":"-1"}',400],['quote','{',400],['bogus','{}',404],['scan','a'.repeat(511),413]]){
  assert.equal((await api(route,'POST',body)).status,status)
 }
})
test('a missing program and a repeated address never overstate deposits',async t=>{
 t.mock.method(globalThis,'fetch',async (u,o)=>{
  if(u.includes('coingecko')) return Response.json({solana:{usd:50,eur:47}})
  if(JSON.parse(o.body).params[1].programId===PROGRAMS[1])return Response.json({error:'overload'},{status:429})
  return Response.json({result:{context:{slot:3},value:[account(),account()]}})
 })
 const r=await scan(SAMPLE)
 assert.deepEqual(r.warnings,['token22','partial'])
 assert.equal(r.rows.length,1);assert.equal(r.skipped,1)
 assert.equal(totals(r,5000).rent,.002295)
})
test('real captured example, selections and subtotal invariants',async ()=>{
 const data=JSON.parse(await readFile(new URL('../public/example.json',import.meta.url)))
 assert.equal(data.wallet,SAMPLE)
 const t=totals(data,5000)
 assert.equal(Object.values(t.counts).reduce((a,b)=>a+b),data.read-data.skipped)
 assert.ok(Math.abs(t.rent+t.swap-t.total)<1e-10)
 assert.equal(totals(data,5000,new Set(data.rows.map(r=>r.key))).total,0)
 assert.ok(totals(data,100000).total<=t.total)
})
test('LP share uses underlying assets and never enters the SOL total',()=>{
 const pool={id:mint,lpAmount:100,lpMint:{decimals:6},mintA:{address:WSOL,symbol:'SOL'},mintB:{address:mint,symbol:'USDC'},mintAmountA:40,mintAmountB:2000}
 const market=new Map([[mint,{coingecko_coin_id:'usd-coin'}]])
 const refs={solana:{usd:50},'usd-coin':{usd:1}}
 const detail=poolShare(pool,{qty:'2.5',decimals:6},market,refs)
 assert.equal(detail.a.qty,1)
 assert.equal(detail.b.qty,50)
 assert.equal(detail.usd,100)
 assert.equal(poolShare(pool,{qty:'2.5',decimals:6},new Map(),refs).usd,null)
 assert.equal(poolShare(pool,{qty:'150',decimals:6},market,refs).usd,null)
 const t=totals({rows:[{kind:'lp',pool:detail}]},5000)
 assert.equal(t.total,0)
 assert.equal(t.counts.lp,1)
})
test('Jupiter response must match both mints and the full raw input',async t=>{
 t.mock.method(globalThis,'fetch',async()=>Response.json({inputMint:mint,outputMint:WSOL,inAmount:'2',outAmount:'125',routePlan:[{}]}))
 const r=await api('quote','POST',JSON.stringify({mint,amount:'1'}))
 assert.equal(r.data.error,'unavailable')
})
