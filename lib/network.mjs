// On Windows a cold dual-stack lookup may outlive the HTTP timeout.
// Use the OS DNS settings. Cache only the public provider names for 60 s.
// Keep the original URL and TLS hostname for certificate verification.
import https from 'node:https'
import dns from 'node:dns/promises'
const hosts=new Set(['api.geckoterminal.com','api.coingecko.com','pro-api.coingecko.com','api.mainnet-beta.solana.com','api.jup.ag','api-v3.raydium.io'])
const resolver=new dns.Resolver({timeout:3000,tries:1})
const records=new Map()
function addresses(hostname) {
  let item=records.get(hostname)
  if(item && Date.now()<item.until)return item.task
  const task=Promise.any([
    resolver.resolve4(hostname).then(arr=>arr.map(address=>({address,family:4}))),
    dns.lookup(hostname,{all:true,order:'ipv4first'})
  ])
  records.set(hostname,{until:Date.now()+60000,task})
  task.catch(()=>records.delete(hostname))
  return task
}
export function localFetch(url,options){
  const u=new URL(url)
  if(process.platform!=='win32'||process.env.NODE_TEST_CONTEXT||!hosts.has(u.hostname)||u.protocol!=='https:')return fetch(url,options)
  return new Promise((resolve,reject)=>{
    const req=https.request(u,{signal:options.signal,method:options.method||'GET',
      headers:{'user-agent':'SolPocket/1.0','accept':'application/json',...options.headers},
      lookup:(host,opt,cb)=>addresses(host).then(arr=>{
        if(opt.all)return cb(null,arr)
        cb(null,arr[0].address,arr[0].family)
      }).catch(e=>cb(e))
    },res=>{
      const chunks=[]
      let size=0
      res.on('data',chunk=>{
        size+=chunk.length
        if(size>24000000)res.destroy(new Error('Large response'))
        else chunks.push(chunk)
      })
      res.on('end',()=>resolve(new Response(size?Buffer.concat(chunks):null,{status:res.statusCode})))
      res.on('error',reject)
    })
    req.on('error',e=>{records.delete(u.hostname);reject(new TypeError(e.code||'connection'))})
    req.end(options.body)
  })
}
