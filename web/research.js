// ISSN matching and evidence extraction are local and share the WebView test path.
(function(root){
'use strict'
const F=typeof module==='undefined'?root.Feed:require('./engine')
function issn(input){
  const s=String(input||'').toUpperCase().replace(/^ISSN\s*:?\s*/,'').replace(/[\s-]/g,'')
  if(!/^\d{7}[\dX]$/.test(s)||s==='00000000')return ''
  const sum=[...s].reduce((v,n,i)=>v+(n==='X'?10:Number(n))*(8-i),0)
  return sum%11?'':s.slice(0,4)+'-'+s.slice(4)
}
function journalQueries(input){
  const code=issn(input)
  const q=encodeURIComponent(input)
  return [
    'https://api.crossref.org/journals'+(code?'/'+code:'?query='+q+'&rows=10'),
    'https://api.openalex.org/sources?filter=type:journal'+(code?',issn:'+code:'&search='+q)+'&per_page=10'
  ]
}
function journals(raw,input){
  const data=JSON.parse(raw),code=issn(input)
  const result=[],seen=new Set()
  for(const item of data.results||data.message?.items||[data.message]){
    if(!item||item.type&&item.type!=='journal')continue
    const codes=[...new Set([item.issn_l,...(item.ISSN||item.issn||[])].map(issn).filter(Boolean))]
    const name=F.clean(item.title||item.display_name,180)
    if(!name||!codes.length||(code&&!codes.includes(code))||codes.some(n=>seen.has(n)))continue
    codes.forEach(n=>seen.add(n))
    const id=String(item.id||'').match(/^https:\/\/openalex\.org\/(S\d+)$/)?.[1]||''
    result.push({issn:code||codes[0],codes,name,id,custom:true})
  }
  return result.slice(0,10)
}
function overlap(a,b){
  return !!(a.id&&a.id===b.id)||(a.codes||[a.issn]).some(v=>(b.codes||[b.issn]).includes(v))
}
function abstractQueries(item){
  const doi=item.url.match(/^https:\/\/doi\.org\/(10\.\d{4,9}\/[^?#\s]+)$/i)?.[1]
  if(!doi||doi.split('/').some(x=>x==='.'||x==='..'))return []
  const path=doi.split('/').map(encodeURIComponent).join('/')
  return ['https://api.openalex.org/works/https://doi.org/'+path+'?select=doi,abstract_inverted_index',
          'https://api.crossref.org/works/'+path]
}
function doiAbstract(item,raw){
  const data=JSON.parse(raw)
  const url=data.doi||('https://doi.org/'+data.message?.DOI)
  if(url.toLowerCase()!==item.url.toLowerCase())return ''
  return F.abstract(data.abstract_inverted_index)||F.clean(data.message?.abstract,3800)
}

// Keep whole source sentences. Never turn a resemblance, a title or a score
// into a claim of novelty. Unfinished sentences at a metadata cutoff are skipped.
function highlights(summary){
  if(!summary)return []
  const parts=summary.replace(/\s+/g,' ').trim().split(/(?<=[.!?])\s+(?=[A-Z0-9“"(])|(?<=[。！？])/u)
    .map(s=>s.trim()).filter(s=>s.length>=12&&s.length<=520&&/[.!?。！？]$/.test(s))
  const rules=[
    ['method','作者提出',/\b(?:we (?:here |also |first |further |therefore |thus |systematically )?(?:propose|present|introduce|develop|design|construct|derive|report|provide|formulate|establish|build|release|create|demonstrate|describe|investigate)|this (?:paper|work|study|article) (?:proposes|introduces|presents|develops|describes|reports|explores)|our (?:approach|method|framework|model|work|contribution) (?:uses|introduces|is|leverages|combines|integrates)|is proposed|are proposed)\b|(?:本文|本研究|我们).{0,10}(?:提出|设计|构建|开发|引入|研究|发现)/i],
    ['result','主要结果',/\b(?:outperform\w*|improves? (?:on|by|the)|achieves?|surpasses?|experiments? (?:show|demonstrate|reveal|confirm)|results? (?:show|indicate|suggest|demonstrate|reveal|confirm)|we (?:show|find|found|observe|demonstrate) that|our findings|we observed)\b|(?:结果表明|结果显示|实验发现|提升了|优于|提高了)/i],
    ['problem','研究问题',/\b(?:however|yet,|remains? (?:a |an |unclear|unknown|challenging|limited|difficult)|challenges?|limitations?|struggle\w*|suffer\w* from|is difficult|are limited|is limited|poorly understood)\b|(?:然而|挑战|难以|存在问题|受限于)/i]
  ]
  const chosen=new Map()
  for(const [type,label,re] of rules){
    const found=parts.find(s=>re.test(s)&&!chosen.has(s))
    if(found)chosen.set(found,{type,label,text:found})
  }
  return [...chosen.values()]
}
const api={issn,journalQueries,journals,overlap,abstractQueries,doiAbstract,highlights}
if(typeof module!=='undefined')module.exports=api
else root.Research=api
})(globalThis)
