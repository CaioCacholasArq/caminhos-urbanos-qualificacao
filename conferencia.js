'use strict';
// Conferência não destrutiva. O controle privado reexecuta esta rotina sobre os JSON recebidos.
window.Conferencia=(()=>{
 const versao='R77.1',eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const finite=Number.isFinite;
 function verificar(s,t,cfg){
   const pendencias=[],avisos=[],dados={};
   const check=(ok,k)=>{if(!ok&&!pendencias.includes(k))pendencias.push(k)};
   const note=k=>{if(!avisos.includes(k))avisos.push(k)};
   const final=()=>({versao,situacao:pendencias.length?'rever':s.closed==='concluido'?'conferido':'parcial',pendencias,avisos,dados});
   try{
    const a=s.alocacao,p=t.protocolo,done=s.closed==='concluido',r=s.attempts,ev=s.events;
    check(s.version==='CU10-R74'&&s.edicao===cfg.edicao&&s.termo===cfg.termo&&s.itensHash===cfg.itens,'edicao_termo_roteiro');
    check(a.code===s.lista&&s.lista===t.lista&&t.sha===s.geometria&&s.condicao===t.condition&&t.family===s.familia,'lista_cenario');
    check(!s.trocaMotor&&s.revisaoMotor===versao,'revisao_motor');
    check(s.ensaio===true?s.coleta===false:s.ensaio===false&&s.coleta===true&&s.distribuicao==='web'&&a.modo==='sequencia_voluntaria','ambiente');
    check(s.equipamento?.perfil&&s.equipamento?.api&&s.equipamento?.controle,'equipamento');
    check(Array.isArray(r)&&Array.isArray(ev)&&ev.some(e=>e.event==='encerramento'),'eventos');
    check(s.closed==='falha'||s.closed==='encerrado'||done,'fim');
    if(done)check(s.step===t.cards.length-1,'ultima_tela');
    const first=r.find(v=>v.stage==='search'),walk=r.filter(v=>v.stage==='walk'),manual=r.filter(v=>v.stage==='manual');
    const count=arr=>new Set(arr.filter(v=>v.reason==='arrival').map(v=>v.step)).size;
    check(!done||r.some(v=>v.stage==='practice')===(a.etapa===1),'pratica_posicao');
    dados.tempoAtivoS=+r.reduce((u,v)=>u+v.active,0).toFixed(3);
    check(finite(s.totalMs)&&s.totalMs>=0&&s.totalMs+1>=dados.tempoAtivoS*1000,'tempo_incompativel');
    dados.retomadas=ev.filter(e=>e.event==='retomada').length;
    dados.pausas=ev.filter(e=>e.event==='pausa').length;
    dados.intervaloMaxMs=0;
    for(const [i,v]of r.entries()){
      const k=code=>code+'@'+i;
      check(v.reason&&finite(v.start)&&finite(v.end)&&v.start<=v.end&&v.end<=s.totalMs&&(!i||v.start>=r[i-1].end),'cronologia@'+i);
      check(v.map===(v.stage==='practice'?t.practice.k:v.stage==='film'?t.previa?.k:t.itens[t.cards[v.step]?.seq??t.cards[v.step]?.rota]?.k),'mapa@'+i);
      if(v.reason!=='arrival'&&v.reason!=='film')note(k(v.reason));
      const tr=v.track;
      check(v.frames>0&&tr.length&&tr.every((z,j)=>z.length===5&&z.every(finite)&&(!j||z[0]>=tr[j-1][0]))&&finite(v.active)&&Math.abs(tr.at(-1)[0]-v.active)<.001,k('trajetoria'));
      if(s.equipamento.visor)check(v.visor?.length&&v.visor.every(z=>z.length===5&&z.every(finite)),k('visor'));
      check(v.apresentacao?.some(q=>q.valores[0]>0&&q.valores[1]>0),k('resolucao'));
      check(finite(v.intervaloMaxMs)&&v.intervaloMaxMs>=0,k('intervalos'));
      dados.intervaloMaxMs=Math.max(dados.intervaloMaxMs,v.intervaloMaxMs||0);
      // Sinal técnico comparado à transição programada. Nunca exclui um resultado.
      if(v.intervaloMaxMs>300)note(k('lacuna_maior_que_transicao'));
    }
    if(p==='P2'){
      const vals=t.answers.map((k,i)=>s.answers['consulta_'+(i+1)]??null);
      const letters=vals.filter(v=>'ABCD'.split('').includes(v));
      check(vals.every(v=>v===null||['A','B','C','D','Não sei','Prefiro não responder'].includes(v)),'opcoes');
      const score=vals.map((v,i)=>v===null?null:+(v===t.answers[i])),correct=score.filter(v=>v===1).length;
      const frac=vals.includes(null)?null:correct/4;
      Object.assign(dados,{consultas:score,fracao:frac,ruas:count(manual),tentativas:manual.length,letras:letters.length,fracaoLetras:letters.length?correct/letters.length:null});
      if(done)check(frac!==null,'consulta_ausente');
      if(manual.length!==12||count(manual)!==12)note('exposicao_incompleta_ou_repetida');
      for(const v of manual)check(['metros','progresso','maiorDesvio','retornoProjetado'].every(f=>finite(v.exploracao?.[f])),'exploracao');
      if(done||s.resultado){
        const q=s.resultado;
        check(q&&q.fracao===frac&&q.primeira===score[0]&&q.somenteLetras===dados.fracaoLetras&&q.incerto===vals.filter(x=>x==='Não sei').length&&q.recusa===vals.filter(x=>x==='Prefiro não responder').length&&q.ruasConcluidas===dados.ruas&&q.tentativas===manual.length,'resumo_P2')
      }
    }else{
      dados.buscaIniciada=!!first;dados.fimBusca=first?.reason??null;
      if(done)check(!!first,'busca_ausente');
      const missing=first&&(!first.track.length||!first.frames);
      if(first){
        const raw=Medidas.score(first.track,t.d,first.reason);
        check(eq(first.scores,raw)&&eq(s.primeiraBusca,raw),'primeira_busca');
        if(!raw[12].D1)note('sem_direcao_12');
        if(!raw[12].D1&&['reinicio','pulo'].includes(first.reason))note('interrupcao_voluntaria_sem_direcao');
        if(!raw[12].D1&&first.reason==='arrival')check(false,'chegada_sem_D1');
        if(raw[12].D1?.via!==raw[8].D1?.via)note('diferenca_D1_8_12');
        dados.d1=missing?null:raw[12].primeira;
      }
      if(p==='P1'){
        check(eq(s.resultadoP1,P1.report(t,s)),'resumo_P1');
        if(!s.resultadoP1?.exposicaoCompleta)note('treino_incompleto');
        if(walk.some(v=>v.reason==='arrival'&&!v.vistaFinal?.ok))check(false,'imagem_de_entrada_ausente');
        if(ev.some(e=>e.event==='falha_imagens'))check(false,'imagens_de_reconhecimento');
        if(done)check(ev.some(e=>e.event==='imagens_exibidas'),'reconhecimento_sem_imagem');
        if(done)check([18,19,20].every(i=>s.answers['tela_'+i]!=null),'pos_teste_P1')
      }else{
        const q=s.resultadoP3;
        check(t.origem===s.origem&&t.sequencia===s.sequencia&&t.par===s.par,'origem_ordem');
        check(q&&q.primeiroFim===(first?.reason??null)&&q.guiasCompletos===count(walk)&&q.exemplosCompletos===count(manual)&&q.chegada===(first?.reason==='arrival'),'resumo_P3');
        if(count(walk)!==4||count(manual)!==4)note('exposicao_P3_incompleta');
        if(first){
          const film=r[r.indexOf(first)-1];
          check(film?.stage==='film'&&film.reason==='film'&&first.indiceIntervalo===r.indexOf(film)&&film.cenaVisivel===(t.condition==='prévia')&&film.tipoIntervalo===t.condition,'intervalo_da_busca');
          check(film?.inicioTransicao>=10&&film.transicaoMs>=300&&film.desvioMs===Math.round(1000*(film.inicioTransicao-10)),'cronometro_intervalo');
          check(finite(first.desenhoMs)&&first.desenhoMs>=0&&first.controlesMs>=first.desenhoMs,'inicio_busca');
          if(first.controlesMs>300)note('liberacao_maior_que_transicao');
          dados.tempoAteControleMs=(film?.transicaoMs+first.controlesMs)||null;
          if(!missing){
            const z=RegistroP3.ler(first.track.map(x=>x.slice(0,3)),t.d,['encerrado','retirada'].includes(first.reason)?'abandono':first.reason,t.controle);
            check(eq(q.primeira,z)&&eq(first.p3,z),'decisoes_P3');
            dados.d1=z[12].h3;dados.conjunto=z[12].h4;dados.acessoD2=!!z.acessoD2;
            if(z[8].controle.includes('rever'))note('controle_8_indeterminado');
            else if(z[8].D2?.via!==z[12].D2?.via)note('diferenca_D2_8_12');
          }
        }
      }
    }
   }catch{check(false,'estrutura_incompleta')}
   return final()
 }
 return {verificar,versao}
})();