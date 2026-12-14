import http from 'node:http'
import {readFile,stat} from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const dir=fileURLToPath(new URL('.',import.meta.url))
const envfile=path.join(dir,'.env')
if(await stat(envfile).catch(()=>false))process.loadEnvFile(envfile)
const {api}=await import('./lib/api.mjs')
const types={html:'text/html; charset=utf-8',js:'text/javascript',mjs:'text/javascript',css:'text/css',json:'application/json',svg:'image/svg+xml',woff2:'font/woff2'}
const port=Number(process.env.PORT||4391)
const app=http.createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
  function send(status,data,typ='text/plain'){res.writeHead(status,{'Content-Type':typ});res.end(data)}
  try{
    const uri=req.url.split('?')[0]
    if(uri.startsWith('/api/')){
      if(req.headers['sec-fetch-site']==='cross-site')return send(403,'Forbidden')
      let body=''
      for await(const part of req){body+=part;if(body.length>450)return send(413,'Too long')}
      const {status,data}=await api(uri.slice(5),req.method,body,req.socket.remoteAddress)
      return send(status,JSON.stringify(data),'application/json')
    }
    const file=uri==='/'?'index.html':uri.slice(1)
    if(!/^(?:fonts\/)?[A-Za-z0-9_-]+\.(?:mjs|js|html|css|svg|json|woff2)$/.test(file))return send(404,'Not found')
    send(200,await readFile(path.join(dir,'public',file)),types[file.split('.').pop()])
  }catch{send(404,'Not found')}
})
app.on('error',e=>{console.error(e.code==='EADDRINUSE'?'Port already in use. Set PORT in .env.':'Could not start HTTP server.');process.exitCode=1})
app.listen(port,'127.0.0.1',()=>console.log('SolPocket  http://127.0.0.1:'+port))
