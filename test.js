const assert=require('node:assert/strict')
const {server,summary}=require('./server')
const predict=require('./model'),data=require('./data.json')
for(const [k,v] of Object.entries(data.series)){
 const rows=Object.entries(v).sort()
 assert(rows.every(([d,p])=>Number.isFinite(Date.parse(d))&&Number.isFinite(p)&&p>0))
 for(const h of [7,15,30]){
  const x=predict(rows,h)
  if(!x){console.log(k,h,'insufficient');continue}
  assert(x.n>=10&&x.mae>=0&&x.baseline>=0&&x.value>0)
  assert.equal(Date.parse(x.date)-Date.parse(rows.at(-1)[0]),h*86400000)
  console.log(k,h,x.n,x.mae.toFixed(2),x.baseline.toFixed(2))
 }
}
assert.equal(predict([],7),null)
const flat=Array.from({length:160},(_,i)=>[new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10),75])
assert.equal(predict(flat,30).value,75)
assert(summary(data).includes(Object.keys(data.series.cup).sort().at(-1)))
server.listen(0,'127.0.0.1',async()=>{
 try{
  for(const [path,status] of [['/',200],['/data.json',200],['/server.js',404],['/api/line/daily-notify',404],['/api/rubber/tla',200],['/api/rubber/daily',200]]){
   const r=await fetch('http://127.0.0.1:'+server.address().port+path)
   assert.equal(r.status,status)
  }
  console.log('HTTP OK')
 }finally{server.close()}
})