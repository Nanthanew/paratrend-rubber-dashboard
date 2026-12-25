// Direct k-nearest-neighbor regression on trailing log returns.
// Use only observations available at each forecast origin.
function predict(rows,h) {
  const points=rows.map(([d,p])=>[Date.parse(d)/86400000,p])
  const prices=new Map(points)
  function at(day) {
    for(let gap=0;gap<=4;gap++) if(prices.has(day-gap)) return prices.get(day-gap)
  }
  const patterns=[]
  for(const [day,p] of points){
    const vector=[3,7,14,21].map(n=>Math.log(p/at(day-n))/Math.sqrt(n))
    if(!vector.every(Number.isFinite))continue
    patterns.push({day,p,vector,target:prices.get(day+h)})
  }
  function estimate(query){
    const pool=patterns.filter(x=>x.target && x.day+h<=query.day)
    if(pool.length<16)return null
    const near=pool.map(x=>[Math.hypot(...x.vector.map((v,i)=>v-query.vector[i])),x.target/x.p])
      .sort((a,b)=>a[0]-b[0]).slice(0,9)
    const weight=x=>1/(0.001+x[0])
    return query.p*near.reduce((s,x)=>s+x[1]*weight(x),0)/near.reduce((s,x)=>s+weight(x),0)
  }
  const last=patterns.at(-1)
  if(!last||last.day!==points.at(-1)[0])return null
  const value=estimate(last)
  const tests=patterns.filter(x=>x.target).map(x=>[estimate(x),x.p,x.target]).filter(x=>x[0]).slice(-35)
  if(!value||tests.length<10)return null
  const mae=i=>tests.reduce((s,x)=>s+Math.abs(x[i]-x[2]),0)/tests.length
  return {value,mae:mae(0),baseline:mae(1),n:tests.length,date:new Date((last.day+h)*86400000).toISOString().slice(0,10)}
}
if(typeof module!=='undefined')module.exports=predict
