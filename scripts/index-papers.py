"""Normalize bibliographic metadata. Write no article or abstract text to the package."""
from venues import *
import random
def save(name,obj): (web/name).write_text(json.dumps(obj,ensure_ascii=False,indent=2 if name=='topics.json' else None,separators=(',',':')),'utf8')
def clean(s):
    return re.sub(r'\s+',' ',html.unescape(re.sub(r'<[^>]+>',' ',s))).strip()
def meta(x):
    return json.loads((cache/x).read_text('utf8'))['results']
topics=json.loads((web/'topics.json').read_text('utf8'))
byid={t['id']:t for t in topics}
for id,name,hint,q,tag,feed,repo,kw in [
  ('cv','计算机视觉','CVPR · TPAMI · ICCV','computer vision','computer-vision','computers_math/computer_graphics','opencv/opencv','vision|image|tracking|3D|video|AI'),
  ('signal','信号处理','IEEE TSP · TIP','signal processing','signal-processing','matter_energy/acoustics','scipy/scipy','audio|signal|sound|noise|speech|image'),
  ('comm','通信与网络','IEEE TWC · TCOM','wireless communication','wireless','computers_math/communications','gnuradio/gnuradio','wireless|network|communication|fiber|radio|signal')]:
    byid[id]=dict(id=id,name=name,hint=hint,query=q,tag=tag,rss=feed,repo=repo,terms=kw)
docs={i:v for n in range(3) for v in meta('sources-'+str(n)) for i in v['issn']}
papers=[]
def record(i,code,source,kind):
    title=clean(i['title'] or '')
    url=i.get('doi') or ''
    if not url.startswith('https://doi.org/') or 'arxiv.' in url or len(title)<18 or re.search(r'^(erratum|correction|editorial|correspondence|contents|front matter|retract|obituary|addendum|reply to|in memoriam|author correction|news|publisher|errata|cover|index |acknowledg|supplement|reviewers|preface|masthead|expression of concern)',title,re.I):return
    if kind=='paper' and i['type'] not in ('article','review'):return
    authors=', '.join(a['author']['display_name'] for a in i['authorships'][:4])
    if not authors:return
    return dict(title=title,url=url,by=authors,date=i['publication_date'],kind=kind,source=source,venue=code)
journals={}
for k,ids in catalog.items():
    for issn in ids.split():
        if issn in journals:continue
        v=docs[issn]
        data=meta(issn+'.issue') if (cache/(issn+'.issue')).exists() else meta(k+'.journals')
        rows=[]
        for i in data:
            if not i['primary_location']['source'] or i['primary_location']['source']['id']!=v['id']:continue
            row=record(i,issn,v['display_name'],'paper')
            if row:rows.append(row)
        if not rows:print('no snapshots',issn,v['display_name']);continue
        journals[issn]=dict(name=v['display_name'],id=v['id'].split('/')[-1],issn=issn)
        papers+=rows[:6]
confs={'cv':['CVPR','ICCV'],'ai':['CVPR','ICML'],'chip':['DAC'],'robot':['ICRA'],'data':['KDD','ICML'],'signal':['CVPR']}
for id,t in byid.items():
    t['journals']=[journals[x] for x in catalog[id].split() if x in journals]
    t['confs']=confs.get(id,[])
    assert t['journals']
save('topics.json',[byid[k] for k in catalog])
random.seed(612)
extra=[]
for name,key,year in [('CVPR','cvf-query',2026),('ICCV','iccv-cvf',2025),('ICML','icml-list',2025)]:
    src=(cache/key).read_text('utf8')
    rows=[]
    if name!='ICML':
        for part in src.split('<dt class="ptitle">')[1:]:
            m=re.search(r'<a href="(/content/'+name+str(year)+r'/html/[^"]+\.html)">(.*?)</a>',part,re.S)
            if not m:continue
            url='https://openaccess.thecvf.com'+m[1]
            title=clean(m[2])
            authors=', '.join(clean(a) for a in re.findall(r'name="query_author" value="([^"]+)"',part)[:4])
            rows.append((title,url,authors))
    else:
        assert 'Proceedings of the 42nd International Conference on Machine Learning' in src
        for part in src.split('class="paper">')[1:]:
            m=re.search(r'class="title">(.*?)</p>.*?class="authors">(.*?)</span>.*?href="(https://proceedings.mlr.press/v267/[^"]+\.html)"',part,re.S)
            if m:rows.append((clean(m[1]),m[3],clean(m[2])[:160]))
    print(name,len(rows))
    assert len(rows)>1200
    random.shuffle(rows)
    for index,(title,url,by) in enumerate(rows):
        if not title or not url.startswith("https://"):continue
        group=papers if index<(450 if name=='CVPR' else 260) else extra
        group.append(dict(title=title,url=url,by=by,date=str(year),kind='conf',source=name,venue=name))
for name,key,prefix in [('ICRA','S4210217939','10.1109/icra'),('DAC','S4210231368','10.1145/'),('KDD','S4363608767','10.1145/')]:
    for i in meta(key+'.issue'):
        if not i['doi'].lower().startswith('https://doi.org/'+prefix):continue
        row=record(i,name,name,'conf')
        if row:papers.append(row)
save('papers.json',papers)
save('library.json',extra)
print('journals',len(journals),'papers',len(papers))
seed=[i for i in json.loads((web/'seed.json').read_text('utf8')) if i['kind']!='paper' and i['topic'] not in ('cv','signal','comm')]
for id in ('cv','signal','comm'):
    repo=byid[id]['repo']
    seed.append(dict(kind='repo',topic=id,title=repo,source='GitHub',url='https://github.com/'+repo,date='',summary={'cv':'OpenCV 开源计算机视觉库。','signal':'SciPy 包含信号滤波、频谱分析和科学计算工具。','comm':'GNU Radio 提供开源信号处理模块。'}[id]))
save('seed.json',seed)
