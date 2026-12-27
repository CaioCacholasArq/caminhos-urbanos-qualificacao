'use strict';
let plans,s,task,paused=false,media=null,checkpoint=0,showMenu=false,rt=0;
const version='CU10-R74', esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const btn=(t,id,style='')=>'<button id="'+id+'" class="'+style+'">'+esc(t)+'</button>';
const handle=(id,f)=>{el(id).onclick=f};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const now=()=>Date.now(), keyOf=(c,i)=>c.quest||'tela_'+i;
function record(event,details={}){
 s.events.push({event,ms:now()-s.begin,step:s.step,...details})
}
const cfg=window.CU74, local=['localhost','127.0.0.1','[::1]'].includes(location.hostname);
const demo=false, live=/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(cfg.endpoint);
const edicao='CU10-R74.2';
const revisaoMotor='R77.1', pacoteSHA='138b98a704398525352bc6dc2ab385f2ddb8c1020eea36d17ec28f72a04623fd';
if(cfg.ambiente!=='equipe'||!live||cfg.edicao!==edicao)throw Error('Arquivos incompatíveis. Atualize a página.');
const key=edicao+'-'+'equipe'+'-'+cfg.termo.slice(0,16);
const rawFetch=window.fetch.bind(window),assets=new Map();
const hex=bytes=>Array.from(bytes,v=>v.toString(16).padStart(2,'0')).join('');
const digest=async bytes=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)));
const address='caiocacholas@id.uff.br';
const linkTerm='<a class="copy" href="termo.txt" download="Consentimento_CU10_R74_2.txt">Baixar o termo (.txt)</a>';
let requestToken,term,choice,db,writing=Promise.resolve(),pending=0,reserving=false,failed=false,closed=false;

function openDb(){
 return new Promise((resolve,reject)=>{
   const id=indexedDB.open(key,1);
   id.onupgradeneeded=()=>id.result.createObjectStore('dados');
   id.onerror=()=>reject(Error('O navegador não permitiu guardar o rascunho. Use uma janela normal com armazenamento local disponível.'));
   id.onsuccess=()=>{db=id.result;resolve()}
 })
}
function database(mode,value){
 return new Promise((ok,bad)=>{
  const tx=db.transaction('dados',mode==='get'?'readonly':'readwrite'),store=tx.objectStore('dados');
  let op=mode==='get'?store.get(requestToken):mode==='delete'?store.delete(requestToken):store.put(value,requestToken);
  tx.oncomplete=()=>ok(op.result);tx.onabort=()=>bad(Error('Rascunho indisponível.'));tx.onerror=()=>bad(Error('Falha ao gravar rascunho.'))
 })
}
function save(){
 if(!s||closed)return writing;
 const snapshot=JSON.stringify(s);
 pending++;
 writing=writing.then(()=>database('put',snapshot)).then(()=>{failed=false;el('alerta')?.remove()}).catch(()=>{
   failed=true;
   if(!el('alerta'))document.body.insertAdjacentHTML('beforeend','<div id="alerta" role="alert">O navegador não guardou a última alteração. Evite fechar esta aba. Ao final, salve uma cópia antes de sair.</div>')
 }).finally(()=>pending--);
 return writing
}
addEventListener('beforeunload',e=>{if(!closed&&(pending||failed||reserving||s)){e.preventDefault();e.returnValue=''}});
async function api(op,body={}){
 if(!live||demo)throw Error('Recebimento não configurado.');
 const control=new AbortController(),timer=setTimeout(()=>control.abort(),op==='enviar'?110000:40000);
 try{
  const r=await rawFetch(cfg.endpoint,{method:'POST',body:JSON.stringify({versao:version,edicao,termo:cfg.termo,itens:cfg.itens,op:op==='acesso'?'acesso':op==='reservar'?'teste_iniciar':'teste_'+op,ambiente:'equipe',codigo:equipeSenha,token:requestToken,...body}),headers:{'Content-Type':'text/plain;charset=UTF-8'},referrerPolicy:'no-referrer',credentials:'omit',cache:'no-store',redirect:'follow',signal:control.signal});
  if(!r.ok)throw Error();
  const q=await r.json();
  if(op==='acesso'&&!q.ok){const err=Error();err.name='Acesso';throw err}
  if(q.ambiente!=='equipe')throw Error();
  if(op==='acesso'&&q.ok)return q;
  if(!q.id?.startsWith('TESTE-')||q.alocacao?.modo!=='teste_equipe')throw Error();
  if(!q.ok||!Object.hasOwn(plans,q.alocacao?.code)||!q.id)throw Error();
  return q
 }catch(e){if(e.name==='Acesso')throw e;throw Error('Não recebemos a confirmação do servidor. Confira a conexão e tente novamente nesta aba.')}
 finally{clearTimeout(timer)}
}
function panel(label,title,body,actions){
 scene(false);done();el('modal').hidden=true;window.scrollTo(0,0);
 screenMain.innerHTML='<section class="panel sheet welcome"><span class="label">'+esc(label)+'</span><h1 tabindex="-1">'+esc(title)+'</h1>'+body+'<div class="line row">'+actions+'</div></section>';
 screenMain.querySelector('h1').focus({preventScroll:true})
}
function goodbye(msg='Obrigado pelo seu tempo.'){
 exitVR();sessionStorage.removeItem(key);
 panel('Teste da equipe',msg,'<p>O teste não foi iniciado. Nenhum envio foi feito.</p>',btn('Novo teste','outra','primary'));handle('outra',()=>location.reload())
}
const devices={
 pc:['Computador','Teclado e mouse'],pc_pad:['Computador','Gamepad'],
 touch:['Smartphone','Toque'],touch_pad:['Smartphone','Gamepad'],
 pc_vr:['PC VR','Controles de VR'],quest_2:['Quest 2','Controles de VR'],quest_3:['Quest 3','Controles de VR']
};
const xrMode=()=>['pc_vr','quest_2','quest_3'].includes(profile),padMode=()=>profile.endsWith('_pad');
const phone=()=>profile.startsWith('touch');

let profile=matchMedia('(pointer:coarse)').matches?'touch':'pc',render='webgl',manual=true,immersive=false,gpuRequested=false;
const pad=()=>Array.from(navigator.getGamepads?.()||[]).find(v=>v&&v.connected&&v.axes.length>=4&&v.buttons.length>9);
function padTest(){return !padMode()||!!pad()}
function profileInfo(){return {perfil:profile,aparelho:devices[profile][0],controle:devices[profile][1],apiSolicitada:render,api:immersive?'WebXR / WebGL 2':window.b13GPU?'WebGPU híbrido':'WebGL 2',sombra:profile==='quest_2'?'ambiente':phone()||xrMode()&&profile!=='pc_vr'?64:110,lod:profile==='quest_2'?[42.5,105]:[85,210],p2:'livre_com_setas',visor:immersive}}
function controlHelp(){
 if(xrMode())return 'Use o analógico esquerdo para andar e o direito para girar 30°. Olhe ao redor movendo a cabeça. A abre a pausa. B ou Y centraliza a vista. Aponte e aperte o gatilho para selecionar.';
 if(padMode())return 'Use o analógico esquerdo para andar e o direito para olhar. Pressione Menu para pausar. Nas telas, use o direcional e A para selecionar. Use o teclado na tela para escrever.';
 if(phone())return 'Arraste o controle à esquerda para andar. Deslize o dedo à direita para olhar. Toque em Pausa para interromper a atividade.';
 return 'Use W, A, S e D ou as setas para andar. Arraste o mouse para olhar. P ou Esc pausa.'
}
function pauseHelp(){return xrMode()?'Pressione A para pausar.':padMode()?'Pressione Menu para pausar.':phone()?'Toque em Pausa para interromper.':'Pressione P ou Esc para pausar.'}
function welcome(){
 const extra=escolhaEquipe();
 panel('Teste da equipe','Configurar teste',
 '<p class="lead">Use dados fictícios. Os arquivos vão para a pasta de testes, sem ocupar vagas.</p>'+extra+
  '<details id="ajustes" open><summary><span>Equipamento e controles</span> <span id="perfilAtual"></span></summary>'+
 '<div class="setup"><label>Equipamento e controles<select id="device">'+Object.entries(devices).map(([k,v])=>'<option value="'+k+'">'+v[0]+' · '+v[1]+'</option>').join('')+'</select></label><label>Modo gráfico<select id="api"><option value="webgl">WebGL 2</option><option value="webgpu">WebGPU</option></select></label></div><p class="equip" id="explain"></p><p id="tool"></p></details><small>Para testar o fluxo completo, simule uma primeira participação de adulto. O download pode ultrapassar 300 MB.</small><p role="status" id="avisos"></p>',btn('Iniciar teste','ler','primary')+linkTerm);
 screenMain.querySelector('.panel').classList.add('entrance');
 const select=el('device'),mode=el('api');
 select.value=profile;mode.value=render;
 function describe(){
  profile=select.value;
  if(xrMode())mode.value='webgl';
  mode.disabled=xrMode();render=mode.value;
  el('explain').textContent=xrMode()?'WebXR com WebGL 2. '+(profile==='quest_2'?'Luz ambiente e metade das distâncias de troca de detalhes.':'Sol e sombras, com distâncias de detalhe completas.'):render==='webgpu'?'Algumas cenas usam WebGL 2 mesmo com WebGPU selecionado. Se o navegador não oferecer WebGPU, você poderá continuar em WebGL 2.':'Modo compatível com WebGL 2.';
  el('tool').textContent=controlHelp()+(phone()?' Use o telefone na horizontal.':'');
  el('avisos').textContent=padMode()?'Conecte o gamepad e pressione um botão para ativá-lo.':'';
  el('ler').textContent=xrMode()?'Iniciar teste em VR':'Iniciar teste';
  el('perfilAtual').textContent=devices[profile].join(' · ')+' · '+(xrMode()?'WebXR':render==='webgpu'?'WebGPU':'WebGL 2');

 }
 select.onchange=mode.onchange=describe;
 configurarEscolha();
 describe();
 handle('ler',async()=>{
   if(el('ler').disabled)return;
   describe();
   choice=el('teste')?.value;
   if(!padTest()){el('avisos').textContent='Gamepad não detectado. Pressione um botão do controle e tente novamente.';return}
   if(phone()&&innerHeight>innerWidth){el('avisos').textContent='Gire o smartphone para a posição horizontal antes de continuar.';return}
   window.cuProfile=profile;
   if(xrMode())return prepareVR(showTerm);
   showTerm()
 })
}
function showTerm(){
 const blocks=term.trim().split('\n\n');
 const head=blocks.shift(),sub=blocks.shift();
 const content=blocks.map(b=>{const [h,...lines]=b.split('\n');return (h.endsWith(':')?'<h2>'+esc(h)+'</h2>':'<p>'+esc(h)+'</p>')+lines.map(line=>'<p>'+esc(line)+'</p>').join('')}).join('');
 panel('Teste da equipe · aceite simulado',head,'<p class="lead">'+esc(sub)+'</p><div class="bar"><small>26/12/2026</small>'+linkTerm+'</div><div class="term formal">'+content+'</div>'+'<p class="note">Teste interno. Simule a primeira participação de uma pessoa adulta. Use dados fictícios.</p>'+'<p id="avisos" role="alert"></p>',btn('Simular aceite','aceito','primary')+btn('Não quero participar','sair','quiet')+linkTerm);
 handle('aceito',()=>{
   if(!live&&!demo){el('avisos').textContent='O receptor de testes está indisponível.';return}
   if(xrMode()&&!immersive)return prepareVR(showTerm);
   gate(2)
 });
 handle('sair',()=>goodbye())
}
async function startPlatform(){
 window.cuProfile=profile;
 if(xrMode()&&!immersive)throw Error('Conecte o visor e retome a atividade.');
 if(!padTest())throw Error('Reconecte o gamepad e aperte um botão.');
 if(render==='webgpu'&&!gpuRequested){
   gpuRequested=true;busy('Verificando o WebGPU…');await b13Init(false,'webgpu');
   if(!window.b13GPU){
      await new Promise((resolve,reject)=>{
        panel('Compatibilidade','WebGPU indisponível','<p>Você pode usar WebGL 2 neste dispositivo.</p>',btn('Usar WebGL 2','continueGL','primary')+btn('Sair','sair'));
        handle('continueGL',resolve);handle('sair',()=>{database('delete').finally(()=>{sessionStorage.removeItem(key);location.reload()})})
      })
   }
 }
 scene(true);await boot();scene(false)
}
const oldRead=window.cuRead;
let ax=0,ay=0,rx=0,ry=0,lastInput=0;
window.cuRead=()=>{
 if(queue.length||!moving||immersive||profile==='pc'||media?.stage==='film')return oldRead();
 const t=performance.now(),dt=Math.min(55,t-lastInput);lastInput=t;
 if(!dirty&&!rx&&!ry)return '';
 const v=JSON.stringify({op:'input',x:ax,y:ay,dx:mx+rx*dt*.7,dy:my+ry*dt*.52});
 mx=my=0;dirty=false;return v
};
function clearAxes(){ax=ay=rx=ry=0;mx=my=0;dirty=true;el('knob').style.transform=''}
const stopBase=stopMotor;
stopMotor=()=>{clearAxes();stopBase();el('move').hidden=true;el('look').hidden=true};
const startBase=startMotor;
startMotor=()=>{clearAxes();startBase();el('move').hidden=el('look').hidden=profile!=='touch'||media?.stage==='film';if(!padTest()||phone()&&innerHeight>innerWidth)setTimeout(()=>pause('controle'),0)};
for(const area of ['move','look']){
 const box=el(area);let held=null,x,y;
 box.onpointerdown=e=>{if(held!==null)return;e.preventDefault();held=e.pointerId;box.setPointerCapture(held);x=e.clientX;y=e.clientY;box.onpointermove(e)};
 box.onpointermove=e=>{
  if(held!==e.pointerId||!moving)return;
  if(area==='move'){
   const r=box.getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2;
   const m=Math.max(r.width*.34,Math.hypot(dx,dy));
   ax=dx/m;ay=dy/m;el('knob').style.transform='translate('+ax*r.width*.33+'px,'+ay*r.width*.33+'px)'
  }else{mx+=(e.clientX-x)*2.3;my+=(e.clientY-y)*2.3;x=e.clientX;y=e.clientY}
  dirty=true
 };
 box.onpointerup=box.onpointercancel=box.onlostpointercapture=e=>{if(held===e.pointerId){held=null;if(area==='move'){ax=ay=0;dirty=true;el('knob').style.transform=''}}}
}
addEventListener('resize',()=>{if(phone()&&innerWidth<innerHeight&&moving)pause('orientacao')});
addEventListener('gamepaddisconnected',()=>{if(padMode()){clearAxes();pause('gamepad')}});
function virtualKeys(){
 if(!padMode())return;
 const text=el('text'),box=document.createElement('div');box.className='keys';
 text.after(box);
 let upper=false;
 for(const k of [...'qwertyuiopasdfghjklçzxcvbnmáâãàéêíóôõú0123456789,.?!','Maiúsculas','Espaço','Apagar']){
   const b=document.createElement('button');b.className='quiet';b.textContent=k;box.append(b);
   b.onclick=()=>{
    if(k==='Maiúsculas'){upper=!upper;for(const a of box.children)if(a.textContent.length===1)a.textContent=upper?a.textContent.toUpperCase():a.textContent.toLowerCase();return}
    text.value=k==='Apagar'?text.value.slice(0,-1):(text.value+(k==='Espaço'?' ':b.textContent)).slice(0,text.maxLength);
    text.oninput()
   }
 }
}
let latch=[],repeatAt=0;
function cyclePad(){
 requestAnimationFrame(cyclePad);
 if(immersive||(!padMode()&&!el('device')))return;
 const g=pad();if(!g)return;
 const b=i=>!!g.buttons[i]?.pressed,edge=i=>b(i)&&!latch[i];
 const menu=edge(9),ok=edge(0);
 const axis=i=>Math.abs(g.axes[i])<.19?0:g.axes[i];
 if(moving){ax=axis(0);ay=axis(1);rx=axis(2);ry=axis(3);dirty=true}
 const dir=[b(15)||axis(0)>.6,b(14)||axis(0)<-.6,b(13)||axis(1)>.6,b(12)||axis(1)<-.6].findIndex(Boolean);
 latch=g.buttons.map(v=>v.pressed);
 if(menu&&media&&!el('retirar')){paused?el('continuar')?.click():pause();return}
 if(moving||!el('busy').hidden)return;
 if(el('aceito')&&axis(3))window.scrollBy(0,axis(3)*14);
 const area=el('modal').hidden?screenMain:el('modal');
 const opts=[...area.querySelectorAll('button:enabled,select:enabled,input:enabled,a')].filter(v=>v.offsetWidth);
 let cursor=opts.indexOf(document.activeElement);
 if(ok&&cursor>=0){opts[cursor].click();return}
 if(dir<0){repeatAt=0;return}
 if(performance.now()<repeatAt||!opts.length)return;
 repeatAt=performance.now()+210;
 if(cursor>=0&&opts[cursor].tagName==='SELECT'&&dir<2){
  const o=opts[cursor];o.selectedIndex=Math.min(o.length-1,Math.max(0,o.selectedIndex+(dir?-1:1)));o.dispatchEvent(new Event('change'));return
 }
 if(cursor<0){opts[0].focus();return}
 const center=n=>{const r=n.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]};
 const [x,y]=center(opts[cursor]);
 let best=Infinity,target=null;
 for(const o of opts){const [u,v]=center(o),a=dir<2?u-x:v-y,h=dir<2?v-y:u-x;if(a*(dir%2?-1:1)>5&&Math.abs(h)*2+Math.abs(a)<best){target=o;best=Math.abs(h)*2+Math.abs(a)}}
 target?.focus()
}
requestAnimationFrame(cyclePad);
window.cuLayer=value=>{
 el('gpu').hidden=!value;
 if(s&&!s.closed)record('renderizador',{api:value?'WebGPU':'WebGL 2',etapa:media?.stage||activeItem?.stage})
};
let onXR,leaving=false;
window.cuPanel='';
async function prepareVR(next){
 try{
  onXR=next;
  busy('Verificando o visor…');
  if(!navigator.xr||!await navigator.xr.isSessionSupported('immersive-vr'))throw Error('Este navegador não encontrou um visor com WebXR. Abra o endereço HTTPS no navegador do visor ou conecte o visor ao computador.');
  window.cuProfile=profile;
  scene(true);await boot();scene(false);
  panel('Realidade virtual',devices[profile][0],'<p>'+controlHelp()+'</p><p>Use o equipamento em uma área livre de obstáculos. Interrompa a atividade se sentir desconforto.</p><p id="avisos" role="alert"></p>',btn('Entrar em VR','enterVR','primary')+btn('Voltar','outside','quiet')+linkTerm);
  handle('enterVR',()=>{canvas.hidden=false;window.cuVR('enter')});
  handle('outside',()=>location.reload())
 }catch(e){
  panel('Realidade virtual','Visor indisponível','<p>'+esc(e.message)+'</p>',btn('Voltar','outside','primary'));handle('outside',()=>location.reload())
 }
}
window.cuXRState=state=>setTimeout(()=>{
 if(state==='entered'){
  immersive=true;leaving=false;document.body.classList.add('inVR');onXR?.();syncXR();
 }else if(state==='failed'){
  canvas.hidden=true;if(el('avisos'))el('avisos').textContent='A sessão de realidade virtual não iniciou. Confira as permissões do visor.'
 }else if(state==='pause'||state==='hidden'){
  if(!paused)pause('visor');else if(el('continuar')&&state==='pause')resumeMotion()
 }else{
  document.body.classList.remove('inVR');immersive=false;
  if(leaving){leaving=false;return}
  if(s&&!s.closed){if(media&&!paused)pause('saiu_do_visor');record('saiu_webxr');save();location.reload()}
  else if(!s)location.reload()
 }
},0);
function exitVR(){
 if(immersive){
  leaving=true;window.cuVR('exit')
 }
}
function ask(message,yes){
 if(!immersive&&!padMode()){if(confirm(message))yes();return}
 const m=el('modal'),prev=[...m.childNodes],hidden=m.hidden;
 m.hidden=false;
 m.innerHTML='<section class="panel"><h1>'+esc(message)+'</h1><div class="row">'+btn('Voltar','no')+btn('Confirmar','yes','primary')+'</div></section>';
 const undo=()=>{m.replaceChildren(...prev);m.hidden=hidden};
 handle('no',undo);handle('yes',()=>{undo();yes()})
}
function syncXR(){
 if(!immersive)return;
 const root=el('modal').hidden?screenMain:el('modal');
 const get=q=>root.querySelector(q)?.textContent||'';
 const panel={mode:'sheet',title:get('h1'),tag:get('.label').trim(),body:[...root.querySelectorAll('p')].map(p=>p.textContent).join('\n'),paused:!!paused,actions:[],images:[],entry:''};
 if(!el('busy').hidden)Object.assign(panel,{mode:'loading',title:el('msg').textContent,body:'Aguarde um instante.'});
 else if(moving&&!paused)Object.assign(panel,{mode:'walk',title:'',body:el('leg').textContent});
 else if(el('aceito'))Object.assign(panel,{mode:'termo',body:term});
 else{
  const images=[...root.querySelectorAll('img')];
  if(images.length){
   if(images.some(v=>!v.complete||!v.naturalWidth)){panel.mode='loading';panel.title='Carregando imagens';panel.body=''}
   else{
    panel.mode='plates';
    for(const img of images){
      const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;
      c.getContext('2d').drawImage(img,0,0);panel.images.push(c.toDataURL('image/jpeg',.96).split(',')[1])
    }
   }
  }
  if(root.querySelector('#text')){panel.mode='texto';panel.entry=el('text').value;panel.title=panel.body;panel.body=''}
  for(const b of root.querySelectorAll('button')){
   if(!b.id||b.disabled&&!(b.id==='a0'&&panel.mode==='texto'))continue;
   panel.actions.push(['v_'+b.id,b.textContent,b.classList.contains('primary')])
  }
  if(el('continuar')||root.querySelector('#exit')&&panel.mode==='sheet'&&s?.step===4)panel.actions.push(['gloves','Ajustar mãos',false])
 }
 window.cuPanel=JSON.stringify(panel)
}
window.cuXRSelect=(k,answer)=>setTimeout(()=>{
 if(!immersive)return;
 const id=k==='accept'?'aceito':k==='exit'?'sair':k.slice(2);
 const field=el('text');
 if(field&&el('modal').hidden){
   field.value=answer;field.oninput();
   if(id==='a0'&&!answer.trim())return;
 }
 el(id)?.click()
},0);
for(const id of ['main','modal','busy','hud'])new MutationObserver(syncXR).observe(el(id),{attributes:true,childList:true,subtree:true,attributeFilter:['hidden','disabled']});
function restoreAfterLoad(d,next){
 const info=d.equipamento||d;
 profile=info.perfil||'pc';render=info.apiSolicitada||'webgl';window.cuProfile=profile;
 if(xrMode()&&!d.closed)return prepareVR(next);
 return next()
}
function instructions(i,c){
 const p2=s.lista.startsWith('P2');
 if(c.titulo==='Prática')return controlHelp()+' Pratique olhar para os dois lados, pausar e retomar. Siga as setas verdes até o círculo no chão.';
 if(c.titulo==='Antes de começar')return controlHelp()+' Se sentir desconforto, interrompa a atividade.';
 return c.texto
}
function trialItem(item,stage){return item}
function gate(i){
 const c=plans['P2-01'].cards[i];
 panel('Teste · simule uma primeira participação de adulto',c.titulo,'<p class="lead">'+esc(c.texto)+'</p><div class="choices">'+c.opcoes.map((q,j)=>btn(q,'a'+j)).join('')+'</div>',btn('Sair','sair','quiet'));
 handle('sair',()=>goodbye());
 c.opcoes.forEach((q,j)=>handle('a'+j,()=>{
   if(i===2)return q==='Não'?gate(3):goodbye('Esta etapa é para quem ainda não participou.');
   if(!j||j===c.opcoes.length-1)return goodbye('Esta etapa exige confirmação de idade adulta.');
   requestToken=hex(crypto.getRandomValues(new Uint8Array(32)));
   sessionStorage.setItem(key,requestToken);
   allocate(q)
 }))
}
async function checkServer(){
 const control=new AbortController(),timer=setTimeout(()=>control.abort(),20000);
 try{
  const r=await rawFetch(cfg.endpoint,{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',signal:control.signal});
  const v=await r.json();
  if(!r.ok||v.versao!==version||v.edicao!==edicao||v.termo!==cfg.termo||v.itens!==cfg.itens||v.ambiente!=='equipe')throw Error();
  return true
 }finally{clearTimeout(timer)}
}
async function allocate(idade,retry=false){
 if(reserving)return;
 reserving=true;busy('Verificando o computador…');
 try{
   await database('put',JSON.stringify({idade,choice,...profileInfo()}));
   if(!demo){
    busy('Verificando o receptor de testes…');
    if(!await checkServer()&&!retry){await database('delete');return goodbye('O teste está indisponível.')}
   }
   busy('Verificando o computador…');
   await startPlatform();
   busy('Preparando sua atividade…');
   const r=demo?fake(choice,1):await api('reservar',{aceito:true,elegivel:true,escolha:choice});
   if(r.estado==='fechado'){await database('delete');return goodbye('O teste está indisponível.')}
   if(r.estado!=='reservada')return receipt(r);
   initialize(r,{tela_1:'Aceito participar',tela_2:'Não',tela_3:idade})
 }catch(e){
   panel('Antes da atividade','Não foi possível iniciar','<p>'+esc(setupOK?e.message:'Confira a conexão e use um navegador atualizado com WebGL 2 e armazenamento local. Se o problema persistir, fale com a equipe.')+'</p>',btn('Tentar novamente','reload','primary')+btn('Sair','sair'));
   handle('reload',()=>location.reload());handle('sair',async()=>{await database('delete');goodbye()})
 }finally{reserving=false}
}
async function home(){
 hdr.querySelector('.tag').textContent='Teste da equipe';
 if(!crypto.subtle)throw Error('Use uma conexão HTTPS ou o inicializador local.');
 const get=async (f,h)=>{const resp=await rawFetch(f,{cache:'no-cache'}),b=await resp.arrayBuffer();if(!resp.ok||await digest(b)!==h)throw Error('Arquivos de versões diferentes. Atualize a página.');return new TextDecoder().decode(b)};
 [term,plans]=await Promise.all([get('termo.txt',cfg.termo),get('provas.json',cfg.itens).then(JSON.parse)]);
 await openDb();
 requestToken=sessionStorage.getItem(key);
 if(!requestToken)return welcome();
 const raw=await database('get');
 if(!raw){sessionStorage.removeItem(key);return welcome()}
 const d=JSON.parse(raw);
 if(!d.id){choice=d.choice;panel('Antes da atividade','Continuar a preparação?','<p>Use a mesma aba para evitar outra reserva.</p>',btn('Continuar','resume','primary')+btn('Sair','sair'));handle('resume',()=>restoreAfterLoad(d,()=>allocate(d.idade,true)));handle('sair',async()=>{await database('delete');goodbye()});return}
 if(!Object.hasOwn(plans,d.lista)||d.version!==version||d.edicao!==edicao||d.termo!==cfg.termo||d.itensHash!==cfg.itens||d.ambiente!=='equipe'||!d.ensaio||d.coleta!==false||d.geometria!==plans[d.lista].sha)throw Error('Versão diferente. Procure a equipe da pesquisa.');
 if(d.enviada){
   s=d;task=plans[s.lista];
   return restoreAfterLoad(d,invitation)
 }
 panel('Sessão em andamento','Você já começou uma atividade nesta aba.','<p>Se foi você, retome a mesma sessão. Uma cena interrompida pode começar de novo.</p>',btn('Retomar','resume','primary')+btn('Descartar a atividade atual e encerrar','remover','quiet'));
 handle('remover',()=>{if(confirm('Apagar o rascunho desta sessão?')){s=d;discard()}});
 handle('resume',()=>restoreAfterLoad(d,async()=>{
   if(!d.closed)try{await startPlatform()}catch(err){return fault(err)}
   s=d;task=plans[s.lista];
   if(s.closed)return ending();
   if(s.revisaoMotor!==revisaoMotor)s.trocaMotor={para:revisaoMotor,tentativas:s.attempts.length};record('retomada');
   const a=s.attempts.at(-1);
   if(a&&!a.reason){closeAttempt(a,'interrupcao');record('reinicio_por_interrupcao')}
   draw()
 }))
}
function leaveSession(){
 const m=el('modal'),prev=[...m.childNodes],was=m.hidden;m.hidden=false;
 m.innerHTML='<section class="panel sheet"><span class="label">Participação voluntária</span><h1>Deseja encerrar?</h1><p>Você pode decidir sobre o envio do que já respondeu ou apagar o rascunho agora.</p><div class="row">'+btn('Voltar à atividade','voltar','primary')+btn('Encerrar e revisar envio','manter')+btn('Descartar e sair','retirar','danger')+'</div></section>';
 handle('voltar',()=>{m.replaceChildren(...prev);m.hidden=was});
 handle('manter',()=>end('encerrado'));handle('retirar',()=>{ask('Descartar somente a atividade atual e encerrar?',()=>end('retirada'))});el('voltar').focus()
}
function downloadRecord(){
 const b=new Blob([JSON.stringify(s)],{type:'application/json'});
 const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=version+'-'+('EQUIPE-')+s.id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
async function forget(){
 closed=true;await writing;
 try{await database('delete')}catch(e){return false}
 sessionStorage.removeItem(key);el('alerta')?.remove();s=null;task=null;media=null;return true
}
async function receipt(r){
 const clean=await forget();
 const ok=r.estado==='recebida';
 panel('Teste da equipe',ok?'Envio de teste confirmado':'Rascunho descartado',
 (ok?'<p>Arquivo recebido na pasta privada da equipe. Identifique o teste pelo código abaixo.</p><p class="note code">'+esc(r.id)+'</p>':'<p>Nenhum arquivo novo foi enviado.</p>')+
 '<p>Nenhuma vaga da pesquisa foi usada.</p>'+(clean?'':'<p>Limpe o rascunho deste site no navegador.</p>'),
 btn('Novo teste','inicio','primary'));
 handle('inicio',()=>{equipeSenha='';location.reload()});

}
async function discard(){
 exitVR();
 if(closed)return;
 const id=s.id, uncertain=s.autorizouEnvio;
 if(demo)return receipt({estado:'ensaio'});
 busy('Descartando o rascunho…');
 const clean=await forget();
 try{const r=await api('descartar',{id});if(r.estado==='recebida')return receipt(r)}catch(e){}
 panel('Participação encerrada',clean?'Rascunho descartado.':'Limpe os dados deste site.',uncertain?'<p>Se houve uma tentativa de envio, peça à equipe que confira e retire o registro com o código abaixo.</p><p class="note code">'+esc(id)+'</p><p>'+address+'</p>':'<p>Nenhuma resposta desta atividade foi enviada. Envios anteriores permanecem registrados.</p>',linkTerm)
}
function offer(){
 if(s.closed!=='concluido'||task.protocolo==='P3')return '';
 return s.alocacao.etapa===2?'P3':task.protocolo==='P1'?'P2':'P1'
}
function fake(code,i,prior){
 const pid=prior?.participante||crypto.randomUUID();
 return {id:pid+'-'+i,participante:pid,estado:'reservada',aceite:prior?.aceite||new Date().toISOString(),alocacao:{code,modo:'simulacao',etapa:i,ordem:prior?.alocacao.ordem||(code.startsWith('P1')?'P1-P2':'P2-P1')}}
}
function initialize(r,answers){
 task=plans[r.alocacao.code];
 const n=r.alocacao.etapa;
 closed=false;media=null;paused=false;activeItem=null;
 s={version,edicao,revisaoMotor,pacoteSHA,id:r.id,participante:r.participante,aceite:r.aceite,ensaio:true,coleta:false,ambiente:'equipe',modo:task.protocolo==='P2'?'manual':'caminhada',distribuicao:'web-equipe',equipamento:profileInfo(),lista:task.lista,alocacao:r.alocacao,condicao:task.condition,geometria:task.sha,familia:task.family,termo:cfg.termo,itensHash:cfg.itens,begin:now(),events:[],answers,attempts:[],step:n===1?4:9};
 Object.assign(s,task.bloco?P1.info(task,r.alocacao):task.protocolo==='P3'?{par:task.par,sequencia:task.sequencia,origem:task.origem,posicao:task.posicao,viabilidade:true,motorP3:'CU10-R74',cenarioP3:task.itens[4].k,vidro:'uniforme_5_16',paredes:'sem_pesos_espaciais_1338',lods:'automaticos'}:{vidro:'uniforme_5_16',preparacao:'exploracao_livre',paredes:'sem_pesos_espaciais_1338',lods:'automaticos',par:'P2'+task.family});
 record('abertura',{monitor:[screen.width,screen.height,innerWidth,innerHeight,devicePixelRatio],termo:s.termo,perfilReutilizado:n>1});
 save();draw()
}
async function continuar(){
 if(reserving)return;
 reserving=true;
 try{
   busy('Preparando sua próxima atividade…');
   if(!setupOK)await startPlatform();
   const q=demo?fake({P1:'P1-67-01',P2:'P2-01',P3:'P3-01'}[offer()],s.alocacao.etapa+1,s):await api('continuar',{id:s.id,aceito:true});
   if(q.estado!=='reservada')return receipt(q);
   if(q.participante!==s.participante||q.alocacao.etapa!==s.alocacao.etapa+1||!q.alocacao.code.startsWith(offer()))throw Error();
   const profileAnswers=Object.fromEntries(Object.entries(s.answers).filter(([k])=>/^tela_[1-8]$/.test(k)));
   initialize(q,profileAnswers)
 }catch(e){invitation('As respostas enviadas estão salvas. Confira a conexão e os controles e tente de novo.')}
 finally{reserving=false}
}
function invitation(error=''){
 const n=offer();
 const duration=n==='P3'?'25 a 35 minutos':'8 a 12 minutos';
 panel('Teste da equipe · envio confirmado','Quer fazer mais uma atividade?',
 '<p class="lead">Reserve mais '+duration+'.</p><p>Se encerrar aqui, suas respostas já enviadas serão mantidas.</p><p class="fine">Código de participação　'+esc(s.participante)+'</p><p role="alert">'+esc(error)+'</p>',
 btn('Sim, continuar','iniciarOutra','primary')+btn('Encerrar aqui','fechar'));
 handle('iniciarOutra',()=>xrMode()&&!immersive?prepareVR(continuar):continuar());
 handle('fechar',()=>receipt({estado:demo?'ensaio':'recebida',id:s.participante}))
}
async function ending(){
 exitVR();
 if(s.closed==='retirada')return discard();
 if(s.enviada)return invitation();
 busy('Preparando o registro…');await save();
 const n=offer();
 const controls=demo?'':'<label class="consent"><input type="checkbox" id="autorizo">Autorizo o envio destes dados fictícios à pasta de testes da equipe.</label>';
 panel('Teste da equipe · '+s.lista,demo?'Ensaio concluído':s.closed==='concluido'?'Atividade concluída':'Atividade interrompida','<p>'+(demo?'Simulação local, sem transmissão e sem reserva.':'O arquivo de teste inclui respostas, tempos, movimentos e informações da exibição. Nenhuma vaga da pesquisa será usada.')+'</p>'+controls+'<p id="avisos" role="alert"></p><p class="fine">Código de participação　'+esc(s.participante)+'</p>',btn('Enviar respostas de teste','enviar','primary')+btn('Baixar minha cópia','baixar')+(demo?btn('Encerrar ensaio','descartar','quiet'):btn('Descartar esta atividade e sair','descartar','quiet'))+linkTerm);
 if(demo)handle('descartar',discard);
 handle('baixar',downloadRecord);
 if(!demo)handle('descartar',()=>{if(confirm('Descartar apenas esta atividade? Envios anteriores serão mantidos.'))discard()});
 const consent=el('autorizo'),send=el('enviar');
 function lock(b){send.disabled=b}
 if(consent){lock(true);consent.onchange=()=>lock(!consent.checked)}
 async function sendIt(){
   if(send.disabled||(!demo&&!consent.checked))return;
   lock(true);
   if(consent){consent.disabled=el('descartar').disabled=true;s.autorizouEnvio=true;s.conferencia=Conferencia.verificar(s,task,cfg);await save()}
   el('avisos').textContent='Aguarde a confirmação…';
   try{
     const r=demo?{estado:'ensaio',id:s.id}:await api('enviar',{id:s.id,autorizo:true,dados:JSON.stringify(s)});
     if(!demo&&!['recebida','sem_envio'].includes(r.estado))throw Error();
     if(!n||r.estado==='sem_envio')return receipt({...r,id:s.participante});
     s.enviada=true;
     s.answers=Object.fromEntries(Object.entries(s.answers).filter(([k])=>/^tela_[1-8]$/.test(k)));
     s.events=[];s.attempts=[];await save();invitation()
   }catch(e){
     el('avisos').textContent='Sem confirmação. Tente de novo nesta aba. A mesma atividade não será enviada duas vezes.';
     lock(false);if(consent)consent.disabled=el('descartar').disabled=false
   }
 }
 handle('enviar',sendIt)
}
window.cuTransition=t=>{if(media){media.inicioTransicao=t;record('transicao',{t})}};
// O fim da cortina, o desenho no motor e a liberação não são o mesmo evento.
window.cuDrawn=ms=>{
 if(media?.stage!=='search')return;
 media.desenhoMs=ms;record('primeiro_desenho_busca',{msDesdeCortinaRetirada:ms})
};
window.cuControls=ms=>{
 if(media?.stage!=='search')return;
 media.controlesMs=ms;clearAxes();keys.clear();
 el('move').hidden=el('look').hidden=profile!=='touch'||paused;
 record('controles_busca',{msDesdeCortinaRetirada:ms});save()
};
window.cuSearch=dt=>{
 const a=media;
 if(!a||a.stage!=='film')return;
 a.transicaoMs=Math.round(dt*1000);closeAttempt(a,'film');
 record('fim_cortina',{duracaoMs:a.transicaoMs});
 activeItem={item:task.itens[4],stage:'search',legend:'Encontre a estação'};
 media=fresh('search');media.map=a.map;media.label='Estação';media.indiceIntervalo=s.attempts.indexOf(a);media.guia=false;media.dimensoes=[canvas.width,canvas.height];
 clearAxes();keys.clear();registrarTela();s.attempts.push(media);record('pronto',{stage:'search'});el('leg').textContent=activeItem.legend;save()
};
function reportWalk(a){
 const item=task.itens[task.cards[a.step].seq];
 let path=0,last=null,back=0,progress=0,far=0;
 for(const [t,x,z] of a.track){
   let best=Infinity,at=0;
   for(let i=0;i<item.xy.length;i++){
     const [px,pz]=item.xy[i],d=(x-px)**2+(z-pz)**2;
     if(d<best){at=i;best=d}
   }
   if(last){path+=Math.hypot(x-last.x,z-last.z);back+=Math.max(0,last.at-at)}
   far=Math.max(far,Math.sqrt(best));progress=Math.max(progress,at);last={x,z,at}
 }
 const m=item.m/(item.xy.length-1);
 a.exploracao={metros:path,retornoProjetado:back*m,maiorDesvio:far,progresso:progress*m,chegou:a.reason==='arrival'}
}
// O motor R67 endereça os mapas a partir da raiz. A publicação pode estar em uma subpasta.
window.fetch=async function(input,init){
 const url=new URL(input instanceof Request?input.url:input,document.baseURI);
 if(url.href===new URL('cena.pck',document.baseURI).href){
   const resp=await rawFetch(url.href+'?r=771',init),data=await resp.arrayBuffer();
   if(!resp.ok||await digest(data)!==pacoteSHA)throw Error('Versão do motor incompatível. Atualize a página.');
   return new Response(data,{headers:{'Content-Type':'application/octet-stream','Content-Length':String(data.byteLength)}})
 }
 const file=url.pathname.slice(1);
 if(url.origin===location.origin&&/^(?:T00|B74|C74|R\d\d|X[12]0)(?:\.json|\.local|\.\d+\.bin)$/.test(file)){
   if(assets.has(file))return new Response(assets.get(file),{status:200,headers:{'Content-Type':file.endsWith('.json')?'application/json':'application/octet-stream'}});
   return rawFetch(new URL(file,document.baseURI),init)
 }
 return rawFetch(input,init)
};
let lastScene;
async function prepareNet(item,stage){
 const k=item.k,ini=performance.now();
 if(lastScene!==k){
   assets.clear();
   const expected=cfg.mapas[k];if(!expected)throw Error('Rua fora desta edição.');
   busy('Carregando a próxima cena…');
   let count=0;
   for(const file of expected.arquivos){
     const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),180000);
     try{
       const r=await rawFetch(new URL(file,document.baseURI),{signal:ctrl.signal});
       if(!r.ok)throw Error('Verifique a conexão e reabra a atividade.');
       const reader=r.body.getReader(),parts=[];
       while(true){
         const {value,done:end}=await reader.read();if(end)break;
         count+=value.byteLength;parts.push(value);el('prog').value=count/expected.bytes;
         el('msg').textContent='Carregando a cena… '+Math.floor(100*count/expected.bytes)+'%';
       }
       const b=await new Blob(parts).arrayBuffer();
       if(await digest(b)!==expected.hash[file])throw Error('Uma parte da cena está incompleta. Atualize a página.');
       assets.set(file,b)
     }finally{clearTimeout(timer)}
   }
 }
 try{
   await prepare(item,stage);lastScene=k;
   record('cena_preparada',{mapa:k,msCarga:Math.round(performance.now()-ini)})
 }finally{assets.clear()}
}
function registrarTela(){
 if(!media)return;
 const rect=canvas.getBoundingClientRect();
 const d=[canvas.width,canvas.height,+rect.width.toFixed(2),+rect.height.toFixed(2),window.devicePixelRatio];
 const history=media.apresentacao??=[];
 if(!history.length||d.some((x,i)=>history.at(-1).valores[i]!==x))history.push({segundos:media.active,valores:d})
}
addEventListener('resize',registrarTela);
document.addEventListener('fullscreenchange',registrarTela);
function fresh(code){
 const c=task.cards[s.step];
 return {stage:code,track:[],step:s.step,key:keyOf(c,s.step),start:now()-s.begin,active:0,frames:0}
}
function closeAttempt(run,reason){
 if(run.ultimaAmostra&&run.ultimaAmostra[0]>run.track.at(-1)?.[0])run.track.push(run.ultimaAmostra);
 if(run.stage==='film'){
   run.previsto=10;run.desvioUltimaAmostraMs=Math.round(1000*(run.active-10));
   run.desvioMs=Number.isFinite(run.inicioTransicao)?Math.round(1000*(run.inicioTransicao-10)):null
 }
 run.reason=reason;run.end=now()-s.begin;
 if(run.stage==='manual'&&task.protocolo==='P2')reportWalk(run);
 if(run.stage==='search'){
    run.scores=Medidas.score(run.track,task.d,reason);
    if(task.protocolo==='P3'&&run.track.length)
      run.p3=RegistroP3.ler(run.track.map(t=>t.slice(0,3)),task.d,['encerrado','retirada'].includes(reason)?'abandono':reason,task.controle);
 }
 record('fim_tentativa',{reason,stage:run.stage,active:run.active});
}
function end(reason){
 stopMotor();el('modal').hidden=true;paused=false;
 if(media&&!media.reason)closeAttempt(media,reason);
 media=null;s.closed=reason;s.totalMs=now()-s.begin;
 const first=s.attempts.find(a=>a.stage==='search');
 if(first)s.primeiraBusca=first.scores;
 if(task.protocolo==='P3'){
   const guides=s.attempts.filter(a=>a.stage==='walk'),intervals=s.attempts.filter(a=>a.stage==='film');
   s.resultadoP3={primeira:first?.p3??null,chegada:first?.reason==='arrival',exemplosCompletos:new Set(s.attempts.filter(a=>a.stage==='manual'&&a.reason==='arrival').map(a=>a.step)).size,guiasCompletos:new Set(guides.filter(a=>a.reason==='arrival').map(a=>a.step)).size,intervalos:intervals.length,primeiroFim:first?.reason??null,uso:'viabilidade'};
 }
 if(task.bloco)s.resultadoP1=P1.report(task,s);
 if(task.lista.startsWith('P2')&&s.attempts.some(a=>['manual','film'].includes(a.stage)&&task.cards[a.step].titulo.startsWith('Consulta'))){
    s.resultado=Medidas.consultas(task.cards,s.answers,task.answers);
    if(s.attempts.some(a=>a.reason==='interrupcao'||a.reason==='falha'))s.resultado.revisarExposicao=true
 }
 if(s.resultado){
    const r=s.resultado;
    r.fracaoBruta=r.fracao;
    r.fracao=r.respondidas===4?r.fracaoBruta:null;
    r.incerto=r.consultas.filter(x=>x.resposta==='Não sei').length;
    r.recusa=r.consultas.filter(x=>x.resposta==='Prefiro não responder').length;
    r.escolhas=r.respondidas-r.incerto-r.recusa;
    r.somenteLetras=r.escolhas?r.acertos/r.escolhas:null;
    const runs=s.attempts.filter(a=>a.stage==='manual');
    r.ruasConcluidas=new Set(runs.filter(a=>a.reason==='arrival').map(a=>a.step)).size;
    r.exposicaoCompleta=r.ruasConcluidas===12;
    r.tempoAtivo=runs.reduce((n,a)=>n+a.active,0);
    r.tentativas=runs.length;
    r.revisarExposicao||=runs.length!==12;
    r.revisarExposicao=!!r.revisarExposicao||!r.exposicaoCompleta||s.events.some(e=>e.event==='falha'||e.event==='retomada')
 }
 record('encerramento',{reason});s.conferencia=Conferencia.verificar(s,task,cfg);ending()
}
function next(value){
 if(s.closed)return;
 const c=task.cards[s.step];
 if(value!=null)s.answers[keyOf(c,s.step)]=value;
 record('avanco',{elapsed:now()-rt});
 if(c.etapa==='Fim'||s.step+1>=task.cards.length)return end('concluido');
 if(c.etapa==='Entrada'&&c.titulo==='Participação anterior'&&value!=='Não')return end('participacao_anterior');
 if(c.titulo==='Faixa etária'&&(value==='Até 17 anos'||value==='Prefiro não responder'))return end('idade_nao_confirmada');
 if(value==='Sair')return end('saida');
 s.step++;if(s.step===10&&s.alocacao.etapa>1)s.step++;save();draw()
}
function draw(){
 scene(false);done();paused=false;el('modal').hidden=true;rt=now();window.scrollTo(0,0);
 const i=s.step,c=task.cards[i],prev=task.cards[i-1],name=c.titulo;
 record('tela',{titulo:name});save();
 if(c.seq!==undefined)return launch(task.itens[c.seq],'manual',c.texto);
 const post=c.etapa==='Após a prova',form=c.etapa==='Perfil',walk=c.rota!==undefined,practice=name==='Prática';
 const back=(post||form&&i>4)&&prev?.etapa===c.etapa;
 const opts=practice||walk?[practice?'Iniciar prática':c.etapa==='Busca'?'Começar a busca':'Começar caminhada']:c.opcoes;
 const optional=['Resposta breve','Escrever uma resposta'].includes(opts[0]);
 let copy=instructions(i,c);
 const group=task.cards.filter((x,j)=>j>=4&&x.etapa===c.etapa);
 let html='<section class="panel sheet"><div class="bar"><span class="label">'+esc(c.etapa)+(post||form?' &nbsp; '+(group.indexOf(c)+1)+' / '+group.length:'')+'</span>'+btn('Encerrar','exit','link')+'</div><h1>'+esc(name)+'</h1><p class="question">'+esc(copy)+'</p>';
 if(optional)html+='<textarea id="text" maxlength="1100" aria-label="Sua resposta" placeholder="Digite sua resposta aqui"></textarea><small>Evite nomes e dados pessoais.</small>';
 const sel=s.answers[keyOf(c,i)];
 if(c.figs)html+='<div class="pictures">'+c.figs.map((id,j)=>'<button disabled id="a'+j+'" class="'+(sel===opts[j]?'chosen':'')+'"><img src="'+s.lista+'-'+id+'.jpg" alt="">Imagem '+(j+1)+'</button>').join('')+'</div>';
 html+='<div class="'+(opts.length>3&&!c.figs?'choices':'row')+'">'+opts.map((q,j)=>c.figs&&j<2?'':btn(optional&&!j?'Continuar':q,'a'+j,sel===q?'chosen':(!j&&(optional||opts.length<3)?'primary':''))).join('')+'</div>';
 if(back)html+='<div class="line">'+btn('Voltar à pergunta anterior','back','quiet')+'</div>';
 screenMain.innerHTML=html+'</section>';
 if(c.figs){
    const root=screenMain.querySelector('.pictures'),buttons=opts.map((_,j)=>el('a'+j));
    buttons.forEach(b=>b.disabled=true);root.style.visibility='hidden';
    Promise.all([...root.querySelectorAll('img')].map(img=>img.decode())).then(()=>{
      if(!root.isConnected||s.closed||s.step!==i)return;
      root.style.visibility='visible';buttons.forEach(b=>b.disabled=false);
      record('imagens_exibidas',{ordem:c.figs});save()
    }).catch(()=>{if(!root.isConnected)return;record('falha_imagens');fault(Error('Não foi possível carregar as duas imagens do cruzamento.'))})
 }
 if(back)handle('back',()=>{if(optional&&el('text').value.trim())s.answers[keyOf(c,i)]=el('text').value.trim();record('voltar');s.step--;draw()});
 handle('exit',()=>{leaveSession()});
 if(optional){
  el('text').value=sel&&!opts.includes(sel)?sel:'';
  el('text').oninput=()=>el('a0').disabled=!el('text').value.trim();el('text').oninput();virtualKeys();if(!padMode()&&!immersive)el('text').focus()
 }
 opts.forEach((q,j)=>handle('a'+j,()=>{
    if(practice)return launch(task.practice,'practice','Prática');
    if(walk&&task.protocolo==='P3'&&c.etapa==='Busca'){
      if(s.attempts.some(a=>a.stage==='search'))return launch(task.itens[4],'search','Encontre a estação');
      return launch({...task.previa,busca:task.itens[4]},'film','Aguarde o aviso para caminhar')
    }
    if(walk)return launch(task.itens[c.rota],c.etapa==='Busca'?'search':'walk',c.etapa==='Busca'?'Encontre a biblioteca':task.protocolo==='P3'?'Área '+task.itens[c.rota].area+' · Siga as setas':'Caminhada guiada');
    next(optional&&!j?el('text').value.trim():q)
 }))
}
let activeItem;
async function launch(item,stage,legend){
 activeItem={item,stage,legend};record('carregando',{mapa:item.k});save();
 try{
  await prepareNet(trialItem(item,stage),stage);
  media=fresh(stage);media.map=item.k;
  if(stage==='film'){media.cenaVisivel=!item.espera;media.tipoIntervalo=item.espera?'espera':'prévia'}
  media.label=item.title;
  if(task.bloco){media.origem=item.origem;media.destino=item.destino;media.guia=stage!=='search';media.dimensoes=[canvas.width,canvas.height]}
  media.lod='automático';
  registrarTela();s.attempts.push(media);record('pronto',{stage});save();
  el('leg').textContent=legend;el('hud').hidden=false;done();startMotor();
  if(!immersive&&document.hidden)pause('aba_oculta');
 }catch(e){fault(e)}
}
window.sample55=(t,x,z,yaw,pitch,j,d,hx,hy,hz,roll)=>{
 if(!media||paused)return;
 if(media.frames===1)media.primeiroIntervaloMs=Math.round(1000*(t-media.active));
 media.ultimaAmostra=[t,x,z,yaw,pitch].map(v=>+v.toFixed(4));
 if(media.stage==='film'&&t-media.active>(media.maiorIntervalo?.duracao||0))media.maiorIntervalo={inicio:media.active,fim:t,duracao:t-media.active};
 media.intervaloMaxMs=Math.max(media.intervaloMaxMs||0,Math.round(1000*(t-media.active)));media.frames++;media.active=t;
 if(!media.track.length||t-media.track.at(-1)[0]>=.049||media.stage==='film'&&t>=10)
   {
   media.track.push([t,x,z,yaw,pitch].map(q=>+q.toFixed(4)));
   if(immersive)(media.visor??=[]).push([t,hx,hy,hz,roll].map(q=>+q.toFixed(4)))
  }
 if(now()-checkpoint>2200){checkpoint=now();save()}
};
window.end55=(reason,zona)=>{const attempt=media;if(!attempt||paused)return;
 if(zona&&task.lista.startsWith('P1')&&attempt.stage!=='practice')attempt.chegada=zona;
 setTimeout(()=>{if(media===attempt&&!attempt.reason)finish(reason)},0)
};
function finish(reason){
 if(!media||media.reason)return;
 stopMotor();paused=false;el('modal').hidden=true;
 const a=media;closeAttempt(a,reason);media=null;save();scene(false);
 if(a.stage==='film'||a.stage==='manual')return next(null);
 if(a.stage==='search')return next(null);
 const q=activeItem.item;
 const title=reason==='pulo'?'Caminhada pulada':a.stage==='practice'?'Prática concluída':q.destino==='Estação'?'Você chegou à estação':q.destino==='Biblioteca'?'Você chegou à biblioteca':'Você chegou à floricultura';
 const show=reason==='arrival'&&a.stage==='walk'&&task.lista.startsWith('P1')&&q.entrada;
 screenMain.innerHTML='<section class="panel sheet"><span class="label">Caminhos urbanos</span><h1>'+title+'</h1>'+(show?'<img id="entrada" alt="Entrada da '+esc(q.destino.toLowerCase())+'" style="display:block;width:100%;height:auto;max-height:50vh;object-fit:contain;border-radius:10px;margin:12px auto" src="'+esc(q.entrada)+'">':'')+'<div class="row">'+btn('Continuar','keep','primary')+'</div></section>';
 if(show){
   const img=el('entrada'),button=el('keep');button.disabled=true;
   const stamp=now();
   img.decode().then(()=>{a.vistaFinal={arquivo:q.entrada,ok:true,carga:now()-stamp};record('entrada_exibida',a.vistaFinal);save()}).catch(()=>{a.vistaFinal={arquivo:q.entrada,ok:false};record('falha_entrada',a.vistaFinal);save()}).finally(()=>button.disabled=false)
 }
 if(a.stage==='practice'){
   el('keep').insertAdjacentHTML('afterend',btn('Repetir a prática','again'));
   handle('again',()=>{record('repeticao_pratica');launch(task.practice,'practice','Prática')})
 }
 handle('keep',()=>{if(a.vistaFinal?.ok)record('fechar_vista',{arquivo:q.entrada});next(null)})
}
function pause(reason='pausa'){
 if(!media||paused)return;
 stopMotor();paused=true;record('pausa',{reason});save();
 const film=media.stage==='film',target=media.stage==='search'?'busca':media.stage==='practice'?'prática':'caminhada';
 const m=el('modal');m.hidden=false;
 m.innerHTML='<section class="panel sheet"><span class="label">Caminhos urbanos</span><h1>Atividade em pausa</h1><p>'+(film?'A sequência continuará do mesmo ponto.':controlHelp()+' Se reiniciar, a primeira tentativa continuará registrada.')+'</p><div class="row">'+btn('Continuar','continuar','primary')+(film?'':btn('Reiniciar '+target,'repeat')+btn('Pular '+target,'skip'))+'</div><div class="line">'+btn('Encerrar atividade','leave','quiet danger')+'</div></section>';
 handle('continuar',resumeMotion);el('continuar').focus();
 if(!film){
   handle('repeat',()=>{ask('Reiniciar esta '+target+'?',()=>{closeAttempt(media,'reinicio');media=null;paused=false;m.hidden=true;const {item,stage,legend}=activeItem;launch(item,stage,legend)})});
   handle('skip',()=>{ask('Pular esta '+target+'?',()=>finish('pulo'))})
 }
 handle('leave',()=>{leaveSession()})
}
function resumeMotion(){if(!paused)return;
 if(!padTest()||phone()&&innerWidth<innerHeight){el('modal').querySelector('p').textContent='Verifique o controle e a posição horizontal do aparelho.';return}record('continuar');paused=false;el('modal').hidden=true;startMotor()}
handle('pausa',()=>pause());
addEventListener('keydown',e=>{
 if(media&&!el('retirar')&&!e.repeat&&['p','escape'].includes(e.key.toLowerCase())){e.preventDefault();paused?resumeMotion():pause()}
});
document.addEventListener('visibilitychange',()=>{if(!immersive&&document.hidden)pause('aba_oculta')});
addEventListener('blur',()=>{if(!immersive&&media)pause('foco')});
addEventListener('pagehide',()=>{if(s&&!s.closed)save()});
function fault(e){
 done();stopMotor();scene(false);el('modal').hidden=true;
 if(media){closeAttempt(media,'falha');media=null}
 if(s){record('falha',{mensagem:e.message});save()}
 screenMain.innerHTML='<section class="panel sheet"><h1>Falha ao preparar a sessão</h1><p>'+esc(e.message)+'</p>'+btn('Reabrir atividade','reload')+'</section>';
 handle('reload',()=>location.reload());if(s&&!s.closed){screenMain.insertAdjacentHTML('beforeend',btn('Encerrar por falha técnica','falha'));handle('falha',()=>end('falha'));screenMain.insertAdjacentHTML('beforeend',btn('Descartar e sair','retirar'));handle('retirar',()=>{ask('Descartar as respostas e sair?',()=>end('retirada'))})}
}
let equipeSenha='';
function acessoEquipe(){
 panel('Teste da equipe','Acessar o ambiente de testes',
 '<p class="lead">Use dados fictícios. Os envios ficam em uma pasta privada de testes e não ocupam vagas da pesquisa.</p>'+
 '<label class="access-label" for="chaveEquipe">Código da equipe</label>'+
 '<div class="access-entry"><input type="password" id="chaveEquipe" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="XXXX-XXXX-XXXX" maxlength="32" aria-describedby="dicaChave"><button id="revelar" class="quiet" aria-pressed="false">Mostrar</button></div>'+
 '<small id="dicaChave">Com ou sem hífens. O código será solicitado novamente se você recarregar a página.</small><p role="status" id="feedback"></p>',
 btn('Acessar testes','entrarEquipe','primary'));
 screenMain.querySelector('section').classList.add('entrance','loginTeam');
 const input=el('chaveEquipe'),send=el('entrarEquipe'),fb=el('feedback'),show=el('revelar');
 handle('revelar',()=>{const hidden=input.type==='password';input.type=hidden?'text':'password';show.textContent=hidden?'Ocultar':'Mostrar';show.setAttribute('aria-pressed',String(hidden))});
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();send.click()}};
 handle('entrarEquipe',async()=>{
  if(send.disabled)return;
  const normalized=input.value.toUpperCase().replace(/[\s-]/g,'');
  if(!/^[A-Z0-9]{12}$/.test(normalized)){fb.textContent='Confira as 12 letras e números do código.';input.focus();return}
  input.disabled=send.disabled=show.disabled=true;fb.textContent='Conferindo o acesso…';
  equipeSenha=normalized;
  try{
   const q=await api('acesso');
   if(!q.ok)throw Error();
   input.value='';busy('Preparando o ambiente de testes…');home().catch(fault)
  }catch(e){
   equipeSenha='';input.disabled=send.disabled=show.disabled=false;
   fb.textContent=e.name==='Acesso'?'Código não aceito. Confira o código da equipe.':'Não foi possível confirmar o acesso. Confira sua conexão e tente novamente.';
   input.focus();input.select()
  }
 })
}
function escolhaEquipe(){
 return '<div class="setup teamPick"><label>Atividade inicial<select id="protocolo"><option value="auto">Sortear P1 ou P2</option><option value="P1">P1 · Biblioteca</option><option value="P2">P2 · Áreas</option><option value="P3">P3 · Estação</option></select></label><label>Lista<select id="teste"><option value="auto">Sortear lista</option></select></label></div><small id="ordemEquipe"></small>'
}
function configurarEscolha(){
 const a=el('protocolo'),b=el('teste');
 const atualizar=()=>{
  const k=a.value;
  b.replaceChildren(new Option('Sortear lista',k));b.disabled=k==='auto';
  if(k!=='auto')Object.keys(plans).filter(v=>v.startsWith(k+'-')).sort().forEach(v=>b.add(new Option(v,v)));
  el('ordemEquipe').textContent=k==='P3'?'Teste direto do P3. O envio encerra a sessão.':k==='auto'?'O sorteio define a primeira atividade. As demais são opcionais.':('Depois do '+k+', você pode testar o '+(k==='P1'?'P2':'P1')+' e depois o P3. As próximas listas são sorteadas.')
 };
 a.onchange=atualizar;atualizar()
}

acessoEquipe();
