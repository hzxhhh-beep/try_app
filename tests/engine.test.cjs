const test=require('node:test')
const assert=require('node:assert/strict')
const F=require('../web/engine')
const topics=require('../web/topics.json')
const papers=[...require('../web/papers.json'),...require('../web/library.json')]
const seeds=[...papers,...require('../web/seed.json')]
const [cv,ai,chip]=topics
const now='2026-12-16'
test('Every indexed paper links to a supported venue, with no duplicate URLs',()=>{
  assert.equal(new Set(papers.map(i=>i.url)).size,papers.length)
  const journals=new Set(topics.flatMap(t=>t.journals.map(j=>j.issn)))
  assert.ok(journals.size>=60)
  for(const i of papers){
    assert.ok(i.title&&i.source&&i.venue&&F.safe(i.url))
    if(i.kind==='paper')assert.ok(journals.has(i.venue)&&i.url.startsWith('https://doi.org/10.'))
    if(i.venue==='CVPR')assert.match(i.url,/^https:\/\/openaccess\.thecvf\.com\/content\/CVPR2026\/html\/.*_CVPR_2026_paper\.html$/)
    if(i.venue==='ICCV')assert.match(i.url,/^https:\/\/openaccess\.thecvf\.com\/content\/ICCV2025\/html\/.*_ICCV_2025_paper\.html$/)
    if(i.venue==='ICML')assert.match(i.url,/^https:\/\/proceedings\.mlr\.press\/v267\//)
  }
})
test('All subjects have a research-first offline digest and matching repositories',()=>{
  for(const t of topics){
    const items=F.digest([t],{},seeds,now)
    assert.equal(items[0].kind,'paper')
    assert.ok(items.every(i=>i.topic===t.id&&i.kind!=='article'))
    assert.ok(items.some(i=>i.kind==='repo'))
    for(const j of t.journals)assert.ok(items.some(i=>i.venue===j.issn),j.name)
    for(const c of t.confs)assert.ok(items.some(i=>i.venue===c),c)
  }
})
test('Selection, archive search, daily rotation, and no workshops',()=>{
  const off=[...cv.journals.map(v=>v.issn),'ICCV']
  const day=date=>F.digest([cv],{},seeds,date,0,off)
  const rows=day(now)
  assert.ok(rows.every(i=>i.venue==='CVPR'||i.kind==='repo'))
  assert.deepEqual(day(now),rows)
  assert.notEqual(day('2026-12-17')[0].url,rows[0].url)
  assert.notEqual(F.digest([cv],{},seeds,now,1,off)[0].url,rows[0].url)
  const library=F.library([cv],{},seeds,now,off,false)
  assert.equal(F.filter(library,{query:'cvpr'}).length,4042)
  assert.equal(F.filter(library,{query:'iccv'}).length,0)
  assert.ok(F.filter(library,{query:'segmentation'}).length>30)
  assert.equal(F.filter(rows,{unread:true,read:new Set(rows.map(x=>x.url))}).length,0)
})
test('Multi-topic daily list remains distinct and balances sources',()=>{
  const list=F.digest([cv,ai,chip],{},seeds,now)
  assert.equal(new Set(list.map(i=>i.url)).size,list.length)
  assert.ok(list.filter(i=>i.kind==='paper'||i.kind==='conf').length>list.length*.65)
  const tasks=F.jobs([cv,ai],[],false)
  assert.equal(tasks.filter(j=>j.key==='journal/0162-8828').length,1)
  assert.ok(tasks.every(a=>a.k!=='article'))
})
test('Live results must match the selected journal, dates and official DOI',()=>{
  const j=cv.journals[0]
  const content={title:'A long paper title about image segmentation',publication_date:now,doi:'https://doi.org/10.1109/example',
    primary_location:{source:{id:'https://openalex.org/'+j.id}},type:'article',authorships:[{author:{display_name:'A'}}],abstract_inverted_index:{two:[1],one:[0]}}
  const raw=JSON.stringify({results:[content,{...content,type:'erratum'},{...content,publication_date:'2099-01-01'},
    {...content,doi:'https://doi.org/10.48550/arxiv.2601.00010'},{...content,primary_location:{source:{id:'https://openalex.org/S1'}}}]})
  const items=F.parse('paper',raw,cv,now,j)
  assert.equal(items.length,1)
  assert.equal(items[0].summary,'one two')
  assert.equal(items[0].source,j.name)
  const cross={ISSN:[j.issn],published:{'date-parts':[[2026,11,9]]},DOI:'10.1109/example',title:[content.title],author:[{family:'B'}]}
  assert.equal(F.parse('backup',JSON.stringify({message:{items:[cross,{...cross,ISSN:['1234-5678']}]}}),cv,now,j).length,1)
})
test('Bad URLs and untrusted paper links cannot be opened',()=>{
  for(const u of ['https://github.com.example.com','http://doi.org/a','https://user@doi.org/a','javascript:alert(1)','file:///temp','https://example.org','https://doi.org:999/a'])assert.equal(F.safe(u),false)
})
test('Repository data and science feeds are separate from academic content',()=>{
 const r={full_name:'org/repo',html_url:'https://github.com/org/repo',pushed_at:now,stargazers_count:200,language:'Java'}
 assert.equal(F.parse('repo',JSON.stringify({items:[r,{...r,archived:true},{...r,fork:true}]}),cv,now).length,1)
 const xml='<item><title>Computer vision &amp; images</title><link>https://www.sciencedaily.com/releases/demo</link><pubDate>Tue, 15 Dec 2026 12:00:00 GMT</pubDate></item>'
 const news=F.parse('article',xml,cv,now)
 assert.equal(news[0].title,'Computer vision & images')
 assert.equal(news[0].kind,'article')
})
