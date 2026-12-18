'use strict'
const $=id=>document.getElementById(id)
const names={latex:'น้ำยางสด',cup:'ยางก้อนถ้วย',raw:'ยางแผ่นดิบ',smoke:'ยางแผ่นรมควัน',factory:'น้ำยางหน้าโรงงาน'}
const stocks={STA:'ยางธรรมชาติและถุงมือ',NER:'แปรรูปยางธรรมชาติ',TEGH:'ยางแท่งและพลังงาน',STGT:'ถุงมือยาง'}
const fmt=x=>x.toFixed(2)
const day=d=>new Date(d).toLocaleDateString('th-TH',{day:'numeric',month:'short',year:'2-digit',timeZone:'Asia/Bangkok'})
const age=d=>Math.floor((Date.now()+7*36e5-Date.parse(d.slice(0,10)))/864e5)
const stale=d=>age(d)>3?' • ข้อมูลเก่า':''
const pct=(a,b)=>'<em class="'+(a<b?'down':a>b?'up':'flat')+'">'+(a>b?'+':'')+fmt((a/b-1)*100)+'%</em>'
const read=k=>{try{return localStorage.getItem('pt2-'+k)}catch{return null}}
const save=(k,v)=>{try{localStorage.setItem('pt2-'+k,v);return true}catch{return false}}
const link=(href,label)=>{
 const a=document.createElement('a');a.href=href;a.textContent=label;a.target='_blank';a.rel='noopener noreferrer';return a
}
let data,key='latex',span=90,rows=[],summary='',busy=false
function validate(d){
 const valid=x=>typeof x==='number'&&Number.isFinite(x)&&x>0
 const date=x=>/^\d{4}-\d{2}-\d{2}$/.test(x)&&age(x)>=0&&new Date(x).toISOString().slice(0,10)===x
 for(const k in names){
   const a=Object.entries(d.series[k])
   if(!a.length||a.some(([t,v])=>!date(t)||!valid(v)))throw Error()
 }
 for(const k in stocks){
   const [t,v,p]=d.stocks[k]
   if(!date(t.slice(0,10))||!/^\d\d:\d\d:\d\d$/.test(t.slice(11))||!valid(v)||!valid(p))throw Error()
 }
 if(!Array.isArray(d.news)||!d.errors||!Object.values(d.feeds||{}).concat([d.news]).every(a=>Array.isArray(a)&&a.every(x=>Array.isArray(x)&&x.length===4&&x.every(t=>typeof t==='string')&&date(x[0]))))throw Error()
 return d
}
async function load(){
 if(busy)return
 busy=true;$('reload').disabled=true
 try{
  let d=window.snapshot
  if(!d){
   const r=await fetch('./data.json',{cache:'no-store',signal:AbortSignal.timeout(15000)})
   if(!r.ok)throw Error()
   d=await r.json()
  }
  data=validate(d)
  const errors=Object.keys(d.errors)
  $('notice').textContent=errors.length?'ดึงข้อมูลไม่สำเร็จ ใช้ค่าที่บันทึกไว้สำหรับ '+errors.join(' • '):''
  $('status').textContent=(d.attempt?'ตรวจแหล่งข้อมูล '+new Date(d.attempt).toLocaleString('th-TH',{timeZone:'Asia/Bangkok'}):'ข้อมูลบันทึก ณ 18 ธ.ค. 2569')+' • บาท/กก. เทียบครั้งก่อน • '+(window.snapshot?'โหมดออฟไลน์':'ตรวจไฟล์ใหม่ทุก 15 นาที')
  render()
 }catch(e){$('notice').textContent='โหลดข้อมูลไม่ได้หรือรูปแบบผิด '+(data?'• กำลังแสดงข้อมูลเดิม':'• เปิดผ่านเซิร์ฟเวอร์หรือใช้ไฟล์ออฟไลน์');console.error(e)}
 finally{busy=false;$('reload').disabled=false}
}
function render(){
 $('cards').replaceChildren()
 const lines=['ParaTrend 2.0 • ข้อเท็จจริง (บาท/กก.)']
 for(const k in names){
  const list=Object.entries(data.series[k]).sort()
  const [d,v]=list.at(-1),b=document.createElement('button')
  b.setAttribute('aria-pressed',k===key)
  b.innerHTML=names[k]+'<br><b class="price">'+fmt(v)+'</b> '+(list.length>1?pct(v,list.at(-2)[1]):'')+'<small>'+day(d)+stale(d)+'</small>'
  b.onclick=()=>{key=k;render();b.blur()}
  $('cards').append(b)
  if(k===key)rows=list
  lines.push(names[k]+' '+fmt(v)+' ('+d+')')
 }
 const [d,v]=rows.at(-1)
 const market=key==='factory'?'TLA • หน้าโรงงาน':'ตลาดกลาง กยท. ผ่าน RubberTH'
 $('title').textContent=names[key]
 $('source').textContent=market+' • บาท/กก. • '+day(d)
 $('product').textContent=names[key]+' • '+fmt(v)+' บาท/กก.'
 $('base').textContent=names[key]+' • นับจาก '+day(d)+' • บาท/กก.'
 $('pred').replaceChildren()
 lines.push('ประมาณการ KNN • '+names[key])
 for(const h of [7,15,30]){
  const x=age(d)>5?null:predict(rows,h)
  const item=document.createElement('article')
  item.innerHTML='<div class="row"><span>'+h+' วัน '+(x?'· '+day(x.date):'')+'</span>'+(x?'<span><b>'+fmt(x.value)+'</b> '+pct(x.value,v)+'</span>':age(d)>5?'ข้อมูลเกิน 5 วัน':'ข้อมูลยังไม่พอ')+'</div>'
  if(x){
    item.innerHTML+='<small>MAE '+fmt(x.mae)+' เทียบฐาน '+fmt(x.baseline)+' · '+x.n+' ครั้ง</small>'+(x.mae>=x.baseline?'<small style="color:#ffd791">ราคาเดิมแม่นยำกว่า หรือเท่ากัน</small>':'')
    lines.push(x.date+' '+fmt(x.value)+' • MAE '+fmt(x.mae)+' เทียบฐาน '+fmt(x.baseline))
  }else lines.push(h+' วัน • งดประมาณการ')
  $('pred').append(item)
 }
 $('quotes').replaceChildren()
 lines.push('SET • บาท/หุ้น')
 for(const t in stocks){
  const [date,a,b]=data.stocks[t],el=document.createElement('article')
  el.innerHTML='<div class="row"><strong>'+t+'</strong>'+pct(a,b)+'</div><b class="price">'+fmt(a)+'</b><small>'+stocks[t]+'<br>'+day(date.slice(0,10))+' • '+date.slice(11,16)+stale(date)+'</small>'
  el.append(link('https://www.set.or.th/th/market/product/stock/quote/'+t+'/price','SET ↗'));$('quotes').append(el)
  lines.push(t+' '+fmt(a)+' ('+date+')')
 }
 summary=lines.join('\n')+'\nhttps://rubberth.com/ราคายาง-กยท • https://www.tlalatex.org/th/price • https://www.set.or.th'
 $('copied').textContent=''
 displayNews();chart();alarm()
}
function displayNews(){
 if(!data)return
 const f=$('feed');f.replaceChildren()
 const news={เศรษฐกิจ:data.news,...data.feeds}
 const chosen=Object.entries(news).filter(([k])=>$('filter').value==='ทั้งหมด'||k===$('filter').value).flatMap(([,list])=>list).sort((a,b)=>b[0].localeCompare(a[0]))
 for(const [d,title,url,source] of chosen.slice(0,8)){
  if(!url.startsWith('https://'))continue
  const a=link(url,title),s=document.createElement('small')
  a.className='feed';s.textContent=source+' • '+day(d)+stale(d);a.prepend(s);f.append(a)
 }
 if(!f.children.length)f.textContent='ยังไม่มีข่าวบันทึกในหมวดนี้'
 f.append(link('https://news.google.com/search?q='+encodeURIComponent($('filter').value==='เศรษฐกิจ'?'เศรษฐกิจไทย':'ราคายางพารา')+'&hl=th&gl=TH&ceid=TH:th','ดูข่าวปัจจุบันบน Google News ↗'))
}
function chart(){
 if(!rows.length)return
 const end=Date.parse(rows.at(-1)[0]),list=rows.filter(([d])=>end-Date.parse(d)<span*86400000)
 const c=$('chart'),w=c.clientWidth,h=c.clientHeight,scale=devicePixelRatio||1
 c.width=w*scale;c.height=h*scale
 const g=c.getContext('2d');g.scale(scale,scale)
 const vals=list.map(x=>x[1]),lo=Math.min(...vals),hi=Math.max(...vals),start=Date.parse(list[0][0])
 const x=d=>47+(w-60)*(Date.parse(d)-start)/(end-start||1),y=v=>18+(h-55)*(hi-v)/(hi-lo||1)
 g.font='12px Tahoma';g.fillStyle='#627572'
 for(let i=0;i<5;i++){
  const v=hi-(hi-lo)*i/4
  g.fillText(fmt(v),0,y(v)+4);g.fillStyle='#e5edea';g.fillRect(44,y(v),w-50,1);g.fillStyle='#627572'
  if(hi===lo)break
 }
 for(let i=0;i<=(w<480?2:4);i++){
  const d=start+(end-start)*i/(w<480?2:4)
  g.fillText(day(d).split(' ').slice(0,2).join(' '),Math.min(w-44,47+(w-60)*i/(w<480?2:4)-18),h-8)
 }
 g.beginPath();list.forEach(([d,v])=>g.lineTo(x(d),y(v)))
 g.strokeStyle='#00846c';g.lineWidth=2.6;g.stroke()
 g.lineTo(x(list.at(-1)[0]),h-33);g.lineTo(47,h-33)
 const gradient=g.createLinearGradient(0,0,0,h);gradient.addColorStop(0,'#31cb9977');gradient.addColorStop(1,'#31cb9900');g.fillStyle=gradient;g.fill()
 for(const [d,v] of list){g.beginPath();g.arc(x(d),y(v),d===list.at(-1)[0]?4:1.7,0,Math.PI*2);g.fillStyle='#00705e';g.fill()}
 const show=([d,v])=>$('hover').textContent=day(d)+' • '+fmt(v)+' บาท/กก.'
 show(list.at(-1));c.onpointermove=e=>show(list.reduce((a,b)=>Math.abs(x(a[0])-e.offsetX)<Math.abs(x(b[0])-e.offsetX)?a:b))
 $('stats').textContent='ต่ำสุด '+fmt(lo)+'　สูงสุด '+fmt(hi)
 $('range').replaceChildren()
 for(const n of [30,90,180]){
  const b=document.createElement('button');b.textContent=n+' วัน';b.setAttribute('aria-pressed',span===n);b.onclick=()=>{span=n;chart()};$('range').append(b)
 }
}
function alarm(){
 const rule=read(key)
 $('target').value='';$('result').textContent=''
 if(!rule)return
 const [i,t]=rule.split('|');$('rule').selectedIndex=Number(i);$('target').value=t
 const [d,v]=rows.at(-1)
 $('result').textContent=(age(d)>3?'ข้อมูลเก่า งดแจ้งเตือน':(i==='0'?v>=+t:v<=+t)?'● ถึงเป้าหมายแล้ว':'ยังไม่ถึงเป้าหมาย')+' • '+day(d)
}
$('alertForm').onsubmit=e=>{e.preventDefault();if(!rows.length)return;if(save(key,$('rule').selectedIndex+'|'+$('target').value))alarm();else $('result').textContent='บันทึกไม่ได้'}
$('filter').onchange=displayNews
$('reload').onclick=load
$('csv').onclick=()=>{
 if(!rows.length)return
 const a=link(URL.createObjectURL(new Blob(['date,THB_per_kg\n'+rows.map(x=>x.join(',')).join('\n')])),'')
 a.download=key+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
$('copy').onclick=async()=>{
 if(!summary)return
 try{await navigator.clipboard.writeText(summary);$('copied').textContent='คัดลอกแล้ว วางใน Page ได้เลย'}catch{const t=document.createElement('textarea');t.value=summary;$('copied').replaceChildren(t);t.select()}
}
function space(){
 const url=read('page')||window.privatePage||''
 $('report').replaceChildren(/^https:\/\/chatgpt\.com\/space\/page_[a-z0-9]+$/i.test(url)?link(url,'เปิดสรุปข่าวและวิเคราะห์หุ้นรายวัน ↗'):'ใส่ลิงก์ Page ส่วนตัวด้านล่าง')
}
$('configure').onsubmit=e=>{
 e.preventDefault()
 try{
  const u=new URL($('url').value)
  if(u.origin!=='https://chatgpt.com'||!/^\/space\/page_[a-z0-9]+$/i.test(u.pathname)||!save('page',u.origin+u.pathname))throw Error()
  space()
 }catch{$('report').textContent='ตรวจสอบลิงก์ Page และสิทธิ์บันทึกของเบราว์เซอร์'}
}
space()
if(!window.snapshot){
 $('legacy').append(link('./legacy.html','เครื่องมือเดิม • อากาศ คำนวณ และรูปโพสต์ ↗'))
 setInterval(load,900000)
}else $('reload').hidden=true
window.addEventListener('resize',chart)
load()
