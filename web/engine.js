/* Same deterministic feed builder in both WebViews and in the Node tests. */
(function (root) {
'use strict'
const kinds = ['paper','conf','repo','article']
const pad = v => String(v).padStart(2,'0')
function day(d = new Date()) {
  return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())
}
const ordinal = key => Math.round(Date.parse(key+'T00:00:00Z')/86400000)
function hash(s) {
  let x=0
  for (const c of s) x = ((x*31)+c.charCodeAt(0)) >>> 0
  return x
}
const entities = {amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' ',rsquo:'’',ndash:'–',mdash:'—'}
function clean(s, max=900) {
  return String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1')
    .replace(/<[^>]*>/g,' ').replace(/&(#x[\da-fA-F]+|#\d+|[a-z]+);/g,(v,k)=>{
      if (k[0]!=='#') return entities[k] || v
      const n = k[1]==='x'?parseInt(k.slice(2),16):Number(k.slice(1))
      return n>0 && n<=1114111 ? String.fromCodePoint(n) : ''
    }).replace(/\s+/g,' ').trim().slice(0,max)
}
function safe(url) {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' && !u.username && !u.password && !u.port &&
      ['doi.org','openalex.org','www.sciencedaily.com','github.com','openaccess.thecvf.com','proceedings.mlr.press'].includes(u.hostname)
  } catch { return false }
}

function requests(t, date, journal) {
  const since = new Date((ordinal(date)-45)*86400000).toISOString().slice(0,10)
  const start = new Date((ordinal(date)-500)*86400000).toISOString().slice(0,10)
  const fields = 'id,title,doi,publication_date,authorships,primary_location,abstract_inverted_index,type'
  const issn=journal?.issn
  return {
    paper:'https://api.openalex.org/works?filter=primary_location.source.issn:'+issn+
      ',is_retracted:false,has_doi:true,type:article%7Creview,from_publication_date:'+start+',to_publication_date:'+date+
      '&sort=publication_date:desc&select='+fields+'&per_page=12',
    backup:'https://api.crossref.org/works?rows=12&sort=published&order=desc&filter=issn:'+issn+
      ',from-pub-date:'+start+',until-pub-date:'+date+',type:journal-article&select=title,DOI,author,published,container-title,abstract,ISSN',
    article:'https://www.sciencedaily.com/rss/'+t.rss+'.xml',
    repo:'https://api.github.com/search/repositories?q=topic:'+t.tag+'+stars:%3E20+archived:false+pushed:%3E'+since+'&sort=stars&order=desc&per_page=30'
  }
}
function jobs(topics,off,news){
  const map=new Map()
  for(const t of topics){
    for(const j of t.journals){
      if(off.includes(j.issn))continue
      map.set('journal/'+j.issn,{t,k:'paper',j,key:'journal/'+j.issn})
    }
    for(const k of news?['repo','article']:['repo'])map.set(keyFor(t.id,k),{t,k,key:keyFor(t.id,k)})
  }
  return [...map.values()]
}
function legitimate(i){
  return i.title.length>17 && !/^(erratum|correction|retraction|retracted|foreword|editorial|table of contents|front matter|annual index|obituary|publisher|issue information|author correction|preface|errata|masthead|in memoriam|expression of concern|reply to|cover image|acknowledgment)\b/i.test(i.title)
     && !!i.by && i.url.startsWith('https://doi.org/10.') && !/10\.(48550\/arxiv|5281\/zenodo|1101\/)/i.test(i.url)
}
function abstract(index) {
  if (!index) return ''
  const words=[]
  for (const [word, positions] of Object.entries(index))
    for (const i of positions) if (Number.isInteger(i) && i>=0 && i<600) words[i]=word
  return clean(words.join(' '),1900)
}
function paper(p) {
  const src = ((p.primary_location || {}).source || {}).display_name
  const by=(p.authorships||[]).slice(0,5).map(a=>a.author.display_name).join(', ')
  return {title:clean(p.title,400),url:p.doi||p.id,date:p.publication_date,source:clean(src,95)||'OpenAlex',
    by:clean(by,180),summary:abstract(p.abstract_inverted_index)}
}
function backup(p) {
  const dt=p.published['date-parts'][0]
  const by=(p.author||[]).slice(0,5).map(a=>[a.given,a.family].filter(Boolean).join(' ')).join(', ')
  return {title:clean(p.title?.[0],400),url:'https://doi.org/'+p.DOI,date:dt.slice(0,3).map(pad).join('-'),
    source:clean(p['container-title']?.[0],95)||'Crossref',by:clean(by,180),summary:clean(p.abstract,1900)}
}
function repo(p) {
  if(p.archived||p.fork||p.disabled||!p.stargazers_count) return null
  return {title:clean(p.full_name,110),url:p.html_url,date:p.pushed_at?.slice(0,10),source:'GitHub',
    lang:clean(p.language,32),stars:p.stargazers_count,summary:clean(p.description,530)}
}
function article(s) {
  const tag = key=> clean(s.match(new RegExp('<'+key+'[^>]*>([\\s\\S]*?)</'+key+'>','i'))?.[1])
  const time = Date.parse(tag('pubDate'))
  if (!Number.isFinite(time)) return null
  return {title:tag('title'),url:tag('link'),date:new Date(time).toISOString().slice(0,10),
    source:'ScienceDaily',summary:tag('description')}
}
function matches(t,item) {
  const re=new RegExp('\\b(?:'+t.terms+')','i')
  return (re.test(item.title)?2:0)+(re.test(item.summary||'')?1:0)
}
function parse(kind, raw, t, date, journal) {
  let result=[]
  if(kind==='article') {
    result=(raw.match(/<item>[\s\S]*?<\/item>/gi)||[]).map(article).filter(Boolean)
      .filter(a=>matches(t,a)>0).sort((a,b)=>matches(t,b)-matches(t,a))
  } else {
    const data=JSON.parse(raw)
    const list=kind==='paper'?data.results:kind==='repo'?data.items:data.message.items
    const convert = {paper,repo,backup}[kind]
    for(const entry of list || []) {
      try {
        if(kind==='paper'){
          const src=entry.primary_location?.source
          if(!journal||!src||!['article','review'].includes(entry.type))continue
          const verified=journal.id&&src.id==='https://openalex.org/'+journal.id
          const custom=journal.custom&&src.type==='journal'&&Array.isArray(src.issn)&&src.issn.includes(journal.issn)
          if(!verified&&!custom)continue
        }
        if(kind==='backup'&&(!journal||!entry.ISSN?.includes(journal.issn)))continue
        const item=convert(entry)
        if(!item)continue
        if(kind!=='repo'){
          if(!legitimate(item))continue
          item.venue=journal.issn
          if(!journal.custom||journal.name!=='ISSN '+journal.issn)item.source=journal.name
        }
        result.push(item)
      }catch{ /* skip malformed records */ }
    }
  }
  if(kind==='backup') kind='paper'
  return result.filter(i=>safe(i.url) && i.title && validDate(i.date) && i.date<=date &&
    (kind!=='paper' || (i.title.length>18 && !/^(erratum|correction|retraction|retracted|foreword|editorial|table of contents|front matter)\b/i.test(i.title))))
    .slice(0,kind==='repo'?30:16).map(i=>({...i,kind,topic:t.id}))
}
const keyFor=(topic,kind)=>topic+'/'+kind
const identity=item=>item.url.startsWith('https://doi.org/')?item.url.toLowerCase():item.url
const scholarly=i=>i.kind==='paper'||i.kind==='conf'
// Keep partial dates at their original precision. Within a year or month,
// a missing component goes after the dated entries in either direction.
function validDate(date){
  if(typeof date!=='string'||!/^\d{4}(-\d{2}(-\d{2})?)?$/.test(date))return false
  const full=date.length===4?date+'-01-01':date.length===7?date+'-01':date
  const d=new Date(full+'T00:00:00Z')
  return Number.isFinite(+d)&&d.toISOString().startsWith(full)
}
function chronological(items,order='newest'){
  const dir=order==='oldest'?1:-1
  const memo=new Map()
  const stamp=s=>{
    if(!memo.has(s))memo.set(s,validDate(s)?s:'')
    return memo.get(s)
  }
  return items.slice().sort((a,b)=>{
    const x=stamp(a.date),y=stamp(b.date)
    if(x!==y){
      if(x.startsWith(y)||y.startsWith(x))return y.length-x.length
      return x>y?dir:-dir
    }
    const aa=identity(a),bb=identity(b)
    return aa<bb?-1:aa>bb?1:0
  })
}

// New means newly observed at this journal's publication frontier. Baselines
// are per ISSN so a new subscription never marks the entire first page as new.
function checked(previous,items,date,time,known=[]){
  const group={day:date,time,items}
  if(items[0]?.kind!=='paper')return group
  const older=previous?.items||[]
  const frontier=previous?.frontier||chronological(older)[0]?.date||''
  const seen=new Set([...(previous?.seen||[]),...older.map(identity),...known.map(identity)])
  const current=new Set(previous?.day===date?previous.additions||[]:[])
  const rows=new Map()
  for(const row of items){
    const id=identity(row)
    if(frontier && row.date>=frontier && !seen.has(id))current.add(id)
    seen.add(id)
    rows.set(id,row)
  }
  // Repeated checks can have different page boundaries. Retain today's
  // discoveries and the last successful records without calling them live.
  for(const row of older){
    const id=identity(row)
    if(!rows.has(id))rows.set(id,{...row,retained:true})
  }
  const ranked=chronological([...rows.values()])
  group.items=ranked.filter((row,i)=>i<24||current.has(identity(row))).slice(0,60)
  group.frontier=ranked[0]?.date||frontier
  group.seen=[...seen].slice(-200)
  group.additions=group.items.map(identity).filter(id=>current.has(id))
  group.baseline=!frontier
  return group
}
function needsCheck(entry,now){
  if(entry?.failedAt)return now-entry.failedAt>=15*60000||now<entry.failedAt
  if(!entry?.time)return true
  return entry.day!==day(new Date(now))||now-entry.time>=3600000||now<entry.time
}
function statusOf(entry,date){
  if(entry?.failedAt)return 'failed'
  if(!entry?.time)return 'pending'
  if(entry.day!==date)return 'stale'
  return entry.baseline?'baseline':'checked'
}
const unique = text => text.toLowerCase().replace(/[\s:/.,!?_()\-–—]/g,'')
function rotate(list, start) {
  if(!list.length) return []
  const i=start%list.length
  return list.slice(i).concat(list.slice(0,i))
}
// Preserve coverage across topics and content types before filling remaining slots.

function digest(topics,cache,seeds,date,round=0,off=[],news=false) {
  const n=ordinal(date),groups=[],used=new Set(),seen=new Set(),result=[]
  const order=rotate(topics,n)
  const from=(entry,offline,topic)=>{
    const items=(entry?.items||[]).filter(i=>validDate(i.date)&&i.date<=date && safe(i.url))
    const pool=items.length?items:offline
    const origin=!items.length?'seed':entry.day===date&&!entry.failedAt?'online':'cached'
    return pool.map(i=>({...i,topic,origin:i.retained?'cached':origin}))
  }
  for(const t of order){
    for(const j of t.journals){
      if(off.includes(j.issn))continue
      const offline=seeds.filter(a=>a.venue===j.issn&&a.date<=date)
      const pool=from(cache['journal/'+j.issn],offline,t.id)
      const offset=hash(j.issn)+n+round*3
      const first=chronological(pool)[0]
      const cards=rotate(pool,offset)
      if(first&&!round)cards.unshift(first)
      groups.push({kind:'paper',topic:t.id,cards})
    }
    for(const name of t.confs){
      if(off.includes(name))continue
      const archive=seeds.filter(a=>a.venue===name&&a.date<=date)
      const cards=rotate(archive,(n*9+hash(name)+round*11)).slice(0,24).map(i=>({...i,topic:t.id,origin:'archive'}))
      groups.push({kind:'conf',topic:t.id,cards})
    }
    for(const k of news?['repo','article']:['repo']){
      const key=keyFor(t.id,k)
      const pool=from(cache[key],seeds.filter(a=>a.topic===t.id&&a.kind===k&&a.date<=date),t.id)
      groups.push({kind:k,topic:t.id,cards:rotate(pool,hash(key)+n+round*3)})
    }
  }
  // Interleave papers from different subjects and venues before recommending software.
  const pick=group=>{
    while(group.cards.length){
      const i=group.cards.shift(),title=unique(i.title),url=i.url.toLowerCase()
      if(used.has(url)||seen.has(title)||!safe(i.url))continue
      used.add(url);seen.add(title);result.push(i);return
    }
  }
  const academic=groups.filter(g=>g.kind==='paper'||g.kind==='conf')
  const extra=groups.filter(g=>g.kind==='repo'||g.kind==='article')
  const count=Math.min(9,Math.max(1,Math.ceil(12/Math.max(1,academic.length))))
  const byTopic=order.map(t=>academic.filter(g=>g.topic===t.id))
  for(let pass=0;pass<count;pass++){
    for(let seq=0;seq<Math.max(3,...byTopic.map(list=>list.length));seq++){
      for(const list of byTopic){
        const g=list[seq]
        if(g)pick(g)
      }
      if(seq===2&&pass<2)extra.forEach(pick)
    }
  }
  if(count<2)extra.forEach(pick)
  return chronological(result.filter(scholarly)).concat(result.filter(i=>!scholarly(i)))
}
function filter(items,{topic,kind,unread,query,read}) {
  const q=(query||'').trim().toLowerCase()
  return items.filter(i=>(!topic||i.topic===topic)&&(!kind||i.kind===kind)&&(!unread||!read.has(i.url)) &&
    (!q || [i.title,i.by,i.source,i.summary,i.lang,i.cn,i.venue,i.date,i.url].join(' ').toLowerCase().includes(q)))
}
function library(topics,cache,seeds,date,off,news){
  const venues=new Map(),items=new Map(),ids=topics.map(t=>t.id)
  for (const t of topics) {
    for (const code of [...t.confs,...t.journals.map(j=>j.issn)])
      if(!off.includes(code)) venues.set(code,t.id)
  }
  for (const {t,key} of jobs(topics,off,news)){
    const group=cache[key]
    if(group)for(const i of group.items||[]){
      if(!safe(i.url)||!validDate(i.date)||i.date>date)continue
      const origin=group.day===date&&!group.failedAt&&!i.retained?'online':'cached'
      items.set(identity(i),{...i,topic:t.id,origin})
    }
  }
  for (const i of seeds) {
    const topic=i.venue?venues.get(i.venue):i.topic
    if(!ids.includes(topic)||(!news&&i.kind==='article')||items.has(identity(i))||i.date>date)continue
    items.set(identity(i),{...i,topic,origin:i.kind==='conf'?'archive':'seed'})
  }
  return [...items.values()]
}
const api={jobs,library,clean,day,pad,ordinal,requests,parse,safe,kinds,keyFor,digest,filter,matches,
  identity,scholarly,validDate,chronological,checked,needsCheck,statusOf,abstract}
if(typeof module!=='undefined') module.exports=api
else root.Feed=api
})(globalThis)
