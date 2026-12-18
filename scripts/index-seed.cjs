const fs=require('fs'), topics=require('../web/topics.json'), e=require('../web/engine')
const dir='.build/samples/'
const data=require('../.build/samples/seed.json')
const guide={
 ai:[1,'当 AI 也写小说，创意写作的短板在哪里？'],
 robot:[0,'让动作发光，机器人如何用皮肤感知运动？'],
 chip:[0,'导线越细，导电越好？芯片互连的新材料'],
 code:[1,'微型紫外光芯片，能让量子计算机变小吗？'],
 data:[1,'从心脏信号中寻找容易被忽略的风险线索'],
 math:[0,'用数学模型理解阿尔茨海默病的进展'],
 atom:[0,'计时能有多精确？从时钟到时间本身'],
 space:[0,'海王星轨道之外，还藏着一颗行星吗？'],
 layers:[1,'隔热与强度能否兼得？从塑料的微观结构说起'],
 flask:[0,'重新审视化学课本里沿用百年的概念'],
 bolt:[1,'太阳能材料如何挑战传统的能量转换规则？'],
 leaf:[1,'恢复温带雨林，能让洪峰低一些吗？'],
 dna:[1,'一次迟到的物种鉴定，从一份蛇类标本说起'],
 heart:[0,'饮食与情绪的关联，研究数据能告诉我们什么？'],
 brain:[1,'大脑如何应对肿瘤？探索脑内的防御机制'],
 mind:[0,'越是追求完美睡眠，为什么越容易睡不着？'],
 trend:[0,'一场金融危机如何影响一代人的成长？'],
 book:[0,'为什么一些孩子学数学更吃力？']
}
const seed=[]
for(const t of topics) {
  const articles=e.parse('article',fs.readFileSync(dir+t.id+'.xml','utf8'),t,e.day())
  const [index,cn]=guide[t.id]
  const lead=articles.splice(index,1)[0]
  console.log(t.id,cn,lead.title)
  lead.cn=cn
  const papers=e.parse('paper',fs.readFileSync(dir+t.id+'.journal','utf8'),t,e.day())
  const repos=data.filter(a=>a.topic===t.id && a.kind==='repo')
  if(!papers.length||!repos.length) throw Error(t.id)
  for(const i of [lead,...articles.slice(0,4),...papers.slice(0,5)]) {
    delete i.summary
    seed.push(i)
  }
  seed.push(...repos)
}
fs.writeFileSync('web/seed.json',JSON.stringify(seed))
