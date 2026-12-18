'use strict'
const $=s=>document.querySelector(s)
const root=$('#root'),overlay=$('#overlay'),F=Feed
const esc=s=>String(s??'').replace(/[&<>"']/g,v=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[v]))
const labels={paper:'期刊',conf:'会议',article:'科普',repo:'GitHub'}
const confYears={CVPR:2026,ICCV:2025,ICML:2025,ICRA:2026,DAC:2026,KDD:2026}
let off=read('excluded',[]), news=read('news',false)
const R=Research
let custom=read('customJournals',[]),sourceDraft=[],matches=[],lookupToken=0
function attachCustom(){
 for(const t of topics){
   const builtin=t.journals.filter(j=>!j.custom)
   t.journals=builtin.concat(custom.filter(j=>j.topic===t.id&&!builtin.some(b=>R.overlap(b,j))))
 }
}
const pages={home:'今日简报',save:'我的收藏',history:'阅读记录'}
const android=!!window.Yanzhou, windows=!!window.chrome?.webview
let tid=0, pending=new Map()
window.hostResult=(id,ok,data)=>{
  const p=pending.get(id)
  if(!p)return
  clearTimeout(p.timer);pending.delete(id)
  if(ok)p.resolve(data)
  else p.reject(new Error(data))
}
if(windows) window.chrome.webview.addEventListener('message',e=>{
  const a=e.data
  window.hostResult(a.id,a.ok,a.data)
})
function call(op,payload={}) {
  return new Promise((resolve,reject)=>{
    const id=++tid,msg=JSON.stringify({id,op,...payload})
    if(!windows&&!android) return reject(new Error('请在研舟应用中使用此功能'))
    const timer=setTimeout(()=>window.hostResult(id,false,'请求超时'),op==='configure'?90000:26000)
    pending.set(id,{resolve,reject,timer})
    if(android) window.Yanzhou.post(msg)
    else window.chrome.webview.postMessage(msg)
  })
}
function read(k,fallback){
  try {return JSON.parse(localStorage.getItem(k))??fallback} catch {return fallback}
}
function write(k,v){
  try {localStorage.setItem(k,JSON.stringify(v));return true}
  catch {toast('本地空间不足，部分数据未保存');return false}
}
let toastTimer
function toast(msg) {
  $('#toast').textContent=msg
  $('#toast').classList.add('show')
  clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),3000)
}
let topics=[],byId={},seed=[],guides={},prefs=read('topics',[]),draft=[],picked=false
let saved=read('saved',[]),historyItems=read('read',[]),cache=read('journalCache',{})
let settings={enabled:false,time:'08:00',startup:false,permitted:true}
let page='home',topic='',kind='',query='',unread=false,round=0,modal='',detail=null
let date=F.day(),loading=false,progress='',results=[],version=0,openedAt=0
let running=null,featured=[],limit=32,searchIndex=null
const getTopic=id=>byId[id]?.name||''
const marked=i=>saved.some(x=>x.url===i.url)
function tone(id) {return ['blue','teal','orange','purple','pink','green'][topics.findIndex(t=>t.id===id)%6]}
function button(action,name,label,cls='',extra='') {
  return `<button class="ib ${cls}" data-act="${action}" title="${label}" aria-label="${label}" ${extra}>${icon(name)}</button>`
}
function selectTopics(){
  picked=true;draft=prefs.slice()
  root.innerHTML=`<div class="setup">
    <header>${brand()}${prefs.length?button('cancel','close','取消修改'):''}</header>
    <div class="welcome"><canvas></canvas><div><h1>${prefs.length?'管理研究方向':'你对哪些研究方向感兴趣？'}</h1>
    <p>选择 1 至 6 个方向，每天精选期刊论文、会议论文与开源项目。</p></div></div>
    <div class="grid">${topics.map(t=>`<button class="choice ${tone(t.id)}" data-act="choose" data-id="${t.id}">
      <span class="glyph">${icon(t.id,24)}</span><span><b>${t.name}</b><small>${t.hint}</small></span><i>${icon('tick',14)}</i></button>`).join('')}</div>
    <div class="dock"><div><div class="picked"></div>
    <button data-act="confirm" class="primary">${prefs.length?'保存方向':'生成我的简报'}${icon('arrow',18)}</button></div></div>
  </div>`
  refreshChoice()
  paint()
  window.scrollTo(0,0)
}
function refreshChoice(){
  document.querySelectorAll('.choice').forEach(btn=>{
    btn.setAttribute('aria-pressed',draft.includes(btn.dataset.id))
  })
  $('.picked').innerHTML=`已选择 <strong>${draft.length}</strong> / 6 <span>随时可以调整</span>`
  $('.dock .primary').disabled=!draft.length
}
function paint() {
  const c=$('canvas')
  if(c)scene(c,!picked)
}

const orderChoices={newest:'最新优先',published:'按发表日',oldest:'最早优先',daily:'每日精选'}
let order=read('paperOrder','newest'),savedOrder='saved',onlyNew=false,onlyPushed=false
if(!Object.prototype.hasOwnProperty.call(orderChoices,order))order='newest'
const stamp=ms=>{
  if(!ms)return '尚未检查'
  const d=new Date(ms)
  return (F.day(d)===date?'':F.day(d)+' ')+F.pad(d.getHours())+':'+F.pad(d.getMinutes())
}
function dateLabel(i){
 if(F.byRegistration(i))return 'DOI 登记 '+i.registered
 if(!i?.date)return '暂无日期'
 return i.date.length===4?i.date+' 年':i.date
}
function dateDetails(i){
 if(i.kind!=='paper')return ''
 const source=i.dateSource==='Crossref online'?'Crossref · 在线发表':i.dateSource||'期刊索引'
 const note=F.byRegistration(i)?'当前索引缺少具体发表日，最新优先按 DOI 登记日排列。':''
 return `<div class="dateDetails">发表日期　${esc(dateLabel({date:i.date}))} · ${esc(source)}
   ${i.registered?`<br>DOI 登记　${esc(i.registered)} · Crossref`:''}
   ${note?`<small>${note}</small>`:''}</div>`
}
function relevantJobs(){
 const tasks=F.jobs(topic?[byId[topic]]:selectedTopics(),off,news)
 if(kind==='conf'||onlyPushed)return []
 return tasks.filter(j=>j.k===(kind||'paper'))
}
function status(jobs=relevantJobs()){
 if(loading&&jobs.length)return progress||'正在检查…'
 if(onlyPushed)return '本次推送'
 if(!jobs.length)return '会议索引随版本更新'
 const entries=jobs.map(j=>cache[j.key])
 const failed=entries.filter(e=>e?.failedAt).length
 const ok=entries.filter(e=>e?.time&&!e.failedAt)
 const mostRecent=Math.max(0,...ok.map(e=>e.time))
 if(failed===jobs.length)return '检查失败 · 使用离线内容'
 if(failed)return `${failed} 个来源检查失败`
 if(entries.some(e=>e?.partial))return '部分数据未同步'
 if(!mostRecent)return '尚未联网检查'
 if(ok.length<jobs.length)return '部分来源尚未检查'
 if(entries.some(e=>e.day!==date))return '部分来源待检查'
 return stamp(mostRecent)+' 已检查'
}
function newIds(){
 const jobs=F.jobs(topic?[byId[topic]]:selectedTopics(),off,false)
 return new Set(jobs.filter(j=>j.k==='paper').flatMap(j=>{
   const entry=cache[j.key]
   return entry?.day===date?entry.additions||[]:[]
 }))
}
function reportLine(){
 const tasks=relevantJobs()
 const vals=tasks.map(j=>cache[j.key])
 const isPaper=!kind||kind==='paper'
 const canCompare=vals.some(e=>e?.day===date&&!e.baseline&&!e.failedAt)
 const complete=vals.length&&vals.every(e=>e?.day===date&&!e.failedAt&&!e.partial)
 const caution=!loading&&vals.some(e=>e?.failedAt||e?.partial)
 const count=isPaper&&!onlyPushed?newIds().size:0
 let message=''
 if(count)message=`<button class="newCount ${onlyNew?'active':''}" data-act="new">${onlyNew?'查看全部':'今日新增 '+count+' 篇'}${icon('next',13)}</button>`
 else if(isPaper&&complete&&!loading)message=`<span class="notice">${canCompare?'今日暂无新增':'首次同步'}</span>`
 return `<button data-act="sources" class="state ${caution?'warn':''}">${icon('clock',14)} ${esc(status(tasks))}${icon('next',13)}</button>${message}`
}
function orderControl(){
 const value=page==='save'?savedOrder:order
 const opts=page==='save'?{saved:'收藏顺序',newest:'最新优先',oldest:'最早优先'}:orderChoices
 return `<label class="order">${icon('sort',16)}<select aria-label="内容排序" id="order">${Object.entries(opts).map(([id,label])=>`<option value="${id}" ${id===value?'selected':''}>${label}</option>`).join('')}</select>${icon('down',13)}</label>`
}
function nav(){
  const links=Object.keys(pages).map(id=>`<button class="navitem ${page===id&&!topic?'active':''}" data-act="page" data-id="${id}">${icon(id)}<span>${pages[id]}</span>${id==='save'&&saved.length?`<small>${saved.length}</small>`:''}</button>`).join('')
  return `<aside>${brand()}<nav>${links}</nav>
    <div class="subhead">我的方向${button('topics','tune','管理研究方向')}</div>
    <div class="sideTopics">${prefs.map(id=>`<button data-act="topic" data-id="${id}" class="navitem ${tone(id)} ${topic===id?'active':''}">${icon(id,18)}${getTopic(id)}</button>`).join('')}</div>
    <button class="navitem notif" data-act="settings">${icon('bell')}推送设置<small>${settings.enabled?settings.time:'未开启'}</small></button>
  </aside><nav class="bottom">${links}<button class="navitem" data-act="topics">${icon('grid')}研究方向</button></nav>`
}
function displayDate() {
  const d=new Date(date+'T12:00:00')
  return `${d.getMonth()+1} 月 ${d.getDate()} 日　星期${'日一二三四五六'[d.getDay()]}`
}
function shell(reset=true) {
  picked=false
  root.innerHTML=`${nav()}<main>
    <header class="bar"><div><div class="date">${displayDate()}</div><h1>${topic?getTopic(topic):pages[page]}</h1></div>
    <div class="tools"><label class="search">${icon('search',18)}<input type="search" maxlength="80" placeholder="搜索标题、作者或项目" aria-label="搜索" value="${esc(query)}"></label>
      ${button('search','search','搜索','mob')}${button('refresh','refresh','更新推荐',loading?'spin':'')}
      ${button('settings','bell','推送设置',settings.enabled?'on':'')}</div></header>
    <div class="mTopics">${page==='home'&&prefs.length>1?['',...prefs].map(id=>`<button class="${topic===id?'sel':''}" data-act="topic" data-id="${id}">${getTopic(id)||'全部方向'}</button>`).join(''):''}</div>
    <div id="feed"></div></main>`
  if(query) $('.bar').classList.add('searching')
  $('.search input').oninput=e=>{query=e.target.value;limit=32;renderFeed()}
  renderFeed()
  if(reset) window.scrollTo(0,0)
}
function badge(item) {
  return `<span class="badge ${item.kind}">${icon(item.kind,15)}${labels[item.kind]}</span>`
}
function bookmark(item,index){
 return `<button data-act="mark" data-i="${index}" class="ib mark ${marked(item)?'marked':''}" aria-label="${marked(item)?'取消收藏':'收藏'}" title="${marked(item)?'取消收藏':'收藏'}">${icon('save',20,marked(item))}</button>`
}
function meta(item,withDate=true) {
 const bits=[]
 if(item.kind==='repo'){
   if(item.lang)bits.push(`<span class="lang">${esc(item.lang)}</span>`)
   if(item.stars)bits.push(`<span>${icon('star',14)} ${Number(item.stars).toLocaleString()}</span>`)
 }else bits.push(`<span>${esc(shortName(item.source))}</span>`)
 if(withDate&&item.date&&item.kind!=='paper')bits.push(`<time>${item.kind==='repo'?'更新于 ':''}${esc(item.date)}</time>`)
 if(item.origin==='seed') bits.push('内置选读')
 if(item.origin==='cached') bits.push('缓存')
 return bits.join('<em>·</em>')
}
function hero(item,isNew){
 const label=isNew?'今日新增':order==='daily'?'每日精选':order==='oldest'?'最早发表':'最新论文'
 return `<section class="hero" data-act="detail" data-i="0" role="button" tabindex="0">
   <canvas></canvas><div class="heroText">
   <div class="over">${icon('ai',16)} <span>${label}</span> <i></i> ${esc(shortName(item.source))}</div>
   <h2>${esc(item.cn||item.title)}</h2>
   <div class="heroInfo">${getTopic(item.topic)}　·　${labels[item.kind]}${item.date?'　·　'+esc(dateLabel(item)):''}${item.origin==='seed'?'　·　内置选读':item.origin==='cached'?'　·　缓存':''}</div>
   <button class="heroRead">阅读详情 ${icon('arrow',16)}</button></div>
   ${bookmark(item,0)}</section>`
}
function card(item,i,readSet,isNew) {
 const subtitle=item.cn?item.title:item.by||item.summary
 return `<article class="${readSet.has(item.url)?'visited':''}" data-act="detail" data-i="${i}" role="button" tabindex="0">
   <div class="row">${badge(item)}<span>${getTopic(item.topic)}</span>${item.date?`<time datetime="${esc(F.timelineDate(item))}" class="${F.byRegistration(item)?'registration':''}">${item.kind==='repo'?'更新 ':''}${esc(dateLabel(item))}</time>`:''}${isNew?'<small class="newBadge">新增</small>':''}${readSet.has(item.url)?'<small>已读</small>':''}</div>
   <h3>${esc(item.cn||item.title)}</h3>${subtitle?`<p>${esc(subtitle)}</p>`:''}
   <div class="meta">${meta(item,false)}</div>${bookmark(item,i)}</article>`
}

function renderFeed(){
 if(picked)return
 const home=page==='home'
 const ids=topic?[topic]:prefs
 const searching=home&&!!query.trim()
 const daily=home&&order==='daily'&&!searching&&!onlyNew&&!onlyPushed
 const papersFirst=home&&!searching&&!daily&&!onlyPushed
 const additions=home?newIds():new Set()
 const readSet=new Set(historyItems.map(i=>i.url))
 let all=page==='history'?historyItems:saved
 let latest='',registered=''
 if(home){
   if(!searchIndex)searchIndex=F.library(ids.map(id=>byId[id]),cache,seed,date,off,news)
   const enabled=new Set(venueOptions().filter(v=>!off.includes(v.code)).map(v=>v.code))
   const pins=featured.filter(i=>(enabled.has(i.venue)||i.kind==='repo')&&ids.includes(i.topic)&&F.safe(i.url)&&i.date<=date&&F.timelineDate(i)<=date)
   if(onlyPushed&&!pins.length){onlyPushed=false;renderFeed();return}
   all=daily?edition(ids,round):searchIndex
   if(pins.length){
     const byUrl=new Map(all.map(i=>[F.identity(i),i]))
     for(const i of pins)if(!byUrl.has(F.identity(i)))byUrl.set(F.identity(i),i)
     all=onlyPushed?pins.map(i=>byUrl.get(F.identity(i))):[...byUrl.values()]
   }
   if(onlyNew)all=all.filter(i=>i.kind==='paper'&&additions.has(F.identity(i)))
   all=all.map(i=>guides[i.url]?{...i,cn:guides[i.url]}:i)
 }
 const term=query.trim().toUpperCase()
 const expanded=term.startsWith('IEEE T')?term.slice(5):term
 const exact=term&&venueOptions().find(v=>!v.conf&&shortName(v.label).replace('IEEE ','')===expanded)
 const filtered=F.filter(all,{topic,query:exact?.code||query,read:readSet,unread})
 const main=papersFirst?filtered.filter(F.scholarly):filtered
 results=kind?F.filter(filtered,{kind}):main
 const sort=home?order:page==='save'?savedOrder:'history'
 if(home){
   for(const i of results){
     if(i.date&&(!latest||i.date>latest)&&(kind||F.scholarly(i)))latest=i.date
     if(i.kind==='paper'&&i.registered&&i.registered<=date&&i.registered>registered)registered=i.registered
   }
 }
 if(!onlyPushed&&(sort==='oldest'||sort==='newest'||sort==='published'||(home&&!daily)))results=F.chronological(results,sort)
 const showHero=daily&&!kind&&!unread&&results[0]?.venue
 const keys=['',...F.kinds.filter(k=>all.some(i=>i.kind===k)||kind===k)]
 const tabs=keys.map(k=>`<button class="tab ${kind===k?'sel':''}" data-act="kind" data-id="${k}">${labels[k]||(papersFirst?'全部论文':'全部')}<small>${k?filtered.filter(x=>x.kind===k).length:main.length}</small></button>`).join('')
 const blank=page==='save'?'点击推荐旁的书签，把感兴趣的内容收藏在这里。':page==='history'?'打开推荐详情后，阅读记录会显示在这里。':'试试其他关键词，或切换内容类型。'
 const stampText=kind==='repo'?'项目最近更新':kind==='conf'?'最新会议':kind==='article'?'最新文章':'已收录 · 最新发表'
 const overview=home&&!kind&&!searching&&!daily&&!onlyPushed&&!onlyNew&&!unread&&latest
 const special=onlyNew||onlyPushed
 const anyFilter=query||kind||unread||special
 const info=home?`<div class="freshness ${overview?'overview':''}">
    ${overview?'<canvas></canvas>':''}
    ${latest?`<div class="datePair"><span class="latest">${stampText} <time>${esc(dateLabel({date:latest}))}</time></span>
      ${registered?`<span class="lastRegistration">最近 DOI 登记 <time>${esc(registered)}</time></span>`:''}</div>`:''}
    <div class="checkLine" role="status">${reportLine()}</div></div>`:''
 $('#feed').innerHTML=`${info}${showHero?hero(results[0],additions.has(F.identity(results[0]))):''}
    ${home?`<div class="sourceLine"><button data-act="venues">${icon('tune',15)} 期刊与会议 <strong>${venueOptions().filter(v=>!off.includes(v.code)).length}</strong> ${icon('next',14)}</button>
    ${special?`<button class="exitFilter" data-act="all">${onlyPushed?'本次推送':'今日新增'} ${icon('close',15)}</button>`:orderControl()}</div>`:''}
    <div class="filters"><div>${tabs}</div>
    ${home?`<button class="unread ${unread?'sel':''}" data-act="unread" aria-pressed="${unread}"><i>${icon('tick',12)}</i>只看未读</button>`:page==='save'?orderControl():''}</div>
    ${searching?`<p class="matches">已选来源中找到 ${results.length} 条结果</p>`:''}
    <div class="list">${results.length?results.slice(0,limit).map((item,i)=>showHero&&i===0?'':card(item,i,readSet,additions.has(F.identity(item)))).join(''):
    `<div class="blank">${icon(page==='home'?'search':page,38)}<h3>${anyFilter?'没有匹配的内容':'这里还没有内容'}</h3><p>${anyFilter?'调整搜索词或清除筛选后再试。':blank}</p>
    <button class="light" data-act="reset">${anyFilter?'清除筛选':'返回今日简报'}</button></div>`}</div>
    ${results.length>limit?'<button class="light more" data-act="more">加载更多</button>':''}
    ${home&&!searching?`<footer><button data-act="sources">查看来源状态</button>${daily?`<button data-act="round">${icon('refresh',15)} 换一批</button>`:''}</footer>`:''}`
 paint()
}
function clearFilters(){kind='';query='';unread=false;onlyNew=false;onlyPushed=false;round=0;limit=32;searchIndex=null}
function toPage(p,id=''){
  page=p;topic=id;clearFilters();shell()
}
function show(type,html){
  openedAt=window.scrollY
  modal=type
  overlay.innerHTML=`<div class="shade"><section class="panel ${type}" role="dialog" aria-modal="true">${button('dismiss','close','关闭','close')}${html}</section></div>`
  document.body.classList.add('locked')
  $('.shade').onclick=e=>{if(e.target===$('.shade')) dismiss()}
}
function dismiss(){
 if(!modal)return
 const redraw=modal==='detail'
 overlay.innerHTML='';modal='';detail=null;document.body.classList.remove('locked')
 if(redraw){
   if(!picked)shell(false)
   window.scrollTo(0,openedAt)
 }
}
function view(i){
  if(F.scholarly(i)&&!i.summary){
    const prior=historyItems.find(item=>item.url===i.url&&item.summary)
    if(prior)i.summary=prior.summary
  }
  detail=i
  historyItems=[i,...historyItems.filter(h=>h.url!==i.url)].slice(0,180)
  write('read',historyItems)
  show('detail',`<div class="row">${badge(i)}${getTopic(i.topic)}</div>
   <h2>${esc(i.cn||i.title)}</h2>
   ${i.cn?`<p class="original">${esc(i.title)}</p>`:''}
   ${i.venue?`<div class="venueName">${esc(i.source)}${i.kind==='conf'?' '+esc(i.date.slice(0,4)):' · ISSN '+esc(i.venue)}</div>`:''}
   ${dateDetails(i)}
   ${i.kind==='conf'?'':`<div class="meta">${meta(i)}</div>`}${i.by?`<p class="authors">作者（节选）　${esc(i.by)}</p>`:''}
   <div class="summary">${summaryHtml(i)}</div>
   <div class="address">${esc(i.url)}</div>
   <div class="actions"><button class="primary" data-act="open">${i.kind==='repo'?'打开 GitHub':'查看原文'}${icon('out',18)}</button>${isCvf(i)?'<button class="light" data-act="pdf">PDF</button>':''}${button('copy','copy','复制链接')}${bookmark(i,-1)}</div>`)
  if(F.scholarly(i)&&!i.summary)loadAbstract(i)
}
function summaryHtml(i){
 if(!F.scholarly(i))return i.summary?`<b>${i.kind==='repo'?'项目简介':'文章摘要'}</b><p>${esc(i.summary)}</p>`:'<p>本条仅收录索引，完整内容请查看原文。</p>'
 if(!i.summary)return '<p role="status">正在查找论文摘要与创新点…</p>'
 const lines=R.highlights(i.summary)
 const cards=lines.map(({type,label,text})=>`<div class="evidence ${type}"><b>${label}</b>
 <p>${esc(text).replace(/(\d+(?:\.\d+)?(?:%|×|倍))/g,'<mark>$1</mark>')}</p></div>`).join('')
 if(!cards)return `<b>论文摘要</b><small class="hint">未识别到明确的贡献或结果陈述，以下为摘要原文。</small><p>${esc(i.summary)}</p>`
 return `<div class="insightHead">${icon('ai',18)}<b>创新点与研究要点</b></div>
 <small class="hint">从摘要自动摘录原句，供快速阅读。创新性需结合原文判断。</small>
 ${cards}<details class="fullText"><summary>展开论文摘要</summary><p>${esc(i.summary)}</p></details>`
}
function toggleMark(i) {
  const remove=marked(i)
  if(!remove&&saved.length>=400)return toast('收藏已达 400 条，请先整理收藏')
  const next=remove?saved.filter(a=>a.url!==i.url):[i,...saved]
  if(!write('saved',next))return
  saved=next
  if(detail) $('.panel .mark').outerHTML=bookmark(i,-1)
  else {
   if(page==='save')renderFeed()
   else document.querySelectorAll('.mark').forEach(b=>{
     if(results[b.dataset.i]?.url===i.url)b.outerHTML=bookmark(i,b.dataset.i)
   })
   const count=$('aside [data-id="save"]')
   count?.querySelector('small')?.remove()
   if(count&&saved.length)count.insertAdjacentHTML('beforeend',`<small>${saved.length}</small>`)
  }
  toast(remove?'已取消收藏':'已加入我的收藏')
}

function toggle(key,title,desc,val) {
  return `<label class="setting"><span><b>${title}</b><small>${desc}</small></span><input type="checkbox" id="${key}" ${val?'checked':''}></label>`
}
async function readSettings(){
 if(windows||android) {
  try{settings=JSON.parse(await call('settings'))}catch{toast('无法读取本机推送设置')}
 }
}
async function settingsPanel() {
 await readSettings()
 show('settings',`<h2>推送设置</h2>
   ${toggle('enabled','每日研究简报','每天按设定时间推送一次，没有新论文时也会推荐已有内容。',settings.enabled)}
   <label class="setting"><span><b>推送时间</b><small>使用设备当地时间</small></span><input id="time" type="time" value="${settings.time}"></label>
   ${windows?toggle('startup','登录 Windows 后启动','启动时在系统托盘运行。',settings.startup):''}
   <div id="reminderInfo">${reminderInfo()}</div>
   <p class="help">${android?'测试通知只检查显示权限。若定时提醒延迟，请允许后台运行和自启动，避免强行停止。':'关闭窗口会保留托盘图标。退出或关机期间无法提醒，当天重开时会补发。'}</p>
   <div class="setting"><button data-act="sources" class="text">查看数据源与隐私 ${icon('next',15)}</button></div>
   <div class="actions"><button data-act="apply" class="primary">保存设置</button><button data-act="test" class="light">测试通知</button></div>`)
}
function reminderInfo(){
 if(!android)return settings.last?`<small>上次提交　${esc(settings.last)}</small>`:''
 const precise=settings.enabled?settings.precise&&settings.exact:settings.exact
 const warnings=[settings.error,!settings.permitted&&'系统通知未开启',settings.restricted&&'系统限制了后台运行'].filter(Boolean)
 return `<div class="schedule">
   <b>${precise?'准时提醒':'普通提醒 · 系统可能延迟'}</b>
   <span>下次计划　${settings.enabled?settings.next?stamp(settings.next):'未安排':'未开启'}</span>
   <span>上次提交　${settings.posted?stamp(settings.posted):esc(settings.last)||'暂无记录'}</span>
   ${warnings.map(s=>`<span class="warn">${esc(s)}</span>`).join('')}
   <div>${!settings.exact?'<button class="text" data-act="exact">允许闹钟和提醒</button>':''}
   ${!settings.permitted?'<button class="text" data-act="permissions">通知权限</button>':''}
   <button class="text" data-act="appSettings">应用设置</button></div></div>`
}
window.refreshReminder=async()=>{
 if(modal!=='settings')return
 await readSettings()
 if($('#reminderInfo'))$('#reminderInfo').innerHTML=reminderInfo()
}

function selectedTopics(){return prefs.map(id=>byId[id])}
function activeJobs(){return F.jobs(selectedTopics(),off,news)}
function edition(ids,rotation=0){return F.digest(ids.map(id=>byId[id]),cache,seed,date,rotation,off,news)}
function prune(){
 const keys=new Set(activeJobs().map(j=>j.key))
 cache=Object.fromEntries(Object.entries(cache).filter(([k])=>keys.has(k)))
 persistIndex()
}
function venueOptions(){
 const items=new Map()
 for(const t of selectedTopics()){
   t.confs.forEach(v=>items.set(v,{code:v,label:v+' '+confYears[v],conf:true}))
   t.journals.forEach(v=>items.set(v.issn,{code:v.issn,label:v.name,custom:v.custom,topic:t.id}))
 }
 return [...items.values()].sort((a,b)=>Boolean(b.conf)-Boolean(a.conf))
}
function venuePanel(){
 sourceDraft=custom.slice()
 const list=draftOptions()
 show('venues',`<h2>期刊与会议</h2><p class="help">按研究方向列出正式来源。只推荐勾选的刊物与会议，开源项目单独推荐。</p>
   <details class="importBox"><summary>＋ 导入期刊</summary>
     <div class="lookup"><input id="journalQuery" aria-label="期刊名称或 ISSN" maxlength="150" placeholder="期刊名称或 ISSN"><button data-act="lookup" class="light">查找</button></div>
     <label>加入方向<select id="journalTopic">${selectedTopics().map(t=>`<option value="${t.id}" ${t.id===topic?'selected':''}>${esc(t.name)}</option>`).join('')}</select></label>
     <small>可用英文刊名或八位刊号。选中后点下方「保存来源」生效。</small>
     <div id="lookupResults" role="status"></div>
   </details>
   <div class="presets"><button data-act="preset" data-id="all">全选</button>
   ${list.some(v=>v.label.startsWith('IEEE Transactions'))?'<button data-act="preset" data-id="ieee">仅 IEEE Trans.</button>':''}
   ${list.some(v=>v.conf)?'<button data-act="preset" data-id="conf">仅会议</button>':''}
   <button data-act="preset" data-id="clear">清空</button></div>
   <div id="venueList"></div>
   ${toggle('news','附加科普文章','来自 ScienceDaily，默认关闭。',news)}
   <div class="actions"><button data-act="venues-save" class="primary">保存来源</button></div>`)
 renderVenues(off)
}
function draftOptions(){
 return [...sourceDraft.filter(j=>prefs.includes(j.topic)).map(j=>({code:j.issn,label:j.name,custom:true,topic:j.topic})),
   ...venueOptions().filter(v=>!v.custom)]
}
const disabledVenues=()=>[...document.querySelectorAll('.venue input:not(:checked)')].map(b=>b.value)
function renderVenues(disabled){
 $('#venueList').innerHTML=draftOptions().map(v=>`<div class="venueItem"><label class="venue"><input type="checkbox" value="${esc(v.code)}" ${disabled.includes(v.code)?'':'checked'}>
     <span>${esc(v.label)}<small>${v.custom?'已导入 · '+getTopic(v.topic)+' · ':''}${v.conf?'会议论文集':(shortName(v.label)===v.label?'':esc(shortName(v.label))+'　·　')+'ISSN '+esc(v.code)}</small></span></label>
     ${v.custom?`<button class="text" data-act="removeJournal" data-id="${esc(v.code)}">移除</button>`:''}</div>`).join('')
}
async function lookupJournal(){
 const out=$('#lookupResults'),input=$('#journalQuery').value.trim()
 if(!out)return
 const token=++lookupToken,code=R.issn(input)
 matches=[]
 if(input.length<2||(/^(\s*issn\s*:?)?[\d\sX-]+$/i.test(input)&&!code)){
   out.textContent='请检查刊名或 ISSN，刊号应为八位且校验码正确。';return
 }
 out.textContent='正在检索期刊…'
 let ok=false
 for(const url of R.journalQueries(input)){
   try{
     const rows=R.journals(await call('get',{url}),input)
     if(token!==lookupToken||!out.isConnected)return
     ok=true
     if(rows.length){matches=rows;break}
   }catch{}
   if(token!==lookupToken||!out.isConnected)return
 }
 if(!matches.length&&code)matches=[{name:'ISSN '+code,issn:code,codes:[code],custom:true,id:'',unverified:true}]
 if(!matches.length){out.textContent=ok?'未查到刊名，请换用英文全称或 ISSN。':'检索服务暂不可用，可用 ISSN 直接添加。';return}
 out.innerHTML=matches.map((j,i)=>`<button data-act="addJournal" data-i="${i}"><span>${esc(j.name)}<small>${j.unverified?'未核实刊名，保存后将按刊号检索':j.codes.join(' / ')}</small></span>＋</button>`).join('')
}
function addJournal(i){
 const j=matches[i]
 if(!j)return
 const existing=sourceDraft.find(a=>R.overlap(j,a))||selectedTopics().flatMap(t=>t.journals).find(a=>!a.custom&&R.overlap(j,a))
 if(existing){
   if(existing.custom&&!prefs.includes(existing.topic))return toast('已添加到「'+getTopic(existing.topic)+'」，请先选中该研究方向')
   const box=document.querySelector('.venue input[value="'+existing.issn+'"]')
   if(box)box.checked=true
   toast('该刊已在列表中，已勾选')
 }else{
   if(sourceDraft.length>=40)return toast('最多导入 40 本期刊，请移除不需要的刊物')
   sourceDraft.unshift({...j,topic:$('#journalTopic').value})
   renderVenues(disabledVenues().filter(code=>code!==j.issn))
   toast('已添加，点击「保存来源」后生效')
 }
 $('.importBox').open=false
 $('#journalQuery').value='';$('#lookupResults').textContent=''
}
function saveVenues(){
 const disabled=disabledVenues()
 if(!document.querySelector('.venue input:checked'))return toast('请至少选择一个学术来源')
 if(!write('customJournals',sourceDraft))return
 custom=sourceDraft.slice();attachCustom()
 featured=[]
 off=disabled;news=$('#news').checked
 write('excluded',off);write('news',news);write('attempt',0)
 version++;running=null;loading=false
 syncTopics();prune();dismiss();toPage('home');refresh()
}
function sources(){
 const entries=activeJobs().map(({k,key,j,t})=>{
   const entry=cache[key]
   const label=j?j.name:getTopic(t.id)+' · '+labels[k]
   const state=F.statusOf(entry,date)
   const newest=F.chronological(entry?.items||[],'published')[0]
   const registered=(entry?.items||[]).map(i=>i.registered||'').sort().pop()
   const summary={checked:'已检查',baseline:'首次同步',pending:'待检查',failed:'检查失败',partial:'部分同步',stale:'上次缓存'}
   const last=entry?.time?'上次成功 '+stamp(entry.time):'暂无成功记录'
   const when=entry?.failedAt?stamp(entry.failedAt)+' 失败 · '+last:last
   const added=entry?.day===date?entry.additions?.length:0
   return `<div class="statusRow"><span><b>${esc(label)}</b><small>${esc(when)}</small>
     ${newest?`<small>${k==='repo'?'项目更新':'最新发表'} ${esc(dateLabel({date:newest.date}))}${added?' · 今日新增 '+added+' 篇':''}</small>`:''}
     ${j&&entry?.time?`<small>发表索引　${esc(entry.publication||'未同步')}<br>DOI 登记　${entry.registrations?'Crossref':'未同步'}${registered?' · '+esc(registered):''}</small>`:''}
     </span><small class="sourceState ${state}">${summary[state]}</small></div>`
 }).join('')
 const existing=$('.sourceList')
 if(existing){existing.innerHTML=entries;return}
 show('sources',`<h2>来源检查与隐私</h2>
 <p class="help">日期来自当前列表。缺少具体发表日时，“最新优先”会用同年或同月的 DOI 登记日排序，并标注“DOI 登记”。选择“按发表日”可只按发表时间排序。登记日按 Crossref 的 UTC 日期显示。</p>
 <p class="help">“今日新增”统计今天首次发现、排序日期不早于该刊上次最新记录的论文。首次同步、旧记录补录和会议轮换不计入。检查时间代表读取索引的时间，数据库收录可能滞后。</p>
 <button class="light" data-act="refresh">立即检查</button>
 <div class="sourceList">${entries}</div>
 <p class="help">期刊按 ISSN 和来源核验。每次同步合并 OpenAlex 发表索引和 Crossref 近 45 天最多 50 条登记记录，按 DOI 去重。发表索引不可用时尝试 Crossref 的发表记录。部分同步时仍会保留缓存。</p>
 <p class="help">会议索引随版本更新。只标年份的论文排在同年日期明确的论文之后。CVPR、ICCV 取自 CVF，ICML 来自 PMLR，ICRA、DAC 和 KDD 来自 OpenAlex 收录的会议论文。</p>
 <p class="help">GitHub 按学科主题筛选活跃仓库，科普文章来自可选的 ScienceDaily。来源暂不可用时显示缓存或内置选读。</p>
 <p class="help">检索期刊会向 Crossref 或 OpenAlex 发送刊名或刊号。打开详情时，应用可能按 DOI 或论文页获取摘要。研究要点在本机抽取，收藏、历史和设置保存在本机。原文链接会在浏览器打开。</p>
 `)
}
function syncTopics(){
 if(!android)return
 const preview=activeJobs().filter(v=>v.j).map(v=>cache[v.key]?.items?.[0]).filter(Boolean)
   .slice(0,80).map(({topic,kind,title,url,source,venue,date,registered,dateSource})=>({topic,kind,title,url,source,venue,date,registered,dateSource}))
 const journals=custom.map(({id,issn,name,topic})=>({id,issn,name,topic,custom:true}))
 call('topics',{ids:prefs.join(','),excluded:off.join(','),custom:journals,preview}).catch(()=>toast('同步推送方向失败，请重新打开应用'))
}
function shortName(src){
 if(src.startsWith('IEEE Transactions on ')){
   const rest=src.slice(21)
   if(rest.startsWith('Very Large'))return 'IEEE TVLSI'
   return 'IEEE T'+rest.replaceAll('-',' ').split(' ').filter(w=>/^[A-Z]/.test(w)).map(w=>w[0]).join('')
 }
 return src
}
function isCvf(i){return i.url.startsWith('https://openaccess.thecvf.com/content/')}
async function loadAbstract(i){
 const publisher=isCvf(i)||i.url.startsWith('https://proceedings.mlr.press/v267/')
 let value=[...historyItems,...saved].find(a=>a.url===i.url&&a.summary)?.summary
 for(const url of publisher?[i.url]:R.abstractQueries(i)){
   if(value||detail!==i)break
   try{
     const raw=await call('get',{url})
     const result=publisher?F.clean(raw.match(/<div[^>]*\bid=["']abstract["'][^>]*>([\s\S]+?)<\/div>/i)?.[1],3800):R.doiAbstract(i,raw)
     if(result.length>60)value=result
   }catch{ /* Bibliographic information and the publisher link stay available. */ }
 }
 if(detail!==i)return
 if(!value){
   $('.summary').innerHTML='<b>暂未获取到摘要</b><p>目前只有文献索引，无法可靠提取创新点。可查看原文或稍后再试。</p><button class="text" data-act="retryAbstract">重新获取摘要</button>'
   return
 }
 i.summary=value
 $('.summary').innerHTML=summaryHtml(i)
 write('read',historyItems)
 const old=saved.find(a=>a.url===i.url)
 if(old){old.summary=value;write('saved',saved)}
}
async function applySettings(btn) {
 const time=$('#time').value
 if(!/^\d{2}:\d{2}$/.test(time))return toast('请选择推送时间')
 btn.disabled=true
 try{
   settings=JSON.parse(await call('configure',{time,enabled:$('#enabled').checked,startup:!!$('#startup')?.checked}))
   if(android&&settings.enabled&&(!settings.exact||settings.error||settings.restricted)){
     $('#reminderInfo').innerHTML=reminderInfo()
     shell(false)
     toast(settings.error||'时间已保存，请检查下方的系统权限')
     return
   }
   dismiss();shell(false)
   toast(settings.enabled?'已设置每天 '+settings.time+' 推送':'已关闭每日推送')
 }catch(e){toast(e.message)}
 finally{btn.disabled=false}
}
function showProgress(){
 const el=$('.checkLine')
 if(el)el.innerHTML=reportLine()
 const b=$('[data-act="refresh"].ib')
 if(b)b.classList.toggle('spin',loading)
}
// Serialize Crossref requests across journal workers. A failed channel does
// not cancel the other index, and an old selection cannot update a new one.
let crossrefQueue=Promise.resolve()
function getRecords(url,token){
 if(!url.startsWith('https://api.crossref.org/'))return call('get',{url})
 const task=crossrefQueue.then(()=>{
   if(token!==version)throw new Error('订阅已变更')
   return call('get',{url})
 })
 crossrefQueue=task.catch(()=>{}).then(()=>new Promise(resolve=>setTimeout(resolve,280)))
 return task
}
function persistIndex(){
 try{localStorage.setItem('journalCache',JSON.stringify(cache))}
 catch{
   // Bibliography stays available if the device has no space for abstracts.
   const small=Object.fromEntries(Object.entries(cache).map(([key,group])=>[key,
     {...group,items:group.items?.map(i=>i.kind==='paper'?{...i,summary:''}:i)}]))
   write('journalCache',small)
 }
}
async function refresh(force=false,quiet=false){
 if(!prefs.length||(!android&&!windows))return
 if(running)return running
 if(date!==F.day()){dateCheck();return running}
 const token=version,d=date
 const jobs=activeJobs()
  .filter(j=>force||F.needsCheck(cache[j.key],Date.now())||
    (j.j&&cache[j.key]?.time&&cache[j.key].registrations===undefined&&!cache[j.key].failedAt))
  .sort((a,b)=>Number(b.t.id===topic)-Number(a.t.id===topic)||Number(!!b.j)-Number(!!a.j))
 if(!jobs.length)return
 const last=read('attempt',0)
 const upgrading=jobs.some(j=>j.j&&cache[j.key]?.time&&cache[j.key].registrations===undefined&&!cache[j.key].failedAt)
 if(!force&&!upgrading&&Date.now()-last<120000&&F.day(new Date(last))===d)return
 if(force&&Date.now()-last<12000&&last<=Date.now())return toast('刚刚刷新过，请稍后再试')
 write('attempt',Date.now())
 let done=0,success=0,partial=0,lastRender=0
 const total=jobs.length
 loading=true
 progress='正在检查…'
 showProgress()
 async function work(){
  while(jobs.length&&token===version){
   const {t,k,key,j}=jobs.shift()
   let items=[],channels
   try{
     if(j){
       channels=await F.journalUpdates(url=>getRecords(url,token),t,d,j)
       items=channels.items
     }else{
       items=F.parse(k,await call('get',{url:F.requests(t,d)[k]}),t,d)
     }
   }catch{ /* Keep the last usable result on request or decoding failure. */ }
   if(token===version){
     if(items.length){
       // The 1.2 installation never saw the supplemental DOI records bundled
       // with 1.3. Count them once if a live check confirms them after upgrade.
       const migrated=cache[key]?.time&&cache[key].registrations===undefined
       const known=j?seed.filter(i=>i.venue===j.issn&&(!migrated||!i.dateSource)):[]
       const next=F.checked(cache[key],items,d,Date.now(),known)
       if(channels){
         next.publication=channels.publication
         next.registrations=channels.registrations
         next.partial=!channels.publication||!channels.registrations
         if(next.partial)partial++
       }
       cache[key]=next
       success++
     }else cache[key]={...cache[key],failedAt:Date.now()}
     searchIndex=null
     progress=`正在检查 ${++done} / ${total}`
     if(modal==='sources')sources()
     if(!picked&&page==='home'&&!modal&&window.scrollY<50&&Date.now()-lastRender>1200){
       renderFeed();lastRender=Date.now()
     }
     showProgress()
   }
  }
 }
 running=Promise.all(Array.from({length:Math.min(4,total)},work)).finally(()=>{
   if(token!==version)return
   loading=false;running=null;progress='';searchIndex=null
   persistIndex()
   syncTopics()
   if(!picked&&page==='home'&&modal!=='detail')renderFeed()
   if(modal==='sources')sources()
   showProgress()
   if(!quiet&&!picked){
     if(!success)toast('来源暂时不可用，已保留离线内容')
     else if(success<total||partial)toast('部分数据未同步，点检查状态查看详情')
     else if(force)toast('已完成检查')
   }
 })
 return running
}
function dateCheck(){
 const now=F.day()
 if(now===date)return
 date=now;round=0;version++;running=null;loading=false;featured=[];onlyPushed=false;onlyNew=false;searchIndex=null
 if(!picked&&!modal)shell(false)
 refresh(false,true)
}
window.onDaily=async()=>{
 dateCheck()
 refresh(false,true)
 const items=edition(prefs)
 const lead=items.find(F.scholarly)||items[0]
 if(lead&&windows)await call('daily',{title:getTopic(lead.topic)+' · '+(guides[lead.url]||lead.title),offline:lead.origin!=='online'})
}
async function loadFeatured(){
 if(!android)return
 try{featured=JSON.parse(await call('featured'))}catch{featured=[]}
}
window.openDaily=async()=>{
 if(!prefs.length)return
 await loadFeatured()
 dismiss()
 page='home';topic='';clearFilters();onlyPushed=featured.length>0;shell()
 refresh(false,true)
}
window.handleBack=()=>{
 if(modal)dismiss()
 else if(picked&&prefs.length)shell()
 else if(!picked&&(query||kind||unread||onlyPushed||onlyNew||$('.bar')?.classList.contains('searching'))) {clearFilters();shell()}
 else if(!picked&&(page!=='home'||topic))toPage('home')
 else return false
 return true
}
async function action(b) {
 const {act,id,i}=b.dataset
 switch(act) {
  case 'topics':selectTopics();break
  case 'cancel':shell();break
  case 'choose':
    if(draft.includes(id))draft=draft.filter(x=>x!==id)
    else if(draft.length<6)draft.push(id)
    else toast('最多选择 6 个方向，可取消一个再试')
    refreshChoice();break
  case 'confirm':{
    if(!draft.length)return
    const first=!prefs.length
    prefs=draft.slice()
    write('topics',prefs)
    if(!venueOptions().some(v=>!off.includes(v.code))){off=[];write('excluded',off)}
    syncTopics()
    version++;running=null;loading=false
    prune();write('attempt',0)
    toPage('home')
    refresh()
    if(first)toast('可在「期刊与会议」挑选来源，点铃铛设置推送')
    break
  }
  case 'page':toPage(id);break
  case 'topic':toPage('home',id);break
  case 'kind':kind=id;limit=32;renderFeed();break
  case 'more':limit+=32;renderFeed();break
  case 'unread':unread=!unread;limit=32;renderFeed();break
  case 'new':{
    const enabled=!onlyNew
    clearFilters();onlyNew=enabled;shell();break
  }
  case 'all':clearFilters();shell();break
  case 'search':
    if($('.bar').classList.toggle('searching'))$('.search input').focus()
    else {query='';$('.search input').value='';renderFeed()}
    break
  case 'round':round++;renderFeed();window.scrollTo(0,0);break
  case 'reset':
    if(query||unread||kind||onlyNew||onlyPushed){clearFilters();shell()}else toPage('home')
    break
  case 'detail':view(results[i]);break
  case 'mark':toggleMark(i==='-1'?detail:results[i]);break
  case 'dismiss':dismiss();break
  case 'venues':venuePanel();break
  case 'lookup':await lookupJournal();break
  case 'addJournal':addJournal(i);break
  case 'removeJournal':
    sourceDraft=sourceDraft.filter(j=>j.issn!==id)
    renderVenues(disabledVenues());break
  case 'retryAbstract':
    $('.summary').innerHTML=summaryHtml(detail)
    await loadAbstract(detail);break
  case 'venues-save':saveVenues();break
  case 'preset':{
    const opts=draftOptions()
    document.querySelectorAll('.venue input').forEach((box,index)=>{
      const v=opts[index]
      box.checked=id==='all'||(id==='conf'&&v.conf)||(id==='ieee'&&v.label.startsWith('IEEE Transactions'))
    })
    break
  }
  case 'pdf':if(isCvf(detail))await call('open',{url:detail.url.replace('/html/','/papers/').replace(/\.html$/,'.pdf')});break
  case 'open':if(F.safe(detail.url))await call('open',{url:detail.url});break
  case 'copy':await call('copy',{url:detail.url});toast('链接已复制');break
  case 'settings':await settingsPanel();break
  case 'apply':await applySettings(b);break
  case 'test':await call('test');toast('测试通知已提交，请查看系统通知');break
  case 'permissions':await call('permissions');break
  case 'exact':case 'appSettings':await call(act);break
  case 'sources':sources();break
  case 'refresh':
    if(modal)dismiss()
    if(loading)return toast('正在更新，请稍候')
    await refresh(true);break
 }
}
document.addEventListener('change',e=>{
 if(e.target.id!=='order')return
 if(page==='save')savedOrder=e.target.value
 else {order=e.target.value;write('paperOrder',order)}
 limit=32;round=0;renderFeed()
 window.scrollTo(0,0)
})
document.addEventListener('input',e=>{
 if(e.target.id==='journalQuery'){
   lookupToken++;matches=[];$('#lookupResults').textContent=''
 }
})
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-act]')
 if(b)action(b).catch(e=>toast(e.message))
})
document.addEventListener('keydown',e=>{
 if(e.key==='Enter'&&e.target.id==='journalQuery')lookupJournal()
 if(e.key==='Escape')window.handleBack()
 if(e.key==='Enter'&&e.target.matches('[role=button]'))e.target.click()
 if(e.ctrlKey&&e.key==='f'&&!picked&&!modal){e.preventDefault();$('.bar').classList.add('searching');$('.search input').focus()}
})
async function init(){
 const loaded=await Promise.all(['topics','seed','papers','library'].map(async f=>(await fetch(f+'.json')).json()))
 topics=loaded[0];seed=loaded[1].concat(loaded[2],loaded[3])
 byId=Object.fromEntries(topics.map(t=>[t.id,t]))
 custom=custom.filter(j=>j?.custom&&byId[j.topic]&&R.issn(j.issn)===j.issn&&typeof j.name==='string')
 attachCustom()
 guides=Object.fromEntries(seed.filter(i=>i.cn).map(i=>[i.url,i.cn]))
 prefs=prefs.filter(id=>byId[id])
 await readSettings()
 if(prefs.length){
   await loadFeatured()
   syncTopics()
   shell()
   refresh(false,true)
 }else selectTopics()
 if(android||windows)await call('ready')
 setInterval(()=>{
   dateCheck()
   if(!document.hidden&&!picked&&!modal&&prefs.length)refresh(false,true)
 },60000)
 document.addEventListener('visibilitychange',()=>{
   if(!document.hidden) {
     dateCheck()
     if(modal==='settings')window.refreshReminder()
     if(prefs.length&&!picked)refresh(false,true)
   }
 })
 window.addEventListener('resize',paint)
}
init().catch(e=>{root.innerHTML=`<div class="blank"><h2>研舟启动遇到问题</h2><p>${esc(e.message)}</p></div>`})
