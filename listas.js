'use strict';
const P1=(()=>{
 function info(t,alocacao){
   return {uso:t.uso,par:t.par,entrada:'percurso_ou_frente',vista:'apos_guia',alocacao,
    desenho:{codigo:t.codigo,base:t.base,bloco:t.bloco,relacao:t.relacao,giroMercado:t.giroMercado,giroBusca:t.giroBusca,
     viaEntrada:t.d[0].enter,viaCorreta:t.d[0].right,viaReta:t.reta,ordem:t.itens.slice(0,3).map(x=>x.origem),imagens:t.cards[19].figs}}
 }
 function report(t,s){
   const first=s.attempts.find(a=>a.stage==='search');
   function classify(m){
    if(!first)return null;
    const z=first.scores[m],v=z.D1?.via;
    const lado=v==null?null:v===t.reta?'F':v===t.d[0].enter?'R':v===t.d[0].right?t.giroBusca:t.giroBusca==='E'?'D':'E';
    return {via:v??null,direcao:lado,acerto:z.primeira,mesmoGiroDoMercado:['D','E'].includes(lado)?lado===t.giroMercado:null}
   }
   const probe=(n,answer)=>{const r=s.answers['tela_'+n];return {resposta:r??null,acerto:!r||['Prefiro não responder','Não sei'].includes(r)?null:+(r===answer)}};
   const treinos=[12,13,14].map(n=>{
    const a=s.attempts.filter(x=>x.step===n);
    return {origem:t.itens[n-12].origem,fins:a.map(x=>x.reason),imagemOK:a.some(x=>x.vistaFinal?.ok)}
   });
   return {principal12:classify(12),sensibilidade8:classify(8),primeiroFim:first?.reason??null,
      treinos,exposicaoCompleta:treinos.every(q=>q.imagemOK&&q.fins.includes('arrival')),
      revisar:s.attempts.some(x=>x.reason!=='arrival'||x.vistaFinal?.ok===false)||s.events.some(x=>['falha','falha_imagens'].includes(x.event)),
      reconhecimento:probe(19,t.cards[19].opcoes[t.answers.figs]),lembranca:probe(20,t.cards[20].opcoes[t.giroMercado==='E'?0:2])}
 }
 return {info,report}
})();
if(typeof module!=='undefined')module.exports=P1;