const test=require('node:test')
const assert=require('node:assert/strict')
const F=require('../web/engine')
const R=require('../web/research')
const j={name:'Pattern Recognition',issn:'0031-3203',custom:true,id:''}
const cv={...require('../web/topics.json')[0],journals:[j],confs:[]}
const date='2026-12-17'
test('ISSN accepts X and compact form but rejects wrong check digits',()=>{
  assert.equal(R.issn('ISSN 00313203'),j.issn)
  assert.equal(R.issn('2162-237x'),'2162-237X')
  assert.equal(R.issn('0031-3204'),'')
  assert.equal(R.issn('00000000'),'')
  assert.equal(R.issn('0031-3203/../'),'')
  assert.match(R.journalQueries(j.name)[0],/query=Pattern%20Recognition/)
})
test('journal search validates aliases, rejects non-journals and coalesces duplicate results',()=>{
  const raw=JSON.stringify({message:{items:[{title:'One',ISSN:['1054-6618','1555-6212']},
    {title:'Two',ISSN:['1555-6212']},{title:'Missing',ISSN:[]}]}})
  const rows=R.journals(raw,'pattern')
  assert.equal(rows.length,1)
  assert.ok(R.overlap(rows[0],{issn:'1555-6212'}))
  assert.equal(R.journals(raw,j.issn).length,0)
  assert.equal(R.journals(JSON.stringify({results:[{type:'repository',display_name:'X',issn:[j.issn]}]}),j.issn).length,0)
})
test('custom source without OpenAlex ID is verified by source type and ISSN',()=>{
  const entry={primary_location:{source:{type:'journal',issn:[j.issn]}},type:'article',
    title:'A contribution to machine vision research',publication_date:date,doi:'https://doi.org/10.1234/test',
    authorships:[{author:{display_name:'Test'}}]}
  const raw=JSON.stringify({results:[entry]})
  const items=F.parse('paper',raw,cv,date,j)
  assert.equal(items.length,1)
  assert.equal(F.parse('paper',raw,cv,date,{...j,issn:'0162-8828'}).length,0)
  assert.equal(F.parse('paper',raw,cv,date,{...j,custom:false}).length,0)
  const cache={['journal/'+j.issn]:F.checked(null,items,date,5)}
  assert.equal(F.library([cv],cache,[],date,[],false)[0].source,j.name)
  assert.equal(F.library([cv],cache,[],date,[j.issn],false).length,0)
  assert.equal(F.digest([cv],cache,[],date)[0].venue,j.issn)
})
test('render extracts only complete source sentences, preserving numbers and wording',()=>{
  const summary='However, existing systems struggle in fog. We propose a depth estimator. Results show an improvement of 3.14%. We propose a truncated'
  const lines=R.highlights(summary)
  assert.deepEqual(lines.map(x=>x.type),['method','result','problem'])
  assert.ok(lines.every(x=>summary.includes(x.text)))
  assert.match(lines[1].text,/3\.14%/)
  assert.equal(R.highlights('Only a paper title').length,0)
  assert.equal(R.highlights('').length,0)
  assert.equal(R.highlights('我们提出一种改进的视觉跟踪算法。实验结果表明该方法提升了准确度。').length,2)
})
test('abstract lookup must match DOI and preserve source text',()=>{
  const item={url:'https://doi.org/10.1234/ABC'}
  assert.equal(R.abstractQueries(item).length,2)
  assert.deepEqual(R.abstractQueries({url:'https://example.org/10.1234/abc'}),[])
  const raw=JSON.stringify({message:{DOI:'10.1234/abc',abstract:'<p>Existing evidence.</p>'}})
  assert.equal(R.doiAbstract(item,raw),'Existing evidence.')
  assert.equal(R.doiAbstract({url:item.url+'x'},raw),'')
})
