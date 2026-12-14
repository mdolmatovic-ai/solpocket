import {writeFile} from 'node:fs/promises'
import {scan,quote} from '../lib/providers.mjs'
import {SAMPLE,totals} from '../public/calc.mjs'
const report=await scan(SAMPLE)
if(report.warnings.length)throw Error('Incomplete snapshot: '+report.warnings.join(','))
for(const row of report.rows.filter(r=>r.kind==='token'&&r.paper&&r.paper<=25).sort((a,b)=>b.paper-a.paper).slice(0,5)){
  row.quote=await quote(row.mint,row.amount)
  console.log(row.market.symbol,row.paper,row.quote)
  if(['rate','unavailable'].includes(row.quote.error))throw Error('Quote service unavailable')
}
const t=totals(report,5000)
console.log(report.sol,report.slots,report.read,t.counts,t.rent,t.swap)
await writeFile(new URL('../public/example.json',import.meta.url),JSON.stringify(report)+'\n')
