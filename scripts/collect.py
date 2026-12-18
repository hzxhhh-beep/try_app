"""Collect a small offline index. Store only metadata, never article bodies."""
import json, subprocess, pathlib, datetime, time, email.utils, re, urllib.parse
from xml.etree import ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
base = pathlib.Path(__file__).resolve().parents[1]
web=base/'web'
raw=base/'.build'/'samples'
raw.mkdir(parents=True,exist_ok=True)
topics=json.loads((web/'topics.json').read_text('utf8'))
now=datetime.date.today()
def read(key,url):
    p=raw/key
    if not p.exists():
        data=subprocess.check_output(['curl.exe','-fsSL','--compressed','--max-time','24','--retry','1','-A','YanzhouReader/1.0',url])
        p.write_bytes(data)
    return p.read_bytes()
def get(task):
    t,k=task
    id=t['id']
    items=[]
    try:
        if k=='article':
            data=read(id+'.xml','https://www.sciencedaily.com/rss/'+t['rss']+'.xml')
            for a in ET.fromstring(data).findall('.//item'):
                date=email.utils.parsedate_to_datetime(a.findtext('pubDate')).date()
                items.append(dict(title=a.findtext('title'),url=a.findtext('link'),date=str(date),source='ScienceDaily'))
        if k=='paper':
            q=urllib.parse.quote(t['query'])
            url=f'https://api.openalex.org/works?filter=from_publication_date:{now-datetime.timedelta(days=45)},to_publication_date:{now},is_retracted:false,language:en,type:article,has_abstract:true,has_doi:true,primary_location.source.type:journal&search={q}&select=id,title,doi,publication_date,authorships,primary_location,abstract_inverted_index&per_page=15'
            data=json.loads(read(id+'.journal',url))
            for p in data['results']:
                title=re.sub('<[^>]*>','',p['title'] or '')
                if not p.get('doi') or len(title)<16 or re.search('erratum|correction to|retracted|foreword|editorial:',title,re.I):continue
                authors=', '.join(a['author']['display_name'] for a in p['authorships'][:3])
                src=(((p.get('primary_location') or {}).get('source') or {}).get('display_name') or 'OpenAlex')
                items.append(dict(title=title,url=p['doi'],date=p['publication_date'],source=src,by=authors))
        if k=='repo':
            data=json.loads(read(id+'.git','https://api.github.com/repos/'+t['repo']))
            items.append(dict(title=data['full_name'],url=data['html_url'],source='GitHub',lang=data['language'],summary=t['intro'],date=data['pushed_at'][:10]))
    except Exception as e:
        print(id,k,ascii(str(e)),flush=True)
    print(id,k,len(items),flush=True)
    return [dict(p,topic=id,kind=k) for p in items]
if __name__=='__main__':
    with ThreadPoolExecutor(2) as ex:
        batches=ex.map(get,[(t,k) for k in ('article','paper','repo') for t in topics])
        seed=[i for b in batches for i in b]
    (raw/'seed.json').write_text(json.dumps(seed,ensure_ascii=False,indent=1),'utf8')
