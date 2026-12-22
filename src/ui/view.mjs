export const $=s=>document.querySelector(s)
export const esc=x=>String(x??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]))
export function latex(v,displayMode=false){
  try{return '<span class="'+(displayMode?'blockmath':'math')+'">'+katex.renderToString(v,{throwOnError:true,trust:false,strict:'ignore',maxExpand:500,maxSize:20,displayMode})+'</span>'}
  catch{return '<code class="warn">'+esc(v)+'</code>'}
}
export const md=x=>String(x??'').split(/(\$\$[\s\S]+?\$\$|\$[^$]+?\$)/g).map((s,i)=>i%2?(s.startsWith('$$')?latex(s.slice(2,-2),true):latex(s.slice(1,-1))):esc(s).replace(/\*\*([^*]+)\*\*/g,'<b>$1</b>').replace(/(^|\s)\*([^*\n]+)\*/g,'$1<i>$2</i>').replace(/\x60([^\x60]+)\x60/g,'<code>$1</code>')).join('')
export const text=x=>`<div class="text">${md(x)}</div>`
const icons={
 home:'M3 10 12 3 21 10V21H14V14H10V21H3Z',
 learn:'M3 5Q8 3 12 6Q16 3 21 5V20Q16 18 12 21Q8 18 3 20ZM12 6V21',
 strict:'M5 4H19V21L12 16L5 21ZM9 9H15M9 12H13',
 formula:'M20 6V4H5L13 12 5 20H20V18',
 exercise:'M4 20 9 19 21 7 17 3 5 15ZM14 6 18 10M4 21H20',
 tickets:'M3 5H21V10A2 2 0 0 0 21 14V19H3V14A2 2 0 0 0 3 10ZM15 5V8M15 11V13M15 16V19',
 exam:'M2 9 12 4 22 9 12 14ZM6 12V17Q12 21 18 17V12M22 9V16',
 stats:'M4 20V14H7V20ZM11 20V4H14V20ZM18 20V9H21V20Z',
 materials:'M3 7H10L12 9H21V20H3ZM3 7V4H10L12 6H20V9',
 settings:'M3 6H8M12 6H21M3 12H14M18 12H21M3 18H6M10 18H21M8 4H12V8H8ZM14 10H18V14H14ZM6 16H10V20H6Z',
 arrow:'M4 12H20M14 6L20 12 14 18',back:'M20 12H4M10 6 4 12 10 18',pause:'M8 5V19M16 5V19',
 play:'M6 4V20L20 12Z',clock:'M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12M12 7V12L16 14',
 done:'M4 12 10 18 20 6',plus:'M4 12H20M12 4V20',close:'M5 5L19 19M19 5L5 19',tray:'M4 16V20H20V16M12 3V15M7 10L12 15 17 10'
}
export const icon=(name,size=19)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]||icons.learn}"/></svg>`
export const btn=(title,act,arg='',cls='',ic='')=>`<button class="${cls}" data-act="${act}" data-arg="${esc(arg)}">${ic?icon(ic,17):''}${title}</button>`
export const meter=(v,total)=>`<div class="meter"><div style="width:${Math.min(100,v*100/(total||1))}%"></div></div>`
export const tag=s=>`<span class="tag">${s}</span>`
export const header=(name,sub='',extra='')=>`<header><div class="grow"><h1>${name}</h1>${sub?`<p class="muted">${sub}</p>`:''}</div>${extra}</header>`
export const box=(content,cls='')=>`<section class="box stack ${cls}">${content}</section>`
export const timer=ms=>{const s=Math.ceil(Math.max(0,ms)/1000);return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(x=>('0'+x).slice(-2)).join(':')}
export const date=t=>Number.isFinite(t)&&t?new Date(t).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'—'
export const field=(title,key,value,type='text',extra='')=>`<label class="field"><span>${title}</span><input data-setting="${key}" type="${type}" value="${esc(value)}" ${extra}></label>`
export const select=(title,key,value,options)=>`<label class="field"><span>${title}</span><select data-setting="${key}">${Object.entries(options).map(([v,n])=>`<option value="${esc(v)}" ${value==v?'selected':''}>${esc(n)}</option>`).join('')}</select></label>`
export const check=(title,key,on)=>`<label class="check"><input type="checkbox" data-setting="${key}" ${on?'checked':''}><span>${title}</span></label>`
export const art=`<svg class="graph" viewBox="0 0 380 205" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
<defs><pattern id="grid" width="23" height="23" patternUnits="userSpaceOnUse"><path d="M23 0H0V23" fill="none" stroke="#fff" opacity=".14"/></pattern></defs>
<path fill="url(#grid)" d="M0 0h380v205H0z"/><g stroke="#c6e7c7" opacity=".45"><path d="M0 138H380M162 0V205"/><path d="M157 12 162 5 167 12M367 133 374 138 367 143" fill="none"/></g>
<path d="M0 158C95 148 96 24 173 54S264 243 387 50" fill="none" stroke="#ccef95" stroke-width="3.3"/>
<path d="M80 0 370 196M240 0V205" fill="none" stroke="#fff" stroke-dasharray="5 6" opacity=".55"/>
<g fill="#e1ffb3" stroke="#183f35" stroke-width="3"><circle cx="173" cy="54" r="6"/><circle cx="240" cy="122" r="5"/></g>
<g fill="#e2f8d3" font-family="Georgia" font-style="italic" font-size="17"><text x="192" y="43">f(x)</text><text x="249" y="159">x₀</text></g></svg>`
export function contrast(hex){
  const rgb=hex.match(/[a-f\d]{2}/ig)?.map(a=>parseInt(a,16)/255).map(v=>v<.04?v/12.92:((v+.055)/1.055)**2.4)||[]
  return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]>.18?'#10251f':'#ffffff'
}
