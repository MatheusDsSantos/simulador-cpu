/* psu3d.ts — as partes de uma fonte ATX, na ordem em que a energia passa por elas. */
import type { RamPart } from './ram3d';

export const PSU_PARTS: RamPart[] = [
  {
    id: 'inlet', nome: 'Entrada da tomada e chave',
    oQueE: 'O conector onde entra o cabo da tomada, com a chave liga/desliga ao lado.',
    paraQueServe: 'Receber a corrente alternada: 127 ou 220 V, invertendo o sentido 60 vezes por segundo.',
    numeroReal: 'Conector IEC C14, para até 10 A. Fontes modernas aceitam de 100 a 240 V sozinhas, sem chave seletora.',
    cor: '#55626d',
  },
  {
    id: 'emi', nome: 'Filtro de ruído (EMI)',
    oQueE: 'Pequenas bobinas e capacitores logo depois da entrada.',
    paraQueServe: 'Impedir que o chaveamento rápido da fonte volte pela tomada como interferência e atrapalhe outros aparelhos (e o contrário).',
    numeroReal: 'Capacitores X (entre fase e neutro) e Y (para o terra), e bobinas de modo comum. Exigido por norma em todas as fontes vendidas.',
    cor: '#7f77dd',
  },
  {
    id: 'bridge', nome: 'Ponte retificadora',
    oQueE: 'Um bloco com quatro diodos, preso num dissipador.',
    paraQueServe: 'Virar a corrente alternada em corrente num sentido só: o primeiro passo para chegar à corrente contínua.',
    numeroReal: 'Perde uns 2 a 4 W numa fonte de 650 W com carga; por isso tem dissipador.',
    cor: '#ef9f27',
  },
  {
    id: 'pfc', nome: 'PFC ativo (bobina grande)',
    oQueE: 'A bobina grande em forma de rosca, com um transistor que liga e desliga muito rápido.',
    paraQueServe: 'Puxar corrente da tomada em sintonia com a tensão, em vez de em picos, e elevar a tensão para uns 400 V contínuos.',
    numeroReal: 'Fator de potência acima de 0,95, chegando a 0,99. Sem PFC, a fiação da casa carrega corrente que não vira trabalho.',
    cor: '#c8651b',
  },
  {
    id: 'bulk', nome: 'Capacitor principal',
    oQueE: 'O cilindro grande: um capacitor de alta tensão.',
    paraQueServe: 'Guardar energia para o resto da fonte e segurar o PC ligado por um instante se a tomada piscar.',
    numeroReal: '400 a 450 V, de 330 a 680 µF. Segura uns 16 ms sem energia (tempo de "hold-up"). Pode guardar carga perigosa mesmo desligado: não se abre uma fonte.',
    cor: '#e24b4a',
  },
  {
    id: 'transformer', nome: 'Transistores e transformador',
    oQueE: 'Transistores ligam e desligam os 400 V dezenas de milhares de vezes por segundo, e o transformador (o bloco com fita amarela) passa a energia para o outro lado.',
    paraQueServe: 'Baixar a tensão para 12 V e isolar o PC da tomada. Chavear rápido é o que deixa o transformador pequeno.',
    numeroReal: 'Chaveamento entre 60 e 150 kHz. Um transformador de 60 Hz para a mesma potência pesaria vários quilos.',
    cor: '#1d9e75',
  },
  {
    id: 'secondary', nome: 'Lado de 12 V e conversores',
    oQueE: 'Depois do transformador: retificação, capacitores menores e os conversores que fazem 5 V e 3,3 V a partir dos 12 V.',
    paraQueServe: 'Entregar tensão contínua estável. Quase tudo no PC usa 12 V; 5 V e 3,3 V são para USB, SATA e memória.',
    numeroReal: 'Numa fonte de 650 W, a saída de 12 V costuma entregar até 54 A (648 W); 5 V e 3,3 V somados, só uns 100 W.',
    cor: '#378add',
  },
  {
    id: 'fan', nome: 'Ventoinha',
    oQueE: 'A ventoinha grande no topo, que gira mais rápido conforme a fonte esquenta.',
    paraQueServe: 'Tirar o calor que a própria fonte gera: a diferença entre o que vem da tomada e o que vai para as peças.',
    numeroReal: '120 a 140 mm. Fontes semi-passivas deixam a ventoinha parada abaixo de uns 30 a 40% de carga.',
    cor: '#9eadb2',
  },
  {
    id: 'modular', nome: 'Painel modular e cabos',
    oQueE: 'Os soquetes na frente, onde os cabos se encaixam: 24 pinos da placa-mãe, 8 pinos do processador, PCIe e SATA.',
    paraQueServe: 'Ligar só os cabos que o PC usa. Cada saída tem proteção contra corrente demais (OCP).',
    numeroReal: 'Proteções comuns: OCP (corrente), OVP (tensão alta), UVP (tensão baixa), OPP (potência total), SCP (curto) e OTP (temperatura). Foi a OPP que desligou o PC na lição.',
    cor: '#14202b',
  },
];
