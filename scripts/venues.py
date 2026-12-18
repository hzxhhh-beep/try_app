"""Build a small attributed local proceedings index and verify scholarly sources."""
import concurrent.futures as cf
import requests, json, time, pathlib, datetime as dt, re, html, sys
base=pathlib.Path(__file__).resolve().parents[1]
web=base/'web'
cache=base/'.build'/'venues'
cache.mkdir(exist_ok=True,parents=True)
date=dt.date.today()
catalog={
 'cv':'0162-8828 1057-7149 0920-5691',
 'ai':'0162-8828 2162-237X 1935-8237 2522-5839',
 'chip':'0278-0070 1063-8210 0018-9340 0018-9200',
 'robot':'1552-3098 2377-3766 0278-3649',
 'signal':'1053-587X 1057-7149 2329-9290',
 'comm':'0090-6778 1536-1276 0733-8716',
 'code':'0098-5589 0018-9340 0360-0300',
 'data':'1041-4347 0162-1459 1061-8600',
 'math':'0003-486X 0020-9910 0894-0347',
 'atom':'0031-9007 1745-2473 2160-3308',
 'space':'0004-637X 0004-6361 2397-3366',
 'layers':'1476-1122 0935-9648 2055-7434',
 'flask':'0002-7863 1755-4330 1433-7851',
 'bolt':'2058-7546 0885-8950 0306-2619',
 'leaf':'1752-0894 1758-678X 0013-936X',
 'dna':'0092-8674 1548-7091 1061-4036',
 'heart':'0140-6736 0028-4793 0098-7484',
 'brain':'1097-6256 0896-6273 0270-6474',
 'mind':'0956-7976 0033-2909 2397-3374',
 'trend':'0002-8282 0033-5533 0022-1082',
 'book':'0034-6543 0002-8312 0360-1315'
}
def download(key,url):
    f=cache/key
    if f.exists() and f.stat().st_size>1000:return f.read_bytes()
    for i in range(3):
        try:
            r=requests.get(url,headers={'User-Agent':'YanzhouReader/1.0'},timeout=40)
            r.raise_for_status()
            if len(r.content)>1000: f.write_bytes(r.content)
            return r.content
        except Exception as e:
            if i==2: raise
            time.sleep(2)
def journals(t):
    url='https://api.openalex.org/works?filter=primary_location.source.issn:'+catalog[t].replace(' ','%7C')+',is_retracted:false,has_doi:true,from_publication_date:'+str(date-dt.timedelta(days=365))+',to_publication_date:'+str(date)+'&sort=publication_date:desc&select=id,title,doi,publication_date,authorships,primary_location,abstract_inverted_index,type&per_page=40'
    data=json.loads(download(t+'.journals',url))['results']
    src={i['primary_location']['source']['display_name'] for i in data}
    print(t,ascii(list(src))[:260],flush=True)
def issue(t):
    if t.startswith('S'):
        fil='primary_location.source.id:'+t
        span=1080
    else:
        fil='primary_location.source.issn:'+t
        span=500
    url='https://api.openalex.org/works?filter='+fil+',is_retracted:false,has_doi:true,from_publication_date:'+str(date-dt.timedelta(days=span))+',to_publication_date:'+str(date)+'&sort=publication_date:desc&select=id,title,doi,publication_date,authorships,primary_location,abstract_inverted_index,type&per_page='+('80' if t.startswith('S') else '12')
    data=json.loads(download(t+'.issue',url))['results']
    if not data:print('EMPTY',t)
    if t.startswith('S'): print(t,[i['doi'] for i in data[:3]])
    time.sleep(0.5)
def lookup(part):
    ids=sorted(set(' '.join(catalog.values()).split()))[part*25:(part+1)*25]
    url='https://api.openalex.org/sources?filter=issn:'+'%7C'.join(ids)+'&per_page=60&select=id,display_name,issn,issn_l'
    return json.loads(download('sources-'+str(part),url))['results']
def conferences(t):
    urls={
      'cvf-query':'https://openaccess.thecvf.com/CVPR2026?day=all',
      'iccv-cvf':'https://openaccess.thecvf.com/ICCV2025?day=all',
      'neurips-list':'https://proceedings.neurips.cc/paper_files/paper/2025',
      'icml-list':'https://proceedings.mlr.press/v267/',
      'icml26-list':'https://proceedings.mlr.press/',
      'icra-list':'https://api.openalex.org/works?filter=primary_location.source.id:S4210217939,doi_starts_with:10.1109/icra&per_page=10',
    }
    b=download(t,urls[t])
    print(t,len(b),flush=True)
def run(fn,items):
    with cf.ThreadPoolExecutor(3) as ex:
        pending={ex.submit(fn,k):k for k in items}
        for p in cf.as_completed(pending):
            try: p.result()
            except Exception as e: print('ERROR',pending[p],ascii(str(e))[:150],flush=True)
if __name__=='__main__':
    run(conferences,['cvf-query','iccv-cvf','neurips-list','icml-list','icml26-list'])
    run(lookup,range(3))
    run(issue,sorted(set(' '.join(catalog.values()).split()))+['S4210217939','S4210231368','S4363608767','S4210176548'])
