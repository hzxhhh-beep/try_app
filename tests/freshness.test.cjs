const test=require('node:test')
const assert=require('node:assert/strict')
const F=require('../web/engine')
const robot=require('../web/topics.json').find(t=>t.id==='robot')
const j=robot.journals.find(j=>j.issn==='2377-3766')
const date='2026-12-18'
const parts=(...values)=>({'date-parts':[values]})
const record=(suffix,n=17)=>({
  DOI:'10.1109/'+suffix,title:['A new controller for experimental robots '+suffix],ISSN:[j.issn],
  author:[{family:'Lin'}],published:parts(2026),created:parts(2026,12,n),deposited:parts(2026,12,18)
})
const cross=items=>JSON.stringify({message:{items}})
const rows=items=>F.parse('recent',cross(items),robot,date,j)
const oa={title:'A2CFlow: Range-Aware Rectified Flow for Efficient Adverse-Weather LiDAR Restoration',
  doi:'https://doi.org/10.1109/lra.2026.3762839',publication_date:'2026-12-15',
  primary_location:{source:{id:'https://openalex.org/'+j.id}},type:'article',
  authorships:[{author:{display_name:'Peiyang Ni'}}],abstract_inverted_index:{Example:[0]}}
const original=F.parse('paper',JSON.stringify({results:[oa]}),robot,date,j)[0]

test('a successful OpenAlex query still checks recent registrations and merges DOI case variants',async()=>{
  const requests=[]
  const result=await F.journalUpdates(async url=>{
    requests.push(url)
    if(url.includes('openalex'))return JSON.stringify({results:[oa]})
    assert.match(url,/sort=created/)
    assert.match(url,/until-created-date:2026-12-18/)
    return cross([record('LRA.2026.3762839',16),record('early')])
  },robot,date,j)
  assert.equal(requests.length,2)
  assert.equal(result.items.length,2)
  const [early,paper]=result.items
  assert.equal(early.date,'2026')
  assert.equal(F.timelineDate(early),'2026-12-17')
  assert.equal(paper.date,original.date)
  assert.equal(paper.summary,'Example')
  assert.equal(paper.registered,'2026-12-16')
  assert.equal(F.chronological(result.items,'published')[0].title,oa.title)
})

test('online date wins over a future print issue and an unrelated late deposit cannot promote an old issue',()=>{
  const [a,b]=rows([{...record('online'),published:parts(2027,1),'published-online':parts(2026,12,16)},
    {...record('archive'),published:parts(2026,4)}])
  assert.equal(a.date,'2026-12-16')
  assert.equal(a.dateSource,'Crossref online')
  assert.equal(F.timelineDate(a),'2026-12-16')
  assert.equal(F.timelineDate(b),'2026-04')
  assert.equal(rows([record('future',19),{...record('wrong'),ISSN:['1552-3098']},
    {...record('late'),published:parts(2027)}, {...record('invalid'),created:parts(2026,2,30)}]).length,0)
})

test('a year-only DOI is not assigned a fabricated January 1 publication date',()=>{
  const early=rows([record('lra.2026.3762839')])[0]
  for(const records of [[early,{...original,date:'2026-01-01'}],[{...original,date:'2026-01-01'},early]]){
    const [merged]=F.mergePapers(records)
    assert.equal(merged.date,'2026')
    assert.equal(F.timelineDate(merged),'2026-12-17')
  }
})

test('a 1.2 cache gains recent papers exactly once and keeps dated results across a large DOI batch',()=>{
  const before={items:[original],frontier:original.date,time:1000,day:'2026-12-17'}
  const batch=rows(Array.from({length:50},(_,i)=>record('batch'+i)))
  const after=F.checked(before,batch,date,2000)
  assert.equal(after.additions.length,50)
  assert.ok(after.items.some(i=>i.url===oa.doi))
  const retry=F.checked(after,[original,...batch],date,3000)
  assert.equal(retry.additions.length,50)
  assert.deepEqual(F.checked(retry,batch,'2026-12-19',4000).additions,[])
  const cache={['journal/'+j.issn]:retry}
  const all=F.chronological(F.library([robot],cache,[],date,[],false))
  assert.equal(all[0].url,F.filter(all,{kind:'paper'})[0].url)
  assert.equal(F.timelineDate(all[0]),'2026-12-17')
})

test('partial and failed synchronization remain distinguishable from a successful empty query',async()=>{
  const partial=await F.journalUpdates(async url=>{
    if(url.includes('openalex'))return JSON.stringify({results:[oa]})
    throw new Error('offline')
  },robot,date,j)
  assert.equal(partial.items.length,1)
  assert.equal(partial.registrations,false)
  assert.equal(F.statusOf({partial:true,time:10,day:date},date),'partial')
  assert.equal(F.needsCheck({partial:true,time:10},900010),true)
  const fallback=await F.journalUpdates(async url=>{
    if(url.includes('openalex'))throw new Error('limited')
    if(url.includes('sort=created'))return cross([])
    return cross([{...record('backup'),published:parts(2026,12,14)}])
  },robot,date,j)
  assert.equal(fallback.publication,'Crossref')
  assert.equal(fallback.registrations,true)
  assert.equal(fallback.items[0].date,'2026-12-14')
})

test('bundled robotics index reproduces the screenshot and shows later DOI registrations without future leakage',()=>{
  const seeds=require('../web/papers.json')
  const pool=d=>F.library([robot],{},seeds,d,[],false)
  const displayed=F.chronological(pool(date))
  assert.equal(displayed.filter(i=>F.timelineDate(i)==='2026-12-17').length,11)
  assert.equal(displayed.filter(i=>F.timelineDate(i)==='2026-12-16').length,18)
  assert.equal(F.chronological(displayed,'published')[0].url,oa.doi)
  assert.ok(pool('2026-12-15').every(i=>F.timelineDate(i)<='2026-12-15'))
})
