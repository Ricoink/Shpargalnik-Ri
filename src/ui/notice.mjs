import {$,contrast} from './view.mjs'
const bridge=window.chrome.webview
let decoder,ctx,playback,job,iteration=0,epoch=''
function stop(){
  iteration++;clearTimeout(job)
  decoder?.close();decoder=null
  playback?.pause();playback=null
  ctx?.close();ctx=null
}
function beep(m){
  if(!m.style.volume||m.style.sound==='none')return
  const v=m.style.volume/100
  if(m.audio){playback=new Audio(m.audio);playback.volume=v;playback.play().catch(()=>{});return}
  ctx=new AudioContext()
  const osc=ctx.createOscillator(),gain=ctx.createGain(),t=ctx.currentTime
  osc.frequency.value=660;gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(.32*v,t+.025);gain.gain.exponentialRampToValueAtTime(.0001,t+.42)
  osc.connect(gain);gain.connect(ctx.destination);osc.start();osc.stop(t+.43)
}
async function gif(url,s,id){
  const data=await (await fetch(url)).arrayBuffer()
  if(id!==iteration)return
  const d=decoder=new ImageDecoder({data,type:url.slice(5,url.indexOf(';'))})
  await d.tracks.ready
  const canvas=$('canvas'),n=d.tracks.selectedTrack.frameCount
  let i=0
  async function frame(){
    if(id!==iteration)return
    const {image}=await d.decode({frameIndex:i}),ms=(image.duration||100000)/1000
    if(id!==iteration){image.close();return}
    $('#stick').style.display='none';canvas.hidden=false
    canvas.width=image.displayWidth;canvas.height=image.displayHeight
    canvas.getContext('2d').drawImage(image,0,0);image.close()
    i=(i+1)%n
    if(n>1&&s.animation!=='still'&&(i||s.animation==='loop'))job=setTimeout(()=>frame().catch(()=>{}),Math.max(20,ms*100/s.speed))
  }
  await frame()
}
bridge.addEventListener('message',({data:m})=>{
  stop();if(m==='stop'){document.getAnimations().forEach(x=>x.cancel());return}
  const s=m.style,dark=s.theme==='dark'||s.theme==='system'&&matchMedia('(prefers-color-scheme: dark)').matches
  const bg=s.bg||(dark?'#1d2926':'#ffffff')
  Object.assign($('main').style,{background:bg,color:s.ink||contrast(bg),borderRadius:s.radius+'px',opacity:s.opacity/100,fontSize:15*s.scale/100+'px'})
  $('main').animate([{transform:'translateY(9px)',opacity:0},{transform:'translateY(0)',opacity:s.opacity/100}],{duration:220})
  epoch=m.epoch
  $('small').textContent=m.preview?'Предпросмотр':m.subject
  $('h2').textContent=m.title
  $('#start').textContent=m.resume?'Продолжить':'Начать'
  Object.assign($('#start').style,{background:s.accent,color:contrast(s.accent)})
  $('#later').textContent='Через '+m.later+' мин'
  $('#avatar').style.width=s.size+'px';$('#avatar').hidden=s.avatar==='none'
  $('canvas').hidden=true;$('#stick').style.display='block'
  $('#arm').style.animation='none';void $('#arm').getBoundingClientRect()
  if(s.animation!=='still')$('#arm').style.animation='wave '+(50/s.speed)+'s ease-in-out '+(s.animation==='once'?'2':'infinite')+' alternate'
  if(m.image)gif(m.image,s,iteration).catch(()=>{})
  if(m.sound)beep(m)
})
for(const el of document.querySelectorAll('button'))el.onclick=()=>bridge.postMessage(epoch+'|'+el.id)
bridge.postMessage('ready')
