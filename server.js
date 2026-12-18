const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const env=process.env
const types={'html':'text/html','js':'text/javascript','json':'application/json'}
const files=new Set(['index.html','legacy.html','model.js','app.js','data.json'])
const read=()=>JSON.parse(fs.readFileSync(path.join(__dirname,'data.json'),'utf8'))
function summary(d){
 const lines=['ParaTrend • บาท/กก. • ราคาตามวันประกาศ']
 for(const [key,name] of Object.entries({latex:'น้ำยางตลาดกลาง',cup:'ก้อนถ้วยตลาดกลาง',raw:'แผ่นดิบตลาดกลาง',smoke:'รมควันตลาดกลาง',factory:'น้ำยางหน้าโรงงาน'})){
  const [day,v]=Object.entries(d.series[key]).sort().at(-1)
  lines.push(name+' '+v.toFixed(2)+' ('+day+')')
 }
 return lines.concat('RubberTH / TLA','https://paratrend-rubber.onrender.com').join('\n')
}
function matches(a,b){
 if(!a||!b)return false
 const x=Buffer.from(a),y=Buffer.from(b)
 return x.length===y.length&&crypto.timingSafeEqual(x,y)
}
async function line(action,payload){
 const response=await fetch('https://api.line.me/v2/bot/message/'+action,{
  method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+env.LINE_CHANNEL_ACCESS_TOKEN},
  signal:AbortSignal.timeout(10000),body:JSON.stringify(payload)})
 if(!response.ok)throw Error('LINE unavailable')
}
let sent=''
const server=http.createServer(async(req,res)=>{
 const send=(status,obj)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(obj))}
 try{
  const url=new URL(req.url,'http://localhost'),p=url.pathname
  if(p==='/healthz')return send(200,{ok:true})
  if(req.method==='GET'){
   const name=p==='/'?'index.html':p.slice(1)
   if(files.has(name)){
    const buf=fs.readFileSync(path.join(__dirname,name))
    res.writeHead(200,{'Content-Type':types[name.split('.').pop()]+'; charset=utf-8','Cache-Control':'no-cache'})
    return res.end(buf)
   }
   if(p==='/api/rubber/daily'){
    const data=Object.entries(read().series.factory).map(([data_date,day_price])=>({data_date,day_price,product_name:'น้ำยางพาราสด',market_name:'TLA หน้าโรงงาน',province:'',unit:'บาท/กก.'}))
    return send(200,{success:true,data})
   }
   if(p==='/api/rubber/tla'){
    const daily_table=Object.entries(read().series.factory).sort().reverse().map(([data_date,fresh_latex])=>({data_date,fresh_latex,date_th:new Date(data_date).toLocaleDateString('th-TH',{day:'numeric',month:'long',year:'numeric'}),fob_bulk_usd:null}))
    return send(200,{daily_table,latest:daily_table[0]})
   }
   if(p==='/api/rubber/weekly'||p==='/api/rubber/tra')return send(503,{error:'Archive only'})
  }
  if(req.method==='POST'&&p==='/api/line/daily-notify'){
   if(!env.NOTIFY_SECRET||!matches(req.headers.authorization,'Bearer '+env.NOTIFY_SECRET))return send(403,{ok:false})
   if(!env.LINE_CHANNEL_ACCESS_TOKEN||!env.LINE_TARGET_ID)return send(503,{ok:false})
   const today=new Date(Date.now()+25200000).toISOString().slice(0,10)
   if(sent===today)return send(200,{duplicate:true})
   sent=today
   try{await line('push',{to:env.LINE_TARGET_ID,messages:[{type:'text',text:summary(read())}]})}
   catch(e){sent='';throw e}
   return send(200,{ok:true})
  }
  if(req.method==='POST'&&p==='/api/line/webhook'){
   if(!env.LINE_CHANNEL_SECRET||!env.LINE_CHANNEL_ACCESS_TOKEN)return send(503,{ok:false})
   const chunks=[];let size=0
   for await(const buf of req){size+=buf.length;if(size>262144)return send(413,{});chunks.push(buf)}
   const raw=Buffer.concat(chunks)
   if(!matches(crypto.createHmac('sha256',env.LINE_CHANNEL_SECRET).update(raw).digest('base64'),req.headers['x-line-signature']))return send(403,{})
   for(const e of JSON.parse(raw).events)if(e.type==='message'&&e.message?.type==='text'&&e.replyToken)
    await line('reply',{replyToken:e.replyToken,messages:[{type:'text',text:summary(read())}]})
   return send(200,{ok:true})
  }
  send(404,{error:'Not found'})
 }catch(e){send(502,{error:'Data or service unavailable'})}
})
if(require.main===module)server.listen(Number(env.PORT||3000),env.HOST||'0.0.0.0')
module.exports={server,summary}
