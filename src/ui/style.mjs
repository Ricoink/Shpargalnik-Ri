import {field,select,box,btn,contrast} from './view.mjs'
import {names} from './core.mjs'
export function applyStyle(s){
  const root=document.documentElement
  const dark=s.theme==='dark'||s.theme==='system'&&matchMedia('(prefers-color-scheme: dark)').matches
  root.classList.toggle('dark',dark)
  const set=(k,v)=>root.style.setProperty('--'+k,v)
  set('contrast',contrast(s.accent));set('accent',s.accent)
  set('tint',dark?'#caf1bb':contrast(s.accent)==='#ffffff'?s.accent:'#205842')
  set('radius',s.radius+'px')
  set('bg',s.bg||'');set('ink',s.ink||'')
  root.style.fontSize=15*s.scale/100+'px'
}
export function stylePanel(cfg,b,info,data){
  const local=b?cfg.blocks[b].style:cfg.style
  const s={...cfg.style,...local},prefix=b?'blocks.'+b+'.style.':'style.'
  function control(k,label,choices,min,max){
    const type=typeof choices==='string'?choices:''
    const extra=type==='number'?'min="'+min+'" max="'+max+'"':''
    const v=s[k]||(k==='ink'?'#19342d':k==='bg'?'#f5f7f3':s[k])
    const widget=type?field(label,prefix+k,v,type,extra):select(label,prefix+k,v,choices)
    return `<div class="stack">${widget}${b&&Object.hasOwn(local,k)?btn('Как в общих','inherit',k,'compact'):''}</div>`
  }
  const media=(k,accept)=>`<label class="field"><span>${k==='avatar'?'Свой GIF, PNG или WebP':'Свой звук WAV'}</span><input type="file" data-media="${k}" accept="${accept}"></label>`
  const chosen=k=>data[s[k]]?{[s[k]]:'Свой файл'}:{}
  const actions=`<div class="actions">${btn('Предпросмотр','preview',b||'lesson','primary','play')}${btn('Проверить звук','sound',b||'lesson')}${btn(b?'Вернуть общие':'Сбросить оформление','resetStyle')}</div>`
  return box(`<h2>${b?names[b]:'Общее оформление'}</h2><small>${b?'Для каждого изменённого параметра можно вернуть общее значение.':'Настройки распространяются на все разделы. Предпросмотр показывает мини-урок.'}</small>${actions}
  <div class="grid">${control('theme','Тема',{light:'Светлая',dark:'Тёмная',system:'Системная'})}${control('scale','Размер текста, %','number',85,135)}
  ${control('accent','Акцент','color')}${control('bg','Фон','color')}${control('ink','Текст','color')}${control('radius','Скругление, пикс.','number',0,30)}</div>`)+
  box(`<h2>Персонаж и звук</h2><div class="two">${control('avatar','Персонаж',{stick:'Стикман',none:'Без персонажа',...chosen('avatar')})}${media('avatar','.png,.gif,.webp')}
  ${control('animation','Анимация',{loop:'Повторять',once:'Один раз',still:'Первый кадр'})}${control('size','Размер персонажа','number',40,160)}
  ${control('speed','Скорость, %','number',25,300)}${control('volume','Громкость, %','number',0,100)}
  ${control('sound','Сигнал',{default:'Тихий сигнал',none:'Без звука',...chosen('sound')})}${media('sound','.wav')}</div>
  <small>Файлы копируются в базу приложения. Поддерживаются изображения и WAV до 8 МБ.</small>${actions}`)+
  box(`<h2>Расположение приглашения</h2><div class="two">
  ${control('corner','Угол',{br:'Справа внизу',bl:'Слева внизу',tr:'Справа вверху',tl:'Слева вверху'})}
  ${control('monitor','Экран',{'':'Активный монитор',...Object.fromEntries(info.screens.map((id,i)=>[id,'Монитор '+(i+1)]))})}
  ${control('offset','Отступ от края','number',0,300)}${control('opacity','Непрозрачность, %','number',55,100)}</div>`)
}
export async function mediaFile(file,k){
  if(!file.size||file.size>8*1024*1024)throw Error('Размер файла должен быть от 1 байта до 8 МБ.')
  const bytes=await file.arrayBuffer(),a=new Uint8Array(bytes),sig=String.fromCharCode(...a.slice(0,12))
  let mime
  if(k==='sound'){
    if(!sig.startsWith('RIFF')||sig.slice(8)!=='WAVE')throw Error('Нужен файл WAV.')
    const ctx=new AudioContext()
    try{const sound=await ctx.decodeAudioData(bytes.slice(0));if(sound.duration>15)throw Error('Сигнал длиннее 15 секунд.')}finally{await ctx.close()}
    mime='audio/wav'
  }else{
    mime=sig.startsWith('GIF8')?'image/gif':sig.startsWith('\x89PNG')?'image/png':sig.startsWith('RIFF')&&sig.slice(8)==='WEBP'?'image/webp':''
    if(!mime)throw Error('Нужен GIF, PNG или WebP.')
    const d=new ImageDecoder({data:bytes,type:mime})
    try{
      await d.tracks.ready
      const {image}=await d.decode({frameIndex:0})
      const size=image.displayWidth*image.displayHeight;image.close()
      if(size>6000000||size*d.tracks.selectedTrack.frameCount>120000000)throw Error('Слишком большое изображение или слишком много кадров.')
    }finally{d.close()}
  }
  return new Promise((ok,fail)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result);reader.onerror=()=>fail(reader.error);reader.readAsDataURL(new Blob([file],{type:mime}))})
}
export function notice(cfg,data,b,preview,resume,sound){
  const c=cfg.blocks[b],style={...cfg.style,...c.style}
  return {block:b,preview,resume,seconds:c.seconds,later:c.later,style,title:names[b],image:data[style.avatar],audio:data[style.sound],sound:!preview||sound}
}
