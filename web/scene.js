/* Procedural lake at dawn and at night. Draw at device resolution. */
function scene(canvas,night) {
 if(!canvas) return
 const w=canvas.clientWidth,h=canvas.clientHeight
 if(!w||!h) return
 const ratio=Math.min(2,window.devicePixelRatio||1)
 canvas.width=w*ratio; canvas.height=h*ratio
 const c=canvas.getContext('2d')
 c.scale(ratio,ratio)
 const S=Math.min(h,w*.62),sunX=w-(w<510?.16:.185)*w,sunY=h*.38,r=S*.128,water=h*.73
 const grad=(x1,y1,x2,y2,colors)=>{
  let g=c.createLinearGradient(x1,y1,x2,y2)
  colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col))
  return g
 }
 let seed=3245
 function rand(){seed=seed*16807%2147483647; return seed/2147483647}
 function circle(x,y,r,color){
  c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()
 }
 function line(x,y,X,Y,col,width=1){
  c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.strokeStyle=col;c.lineWidth=width;c.stroke()
 }
 c.fillStyle=grad(0,0,0,h,night?['#142650','#31559a','#7b92d0','#eab5ad','#445e9b']:['#d3e7ff','#e4efff','#fff2dd','#ffc7a4','#e8eefe'])
 c.fillRect(0,0,w,h)
 if(night)for(let i=0;i<w/3;i++)circle(rand()*w,rand()*water,rand()*.95,'rgba(255,255,255,'+rand()*.9+')')
 let g=c.createRadialGradient(sunX,sunY,1,sunX,sunY,S*.5)
 g.addColorStop(0,night?'#ffc88a8c':'#ffe8c8');g.addColorStop(1,'#ffd69400')
 circle(sunX,sunY,S*.5,g)
 for (let j=1;j<=3;j++){
  c.strokeStyle=night?'#fff6e123':'#ffffff80'
  c.beginPath();c.arc(sunX,sunY,r*j*1.6,0,Math.PI*2);c.stroke()
 }
 circle(sunX,sunY,r,grad(0,sunY-r,0,sunY+r,night?['#fffbdf','#ffdb98']:['#ffb987','#ff8455']))
 for(let i=0;i<26;i++){
   let y=h*(.25+rand()*.39),x=sunX+S*(rand()-.55)*1.8
   line(x,y,x+rand()*S*.42,y,'#fff4e230',rand()*2)
 }
 function ridge(j,x) {
   const n=(x-sunX)/S,f=j*1.7
   return water-S*((.215+.13*Math.sin(n*7+f)+.055*Math.sin(n*16+f)+.022*Math.sin(n*33+f)+
    .011*Math.sin(n*110)+rand()*.009)*(1-.77*Math.exp(-n*n*26))+.09-.071*j)
 }
 const colors=night?['#757ba8','#535f96','#344c82','#192f5b']:['#c1cde4','#95b1d5','#648ac2','#355e9b']
 for(let j=0;j<4;j++) {
   c.beginPath();c.moveTo(0,water)
   for(let x=0;x<=w;x++)c.lineTo(x,Math.min(water,ridge(j,x)))
   c.lineTo(w,water);c.closePath()
   c.fillStyle=grad(0,.35*h,0,water,[colors[j],colors[j],colors[j]+'ba'])
   c.fill()
 }
 c.fillStyle=grad(0,water,0,h,night?['#7985b5','#364f81','#14294f']:['#c1d9f6','#dfedff','#edf4ff'])
 c.fillRect(0,water,w,h-water)
 for(let i=0;i<740;i++){
  const y=water+rand()*(h-water),x=rand()*w
  line(x,y,x+rand()*18,y,rand()<.48?'#fff6ec33':'#3059a41a',.8)
 }
 for(let i=0;i<86;i++){
  const k=rand(),x=sunX+(rand()-.55)*r*(.6+3*k)
  const y=water+(h-water)*k
  line(x,y,x+2+rand()*r*.75,y,'rgba(255,228,167,'+(.95-k*.9)*rand()+')',1+rand())
 }
 c.save()
 c.translate(sunX-S*.2,h*.848);c.scale(S/260,S/260)
 function path(d,col){c.fillStyle=col;c.fill(new Path2D(d))}
 path('M-28 0 Q5 2 31 -5 L20 6H-18Z','#132547')
 path('M-4 -4 L-3 -67 Q-14 -35 -24 -4Z','#fffdf3')
 path('M0 -5 L0 -58 Q20 -36 22 -8Z',night?'#ffcc92':'#fff9ef')
 line(-2,-70,-2,0,'#1c345c',1.5)
 for(let i=0;i<23;i++) {
   let y=rand()*36+8,x=rand()*28-16
   line(x,y,x+rand()*16,y,'rgba(255,244,226,'+(1-y/46)*.65+')',2)
 }
 c.restore()
 for(let i=0;i<5;i++){
   let x=sunX-S*(.24+rand()*.47),y=h*(.13+rand()*.25),s=3+rand()*4
   c.beginPath();c.moveTo(x-s,y);c.quadraticCurveTo(x-s/2,y,x,y+3);c.quadraticCurveTo(x+2,y-2,x+s,y-2)
   c.strokeStyle=night?'#202f57':'#466493';c.lineWidth=1.25;c.stroke()
 }
 const flat=night?'#14264d':'#f1f6ff'
 let fade=grad(0,0,w,0,[flat,flat,flat+'f6',flat+'a5',flat+'00',flat+'00'])
 if(w<560)fade=grad(0,0,w,0,[flat,flat+'fa',flat+'da',flat+'46',flat+'00'])
 c.fillStyle=fade;c.fillRect(0,0,w,h)
}
