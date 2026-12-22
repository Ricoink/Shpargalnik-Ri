import {isProgram,legacyId} from './program.mjs'
const demos={
 'limit-point':'limit','limit-uniqueness-boundedness':'limit',continuity:'jump','one-sided-infinity-limit':'jump',
 derivative:'tangent','rolle-lagrange':'lagrange',extrema:'extrema','continuous-segment':'root',
 'taylor-remainders':'taylor','taylor-standard':'taylor',primitive:'integral',asymptotes:'asymptote','graph-study':'asymptote',
 'limit-definition':'limit','limit-unique':'limit','limit-bounded':'limit','continuity-point':'jump','discontinuities':'jump','one-sided':'jump',
 'derivative-definition':'tangent','tangent-normal':'tangent','differentiability':'tangent','differential':'diff','differential-approximation':'diff',
 'rolle':'rolle','lagrange':'lagrange','closed-intermediate':'root','monotonicity':'extrema','monotonicity-chart':'extrema','fermat':'extrema',
 'first-derivative-test':'extrema','convexity':'extrema','inflection':'extrema','asymptote-method':'asymptote','antiderivative':'integral',
 'taylor-peano':'taylor','taylor-lagrange':'taylor','maclaurin-exp-trig':'taylor','taylor-compute':'taylor','taylor-approximation':'taylor',
 'graph-sketch':'asymptote'
}
const problems={
 'exercise-39':[x=>x+4/x**2,[0],x=>x,[[2,3],[-Math.cbrt(4),0]]],
 'exercise-40':[x=>x+1/(x-1),[1],x=>x,[[0,-1],[2,3]]],
 'exercise-41':[x=>x-5+17/(x+3),[-3],x=>x-5,[-3-Math.sqrt(17),-3+Math.sqrt(17)].map(x=>[x,2*x-2])],
 'exercise-42':[x=>Math.exp(x+1)/(x+1),[-1],()=>0,[[0,Math.E]]],
 'exercise-43':[x=>Math.log(x/(x+2))+1,[-2,0],()=>1,[[2/(Math.E-1),0]]],
 'exercise-44':[x=>(1+1/x)**2,[0],()=>1,[[-1,0]]],
 'exercise-45':[x=>4*x/(x+1)**2,[-1],()=>0,[[1,1],[0,0]]]
}
const sliders={
 limit:['Допуск ε',0.1,3,0.1,1],jump:['Значение f(0)',-3,3,.1,1],tangent:['Шаг h',.01,2,.01,1.3],diff:['Приращение dx',.01,2,.01,1],
 rolle:['Точка c',-2,2,.05,-1],lagrange:['Точка c',-1,3,.05,0],root:['Уровень C',-2,2,.1,1],
 extrema:['Аргумент x',-2,2,.05,.5],integral:['Постоянная C',-3,3,.1,1],taylor:['Степень n',0,13,1,3]
}
export function graph(skill,card,pack){
  if(isProgram(pack))card=card?.replace(/^exam-problem-/,'exercise-')
  else if(pack.packId!==legacyId)return ''
  const id=problems[card]?card:demos[skill]
  if(!id)return ''
  const s=sliders[id]
  return `<details class="demo" data-demo="${id}"><summary>Интерактивный график</summary><div class="figure stack">
  <canvas aria-label="График функции"></canvas>
  ${s?`<label>${s[0]} <b></b><input type="range" min="${s[1]}" max="${s[2]}" step="${s[3]}" value="${s[4]}"></label>`:''}
  <div class="between"><div class="row"><button data-zoom="1.4">+</button><button data-zoom=".7142857">−</button><button data-zoom="0">Сброс</button></div><output></output></div><div class="legend"></div>
  </div></details>`
}
const round=x=>Number(x.toFixed(3))
export function bindGraphs(){
  for(const el of document.querySelectorAll('.demo')){
    const canvas=el.querySelector('canvas'),ctx=canvas.getContext('2d'),id=el.dataset.demo,slider=el.querySelector('input')
    let zoom=1,ox=0,oy=0,scale,drag
    function render(){
      if(!el.open||!canvas.offsetWidth)return
      const w=canvas.offsetWidth,h=canvas.offsetHeight,r=devicePixelRatio
      canvas.width=w*r;canvas.height=h*r;ctx.scale(r,r)
      const u=Number(slider?.value)
      if(slider)el.querySelector('b').textContent=' = '+u
      const navy='#21684f',red='#bf5c29',blue='#5154bb',grid='#dce7de'
      scale=(problems[id]?16:30)*zoom
      const X=x=>w/2+(x-ox)*scale,Y=y=>h/2-(y-oy)*scale
      const text=(x,y,t,color='#47675a')=>{ctx.fillStyle=color;ctx.font='12px Segoe UI';ctx.fillText(t,x,y)}
      function line(x1,y1,x2,y2,color=red,dash=false,width=1.6){
        ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash?[5,4]:[])
        ctx.beginPath();ctx.moveTo(X(x1),Y(y1));ctx.lineTo(X(x2),Y(y2));ctx.stroke()
      }
      function dot(x,y,color=red,open=false){
        ctx.beginPath();ctx.arc(X(x),Y(y),4.6,0,Math.PI*2);ctx.strokeStyle=color;ctx.lineWidth=2;ctx.setLineDash([])
        ctx.fillStyle=open?'white':color;ctx.fill();ctx.stroke()
      }
      const dx=w/2/scale,dy=h/2/scale
      const l=ox-dx,a=ox+dx,b=oy-dy,t=oy+dy,step=2**Math.ceil(Math.log2(24/scale))
      for(let x=Math.ceil(l/step)*step;x<=a;x+=step){line(x,b,x,t,grid,false,1);if(x)text(X(x)+3,Y(0)+14,round(x))}
      for(let y=Math.ceil(b/step)*step;y<=t;y+=step){line(l,y,a,y,grid,false,1);if(y)text(X(0)+4,Y(y)-3,round(y))}
      line(l,0,a,0,'#92a59e');line(0,b,0,t,'#92a59e')
      function plot(f,color=navy,dash=false){
        ctx.lineWidth=dash?1.6:2.5;ctx.strokeStyle=color;ctx.setLineDash(dash?[6,4]:[]);ctx.beginPath()
        let prev=NaN
        for(let i=0;i<w;i++){
          const y=Y(f(l+i/scale))
          if(Number.isFinite(y)&&Math.abs(y)<h*4){
            if(Math.abs(y-prev)<h*.7)ctx.lineTo(i,y);else ctx.moveTo(i,y)
          }
          prev=y
        }
        ctx.stroke()
      }
      let caption=''
      if(problems[id]||id==='asymptote'){
        const [fn,vertical,slant,points]=problems[id]||problems['exercise-39']
        vertical.forEach(x=>line(x,b,x,t,red,true));plot(slant,red,true);plot(fn)
        for(const [x,y] of points){dot(x,y);text(X(x)+7,Y(y)-9,'('+round(x)+'; '+round(y)+')')}
        caption='Пунктиром отмечены асимптоты. Перетащи график, чтобы увидеть другие участки.'
      }else if(id==='limit'){
        const d=u/2
        ctx.fillStyle='#5785eb24';ctx.fillRect(0,Y(u),w,2*u*scale)
        ctx.fillStyle='#d9952529';ctx.fillRect(X(-d),0,2*d*scale,h)
        plot(x=>2*x);dot(0,0,red,true)
        caption='Для f(x) = 2x при x → 0 достаточно δ = ε/2 = '+round(d)+'. Внутри золотой полосы график остаётся в голубой. Точка 0 исключена.'
      }else if(id==='jump'){
        plot(x=>x+.5,navy);dot(0,.5,navy,true);dot(0,u)
        caption='Оба односторонних предела равны 0,5. '+(u===.5?'Функция непрерывна.':'Разрыв устраним. Установи f(0) = 0,5.')
      }else if(id==='tangent'||id==='diff'){
        plot(x=>x*x);plot(x=>2*x-1,red,true);plot(x=>(2+u)*(x-1)+1,blue)
        dot(1,1);dot(1+u,(1+u)**2,blue);line(1+u,1+2*u,1+u,(1+u)**2,red)
        caption='y = x². Наклон секущей '+round(2+u)+', касательной 2. Приращение Δy = '+round(2*u+u*u)+', дифференциал dy = '+round(2*u)+'.'
      }else if(id==='rolle'||id==='lagrange'){
        const k=id==='rolle'?0:1
        plot(x=>x*x/2);plot(x=>k*x+2-k*k/2,blue)
        plot(x=>u*x-u*u/2,red,true);dot(u,u*u/2)
        for(let x of [k-2,k+2])dot(x,x*x/2,blue)
        caption='Наклон хорды '+k+', касательной '+u+'. '+(u===k?'Они параллельны.':'Подбери c, чтобы наклоны совпали.')
      }else if(id==='root'){
        plot(x=>x**3);plot(()=>u,red,true);dot(Math.cbrt(u),u)
        caption='Функция x³ принимает значение C при x ≈ '+round(Math.cbrt(u))+'.'
      }else if(id==='integral'){
        plot(x=>x*x/2,blue,true);plot(x=>x*x/2+u);caption='F(x) = x²/2 + C. При любом сдвиге производная равна x.'
      }else if(id==='taylor'){
        plot(Math.sin)
        plot(x=>{let s=0,v=x;for(let i=1;i<=u;i+=2){s+=v;v*=-x*x/((i+1)*(i+2))}return s},red,true)
        caption='Зелёным показан sin x, пунктиром — многочлен Маклорена до степени '+u+'.'
      }else{
        plot(x=>x**3-3*x);plot(x=>3*x*x-3,blue,true);dot(u,u**3-3*u)
        caption='y = x³ − 3x. Пунктиром показана производная. f′(x) = '+round(3*u*u-3)+'. '+(Math.abs(u)===1?'Экстремум.':Math.abs(u)<1?'Функция убывает.':'Функция возрастает.')
      }
      el.querySelector('.legend').textContent=caption
    }
    el.ontoggle=render
    if(slider)slider.oninput=render
    canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY,ox,oy];canvas.setPointerCapture(e.pointerId)}
    canvas.onlostpointercapture=()=>drag=null
    canvas.onpointermove=e=>{
      if(drag){ox=drag[2]-(e.clientX-drag[0])/scale;oy=drag[3]+(e.clientY-drag[1])/scale;render()}
      el.querySelector('output').textContent='x = '+round(ox+(e.offsetX-canvas.offsetWidth/2)/scale)+'   y = '+round(oy-(e.offsetY-canvas.offsetHeight/2)/scale)
    }
    for(const btn of el.querySelectorAll('[data-zoom]'))btn.onclick=()=>{const v=+btn.dataset.zoom;if(!v){zoom=1;ox=oy=0}else zoom=Math.min(8,Math.max(.15,zoom*v));render()}
    render()
  }
}

