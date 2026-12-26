'use strict';
// R69 adiciona informação técnica e guarda a leitura bruta anterior.
const RegistroP3=(()=>{
 const orig=typeof module!=='undefined'&&module.exports?require('../cu10_r67_listas/pages/medidas.js'):Medidas;
 const dot=(p,q)=>p[0]*q[0]+p[1]*q[1],minus=(p,q)=>[p[0]-q[0],p[1]-q[1]];
 function zona(track,d){
    const entry=d.gates.find(g=>g.m===5&&g.id===d.enter);
    const axis=minus(entry.b,entry.a);
    for(let i=0;i<track.length;i++){
        let a=track[i],p=a.slice(1);
        if(Math.hypot(...minus(p,d.center))<=5)return {t:a[0],i,tipo:'centro'};
        if(i===track.length-1)continue;
        let b=track[i+1],q=b.slice(1),v=minus(q,p),x=dot(minus(p,entry.a),entry.u),y=dot(minus(q,entry.a),entry.u);
        if(Math.abs(x)<.5&&Math.hypot(...minus(p,d.center))<=11)return {t:a[0],i,tipo:'faixa_R67'};
        if(x>=0&&y<=0&&y<x){
            const f=x/(x-y),r=[p[0]+v[0]*f,p[1]+v[1]*f],s=dot(minus(r,entry.a),axis)/dot(axis,axis);
            if(s>=-1e-5&&s<=1.00001)return {t:a[0]+f*(b[0]-a[0]),i:i+1,tipo:'entrada'}
        }
        const h=minus(p,d.center),B=dot(h,v),A=dot(v,v),D=B*B-A*(dot(h,h)-25);
        if(A>0&&D>=0){const f=(-B-Math.sqrt(D))/A;if(f>=0&&f<=1)return {t:a[0]+f*(b[0]-a[0]),i:i+1,tipo:'centro'}}
    }return null
 }
 function ler(track,d,why,checks){
   if(!track.length||d.length!==2||track.some((p,i)=>p.length!==3||!p.every(Number.isFinite)||(i&&p[0]<track[i-1][0])))throw Error('Trajetória inválida');
   if(!['arrival','falha','interrupcao','time','pulo','reinicio','abandono'].includes(why))throw Error('Indique o motivo de término');
   const raw=orig.score(track,d,why),acc=zona(track,d[1]),separate=orig.score(track,[d[1]],why);
   const qc=d.map(v=>checks[v.enter+'-'+v.right]);
   const result={raw,acessoD2:acc,reason:why};
   for(const m of [12,8]){
     const q=raw[m],bad=qc.map(x=>!x||x.problem.includes(m));
     result[m]={D1:q.D1,D2:q.D2,saidaD2_independente:separate[m].D1,
       h3:bad[0]?null:q.primeira,h4:bad.some(Boolean)?null:q.conjunto,controle:bad.map(x=>x?'rever':'concordante')};
   }
   return result
 }
 return {ler,zona}
})();
if(typeof module!=='undefined')module.exports=RegistroP3;
