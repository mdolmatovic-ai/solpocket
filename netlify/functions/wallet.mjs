import {api} from '../../lib/api.mjs'
export default async (req,context)=>{
  if(req.headers.get('sec-fetch-site')==='cross-site')return new Response('Forbidden',{status:403})
  if(Number(req.headers.get('content-length'))>450)return new Response('Too long',{status:413})
  const {status,data}=await api(new URL(req.url).pathname.split('/').at(-1),req.method,await req.text(),context.ip)
  return Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
}
export const config={path:'/api/:route'}
