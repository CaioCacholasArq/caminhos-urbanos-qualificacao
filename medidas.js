'use strict';
// Geometria em metros no plano local (x,z). Tempos em segundos ativos.
const Medidas=(()=>{
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1],sub=(a,b)=>[a[0]-b[0],a[1]-b[1]];
 function corte(p,q,g){
   const x=dot(sub(p,g.a),g.u),y=dot(sub(q,g.a),g.u);
   if(!(x<=0 && y>0))return;
   const t=-x/(y-x), u=sub(g.b,g.a),r=[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t],d=dot(sub(r,g.a),u)/dot(u,u);
   if(d>=-1e-5&&d<=1.00001)return {f:t,x:r[0],z:r[1],via:g.id}
 }
 function first(track,d,m,from){
   const arm=d.gates.find(g=>g.m===5&&g.id===d.enter);
   let ready=false;
   for(let j=from+1;j<track.length;j++){
     let a=track[j-1],b=track[j],p=a.slice(1,3),q=b.slice(1,3);
     if(!ready){
       const gap=dot(sub(p,arm.a),arm.u);
       if(corte(q,p,arm)||Math.hypot(...sub(p,d.center))<=5 || (Math.abs(gap)<.5&&Math.hypot(...sub(p,d.center))<=11)) ready=true;
     }
     if(!ready)continue;
     const h=d.gates.filter(g=>g.m===m).map(g=>corte(p,q,g)).filter(Boolean).sort((a,b)=>a.f-b.f)[0];
     if(h)return {...h,t:a[0]+h.f*(b[0]-a[0]),index:j,ok:h.via===d.right,retorno:h.via===d.enter};
   }
   return null;
 }
 function score(track,decisions,reason){
   const fail=['falha','interrupcao'].includes(reason),ret={};
   for(const m of [12,8]){
     const one=first(track,decisions[0],m,0);
     const two=decisions.length>1&&one?.ok?first(track,decisions[1],m,one.index):null;
     const a=one?+one.ok:fail?null:0;
     const joint=decisions.length<2?null:(a===0?0:two?+two.ok:fail?null:0);
     ret[m]={D1:one,D2:two,primeira:a,conjunto:joint}
   }
   return ret
 }
 function consultas(questions,answers,truth){
   const matches=questions.filter(q=>q.quest?.startsWith('consulta_')).map((q,i)=>{
      let v=answers[q.quest];return {resposta:v??null,acerto:v==null?null:+(truth[i]===v)}
   });
   const count=matches.filter(v=>v.acerto===1).length;
   return {consultas:matches,respondidas:matches.filter(r=>r.resposta!=null).length,acertos:count,fracao:count/4,primeira:matches[0].acerto}
 }
 return {score,consultas}
})();
if(typeof module!=='undefined')module.exports=Medidas;

