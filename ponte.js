'use strict';
const el=id=>document.getElementById(id),canvas=el("cena"),screenMain=el("main"),hdr=document.querySelector("header");
let queue=[],motor,setupOK=false,loading=null,moving=false,mouse=false,mx=0,my=0,dirty=false,keys=new Set();
function busy(txt){el('busy').hidden=false;el('msg').textContent=txt;el('prog').removeAttribute('value')}
function done(){el('busy').hidden=true}
function scene(show){canvas.hidden=!show;screenMain.hidden=hdr.hidden=show;document.body.classList.toggle('play',show);if(!show)el('hud').hidden=true}
function command(op,args={}){queue.push({op,...args})}
function stopMotor(){moving=false;mouse=false;mx=my=0;keys.clear();dirty=true;command('pause')}
window.cuRead=()=>{
 if(queue.length)return JSON.stringify(queue.shift());
 if(!dirty||!moving)return '';
 const is=(a,b)=>+(keys.has(a)||keys.has(b));
 const m=JSON.stringify({op:'input',x:is('d','arrowright')-is('a','arrowleft'),y:is('s','arrowdown')-is('w','arrowup'),dx:mx,dy:my});
 mx=my=0;dirty=false;return m
};
window.cuStatus=text=>{if(loading){let l=loading;loading=null;text==='Pronto'?l.ok():l.fail(Error(text))}};
async function boot(){
 if(setupOK)return;
 busy('Iniciando o ambiente em 3D…');
 motor=new Engine({canvas,executable:'cena',canvasResizePolicy:0,focusCanvas:false,experimentalVK:false});
 await motor.startGame({onProgress:(n,t)=>{if(t)el('prog').value=n/t}});
 for(let i=0;i<1200&&!window.cuReady;i++)await new Promise(r=>setTimeout(r,100));
 if(!window.cuReady)throw Error('O ambiente não iniciou. Confira o suporte a WebGL 2.');
 setupOK=true
}
async function prepare(item,stage,lod=-1){
 busy("Carregando a rua…");scene(true);await boot();busy("Carregando a rua…");
 await new Promise((ok,fail)=>{
   const timeout=setTimeout(()=>{loading=null;fail(Error('Tempo de carregamento esgotado.'))},120000);
   loading={ok:()=>{clearTimeout(timeout);ok()},fail:e=>{clearTimeout(timeout);fail(e)}};
   command('load',{item,stage,lod})
 });
 await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
}
function startMotor(){moving=true;dirty=true;command('start');canvas.focus({preventScroll:true})}
function drag(e){if(moving&&mouse){mx+=e.movementX;my+=e.movementY;dirty=true}}
canvas.addEventListener('pointerdown',e=>{if(e.button===0){mouse=true;canvas.setPointerCapture(e.pointerId)}});
canvas.onpointermove=drag;canvas.onpointerup=canvas.onlostpointercapture=()=>mouse=false;
for(let type of ['keydown','keyup'])addEventListener(type,e=>{
 if(!moving)return;let k=e.key.toLowerCase();
 if(['a','s','d','w','arrowup','arrowdown','arrowright','arrowleft'].includes(k)){
  e.preventDefault();if(type==='keydown')keys.add(k);else keys.delete(k);dirty=true
 }
});
el('cheia').onclick=async()=>{try{document.fullscreenElement?await document.exitFullscreen():await document.documentElement.requestFullscreen()}catch{}};
document.onfullscreenchange=()=>el('cheia').textContent=document.fullscreenElement?'Sair da tela cheia':'Tela cheia';

