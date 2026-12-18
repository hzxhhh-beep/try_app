const test=require('node:test')
const assert=require('node:assert/strict')
const F=require('../web/engine')
const paper=(id,date)=>({kind:'paper',url:'https://doi.org/10.1109/'+id,date})
const day='2026-12-16'
const initial=[paper('A','2026-12-15')]
const rows=[paper('a','2026-12-15'),paper('B','2026-12-15'),paper('C',day),paper('old','2026-11-22')]

test('sort all papers before slicing pages and keep imprecise dates last in their period',()=>{
  const dates=['2026','2026-12-14','2026-12','2025-12-25','','2026-12-16','2026-02-30']
  const records=dates.map((date,i)=>paper(i,date))
  const sorted=F.chronological(records)
  assert.deepEqual(sorted.slice(0,2).map(x=>x.date),['2026-12-16','2026-12-14'])
  assert.deepEqual(sorted.slice(2,5).map(x=>x.date),['2026-12','2026','2025-12-25'])
  assert.deepEqual(F.chronological(records,'oldest').slice(0,3).map(x=>x.date),
    ['2025-12-25','2026-12-14','2026-12-16'])
  assert.deepEqual(records.map(x=>x.date),dates)
})

test('first check, DOI case, same-date discoveries, backfill, page changes and rollover',()=>{
  const first=F.checked(undefined,initial,day,1000)
  assert.deepEqual(first.additions,[])
  assert.equal(F.statusOf(first,day),'baseline')
  const second=F.checked(first,rows,day,2000)
  const expected=[F.identity(rows[2]),F.identity(rows[1])]
  assert.deepEqual(second.additions,expected)
  const partial=F.checked(second,rows.slice(0,1),day,3000)
  assert.deepEqual(partial.additions,expected)
  const repeated=F.checked(partial,rows,day,4000)
  assert.deepEqual(repeated.additions,expected)
  assert.deepEqual(F.checked(repeated,rows,'2026-12-17',5000).additions,[])
})

test('upgrade from previous cache, failed update and successful retry',()=>{
  const legacy={items:initial,day:'2026-12-15',time:1000}
  const failed={...legacy,failedAt:2000}
  assert.equal(F.statusOf(failed,day),'failed')
  assert.equal(F.needsCheck(failed,2000+14*60000),false)
  assert.equal(F.needsCheck(failed,2000+15*60000),true)
  const recovered=F.checked(failed,rows,day,1000000,[rows[1]])
  assert.deepEqual(recovered.additions,[F.identity(rows[2])])
  assert.equal(F.statusOf(recovered,day),'checked')
})
