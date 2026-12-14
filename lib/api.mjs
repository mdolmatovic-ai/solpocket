import {scan,quote,ServiceError} from './providers.mjs'
const history=new Map()
export async function api(route, method, content, key='local'){
  const fail=(status,error)=>({status,data:{error}})
  if(method!=='POST')return fail(405,'method')
  if(content.length>450)return fail(413,'size')
  if(!['scan','quote'].includes(route))return fail(404,'route')
  const k=key+route
  if(history.size>=2048) history.clear()
  const now=Date.now()
  const times=(history.get(k)||[]).filter(n=>now-n<60000)
  if(times.length>=(route==='scan'?10:36))return fail(429,'rate')
  times.push(now);history.set(k,times)
  let body
  try{body=JSON.parse(content)}catch{return fail(400,'request')}
  try {
    const data=route==='scan'?await scan(body?.wallet):await quote(body?.mint,body?.amount)
    return {status:200,data}
  } catch(e) {return e instanceof ServiceError?fail(e.status,e.message):fail(503,'unavailable')}
}
