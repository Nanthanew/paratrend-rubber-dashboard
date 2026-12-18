"""ParaTrend data refresh. Python 3.10+, no dependencies."""
import re, json, os, sys
import datetime as dt
from pathlib import Path
from html.parser import HTMLParser
from urllib.request import urlopen, Request
from urllib.parse import quote
from email.utils import parsedate_to_datetime
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor

ROOT = Path(__file__).resolve().parent
TZ = dt.timezone(dt.timedelta(hours=7))
MONTHS = ['ม.ค. ก.พ. มี.ค. เม.ย. พ.ค. มิ.ย. ก.ค. ส.ค. ก.ย. ต.ค. พ.ย. ธ.ค.',
          'มกราคม กุมภาพันธ์ มีนาคม เมษายน พฤษภาคม มิถุนายน กรกฎาคม สิงหาคม กันยายน ตุลาคม พฤศจิกายน ธันวาคม',
          'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec']
MONTH = {m:i for group in MONTHS for i,m in enumerate(group.split(),1)}
SYMS = ['STA','NER','TEGH','STGT']

def date(day, month, year):
    year = int(year)
    return dt.date(year-543 if year>2400 else year, MONTH[month], int(day)).isoformat()

def get(url):
    with urlopen(Request(url,headers={'User-Agent':'Mozilla/5.0 (compatible; ParaTrend/2.0)'}),timeout=15) as r:
        if not r.url.startswith('https://'):
            raise ValueError('Insecure redirect')
        return r.read(5000000).decode('utf-8-sig')

class Visible(HTMLParser):
    def __init__(self):
        super().__init__()
        self.skip = False
        self.words = []
    def handle_starttag(self, tag, attrs):
        if tag in ('script','style','noscript'): self.skip=True
    def handle_endtag(self, tag):
        if tag in ('script','style','noscript'): self.skip=False
    def handle_data(self, data):
        if not self.skip: self.words.extend(data.split())

def visible(html):
    p=Visible()
    p.feed(html)
    return ' '.join(p.words)

def central(s, ym):
    if 'รมควัน แผ่นดิบ น้ำยาง ก้อนถ้วย' not in s:
        raise ValueError('Missing market headers')
    out={}
    s=re.sub('[▲▼↑↓,]','',s)
    cell=r'\s+(\d+(?:\.\d+)?|[–—-])'
    for day,mo,*vals in re.findall(r'(\d{1,2})\s+([ก-ฮ]\.[ก-ฮ]\.)'+cell*4,s):
        d=date(day,mo,ym[:4])
        if d[:7]!=ym: continue
        for k,v in zip(['smoke','raw','latex','cup'],vals):
            if v[0].isdigit() and 0<float(v)<1000:
                out.setdefault(k,{})[d]=float(v)
    if not out: raise ValueError('Missing daily table')
    return out

def factory(s):
    if 'น้ำยางสด' not in s: raise ValueError('Missing header')
    rows={date(d,m,y):float(v) for d,m,y,v in re.findall(
        r'(\d{1,2})\s+(\S+)\s+(25\d\d)\s+(\d+\.\d+)',s) if m in MONTH and 0<float(v)<1000}
    if not rows: raise ValueError('Missing factory data')
    return {'factory':rows}

def stock(s):
    stamp=re.search(r'ข้อมูลล่าสุด\s*:?\s*(\d+) (\S+) (\d{4}) (\d\d:\d\d:\d\d)',s)
    last=re.search(r'(?<!ข้อมูล)ล่าสุด\s+([\d.]+)\s',s)
    prev=re.search(r'ราคาปิดก่อนหน้า\s+([\d.]+)',s)
    a,b=float(last[1]),float(prev[1])
    if min(a,b)<=0: raise ValueError()
    return [date(*stamp.groups()[:3])+' '+stamp[4],a,b]

def headlines(xml):
    result=[]
    for item in ET.fromstring(xml).findall('./channel/item'):
        href=item.findtext('link','')
        title=item.findtext('title','').strip()
        if title and href.startswith('https://'):
            d=parsedate_to_datetime(item.findtext('pubDate')).astimezone(TZ)
            result.append([d.date().isoformat(),title[:220],href,item.findtext('source','Google News')])
    if not result: raise ValueError('Empty feed')
    return sorted(result,reverse=True)[:8]

def update(data, fetch=get, now=None):
    now=now or dt.datetime.now(TZ)
    today=now.date().isoformat()
    ym=today[:7]
    jobs={
        'ตลาดกลาง':lambda:central(visible(fetch('https://rubberth.com/'+quote('ราคายาง-กยท-ย้อนหลัง/')+ym)),ym),
        'หน้าโรงงาน':lambda:factory(visible(fetch('https://www.tlalatex.org/th/price'))),
        **{t:lambda t=t:stock(visible(fetch('https://www.set.or.th/th/market/product/stock/quote/'+t+'/price'))) for t in SYMS},
        **{k:lambda query=query:headlines(fetch('https://news.google.com/rss/search?q='+quote(query+' when:10d')+'&hl=th&gl=TH&ceid=TH:th'))
           for k,query in [('เศรษฐกิจ','เศรษฐกิจไทย OR ค่าเงินบาท OR ส่งออก'),('ยางพารา','ยางพารา OR ศรีตรัง OR นอร์ทอีส รับเบอร์ OR ไทยอีสเทิร์น')]}
    }
    data['errors']={}
    with ThreadPoolExecutor(max_workers=4) as pool:
        pending={k:pool.submit(fn) for k,fn in jobs.items()}
        for k,future in pending.items():
            try:
                result=future.result()
                if k in SYMS:
                    if result[0][:10]>today or result[0]<data['stocks'][k][0]: raise ValueError('Older quote')
                    data['stocks'][k]=result
                elif isinstance(result,dict):
                    if any(max(rows)>today for rows in result.values()): raise ValueError('Future date')
                    for key,rows in result.items():
                        data['series'][key].update(rows)
                else:
                    data.setdefault('feeds',{})[k]=result
                data['checked'][k]=now.isoformat(timespec='minutes')
            except Exception as e:
                data['errors'][k]=type(e).__name__
    data['attempt']=now.isoformat(timespec='minutes')
    return data

if __name__=='__main__':
    path=ROOT/'data.json'
    data=update(json.loads(path.read_text(encoding='utf8')))
    tmp=path.with_suffix('.tmp')
    tmp.write_text(json.dumps(data,ensure_ascii=False,allow_nan=False),encoding='utf8')
    os.replace(tmp,path)
    print('Failed:',ascii(data['errors']))
    if len(data['errors'])==8: sys.exit(1)
