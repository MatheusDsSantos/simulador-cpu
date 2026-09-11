/* lessons.ts — lições guiadas (BRIEF §8).
   Cada lição é uma sequência de passos. Cada passo é um patch de configuração + um texto
   "o que observar" (+ opcionalmente a velocidade da simulação, em posição 0–100 do slider).
   Ao entrar num passo, o simulador aplica os patches acumulados até ali e volta a rodar. */
import type { ConfigPatch } from '../sim/engine';

export interface LessonStep {
  config: ConfigPatch;
  texto: string;
  speed?: number;
}

export interface Lesson {
  titulo: string;
  resumo: string;
  /** nível de detalhe (BRIEF §10) fixado ao começar a lição */
  nivel: 1 | 2 | 3 | 4 | 5;
  passos: LessonStep[];
}

const BASE_HW: ConfigPatch = { cores: 1, smt: false, clockGHz: 3, l1Lines: 8, l2Lines: 32, l3Lines: 256, ramLines: 4096, prefetch: true };

export const LESSONS: Lesson[] = [
  {
    titulo: 'O gargalo da memória',
    resumo: 'Por que o processador passa a maior parte do tempo esperando.',
    nivel: 2,
    passos: [
      { config: { ...BASE_HW, workload: 'aleatorio' },
        texto: 'Um núcleo rodando um programa que pula por muitos dados. Olhe a faixa do núcleo: quase sempre laranja (esperando). Olhe as partículas: quase todas laranjas, vindo da RAM, e andando devagar. O medidor "esperando memória" deve estar perto de 100%.' },
      { config: { clockGHz: 5 },
        texto: 'Subimos o clock para 5 GHz. As instruções por microssegundo subiram um pouco, mas nem perto de 67%. Veja no painel de latências: a RAM em nanossegundos não mudou, mas em ciclos ficou mais longe. O núcleo trabalha mais rápido e espera a mesma coisa.' },
      { config: { clockGHz: 3, l3Lines: 1024 },
        texto: 'Voltamos a 3 GHz e quadruplicamos a L3. Agora boa parte dos dados cabe na cache: as partículas ficam roxas (L3) em vez de laranjas e o desempenho melhora mais do que subir o clock melhorou. Para esta carga, cache vale mais que GHz.' },
    ],
  },
  {
    titulo: 'Cache e localidade',
    resumo: 'A ordem em que o programa acessa os dados muda tudo.',
    nivel: 2,
    passos: [
      { config: { ...BASE_HW, workload: 'sequencial', prefetch: false },
        texto: 'Um loop percorrendo um vetor em ordem, mas com o prefetcher desligado. Como o vetor é maior que as caches, cada dado é usado uma vez e expulso antes de ser usado de novo: 100% dos acessos vão até a RAM. Isso é o pior caso de uma política LRU com acesso sequencial.' },
      { config: { prefetch: true },
        texto: 'Ligamos o prefetcher. Ele percebe o padrão "100, 101, 102..." e traz os próximos dados antes de o núcleo pedir. O hit rate da L1 vai para ~100% e o núcleo fica verde quase o tempo todo. Mesmo hardware, mesmo programa: só a previsibilidade do acesso mudou o resultado dezenas de vezes.' },
      { config: { workload: 'aleatorio' },
        texto: 'Mesmo prefetcher, mas com acesso aleatório. Ele não tem o que prever, e o desempenho volta a ser péssimo. Lição para quem programa: percorrer dados em ordem (arrays) é muito mais rápido que pular por eles (listas encadeadas, hash maps grandes).' },
    ],
  },
  {
    titulo: 'Mais clock ajuda quando?',
    resumo: 'O GHz só manda dentro do chip.',
    nivel: 2,
    passos: [
      { config: { ...BASE_HW, workload: 'calculo' },
        texto: 'Carga de cálculo pesado a 3 GHz: quase nada de memória, núcleo verde o tempo todo. Anote as instruções por microssegundo.' },
      { config: { clockGHz: 5 },
        texto: 'A 5 GHz o número subiu cerca de 67%, proporcional ao clock. Quando o núcleo não espera ninguém, cada ciclo a mais vira trabalho a mais.' },
      { config: { workload: 'aleatorio', clockGHz: 3 },
        texto: 'Agora a carga aleatória a 3 GHz. Anote o número.' },
      { config: { clockGHz: 5 },
        texto: 'A 5 GHz. O ganho é bem menor, porque a maior parte do tempo é espera pela RAM, e essa espera em nanossegundos não mudou. Antes de pagar por GHz, vale saber onde o seu programa gasta o tempo.' },
    ],
  },
  {
    titulo: 'Mais núcleos ajudam quando?',
    resumo: 'Só se o trabalho puder ser dividido.',
    nivel: 3,
    passos: [
      { config: { ...BASE_HW, workload: 'serial' },
        texto: 'Uma tarefa que não pode ser dividida (uma thread de software só), em um núcleo.' },
      { config: { cores: 4 },
        texto: 'Quatro núcleos. Três ficam cinza (ociosos) e o desempenho não mudou nada. É a lei de Amdahl na prática: a parte serial do programa limita o ganho, não importa quantos núcleos você compre.' },
      { config: { workload: 'servidor', cores: 1 },
        texto: 'Agora muitas tarefas pequenas e independentes (como um servidor web atendendo vários usuários), em um núcleo.' },
      { config: { cores: 4 },
        texto: 'Quatro núcleos, e o desempenho quase quadruplica. Todos verdes ou laranjas, nenhum cinza. Mesma pergunta de sempre: o hardware certo depende da carga.' },
    ],
  },
  {
    titulo: 'Threads de hardware (SMT)',
    resumo: 'Duas filas no mesmo cozinheiro.',
    nivel: 3,
    passos: [
      { config: { ...BASE_HW, workload: 'servidor', cores: 2 },
        texto: 'Dois núcleos, uma thread cada, carga com bastante espera de memória. Repare quanto tempo as faixas ficam laranjas.' },
      { config: { smt: true },
        texto: 'SMT ligado: cada núcleo agora tem duas faixas. Quando uma espera a memória, a outra usa a unidade de execução. As instruções por microssegundo sobem, mas bem menos que dobrar: continua sendo uma unidade de execução por núcleo.' },
      { config: { workload: 'calculo', smt: false },
        texto: 'Cálculo pesado sem SMT. O núcleo já está verde o tempo todo: não há espera para preencher.' },
      { config: { smt: true },
        texto: 'SMT ligado no cálculo pesado: o ganho é quase zero. As duas threads só se revezam na mesma ALU. É por isso que "16 threads" não são "16 núcleos".' },
    ],
  },
  {
    titulo: 'Quando a RAM acaba',
    resumo: 'O SSD entra na história.',
    nivel: 2,
    passos: [
      { config: { ...BASE_HW, workload: 'carregar', ramLines: 1024 }, speed: 80,
        texto: 'Um programa cujos dados não cabem na RAM. Repare nas partículas vermelhas saindo do SSD e no tempo que cada uma leva: cada uma é o núcleo parado por milhares de ciclos. Na vida real é o computador "travando" quando a RAM enche. (A velocidade foi aumentada para você não esperar demais.)' },
      { config: { ramLines: 4096 }, speed: 80,
        texto: 'RAM grande o bastante para os dados caberem. A primeira passada ainda precisa ler tudo do SSD uma vez (é o "abrir o programa"); depois disso o SSD some da hierarquia e o hit rate dele vai a zero. Mais RAM não deixou o processador mais rápido: só evitou o pior lugar de todos.' },
    ],
  },
  {
    titulo: 'O ciclo de uma instrução',
    resumo: 'Cinco estágios, e o que acontece quando um deles trava.',
    nivel: 4,
    passos: [
      { config: { ...BASE_HW, workload: 'calculo' }, speed: 10,
        texto: 'Agora o núcleo mostra o pipeline: buscar, decodificar, executar, memória, escrever. Cada instrução anda uma casa por ciclo (a velocidade foi reduzida para você acompanhar). Em cálculo pesado os cinco estágios ficam quase sempre verdes, e os registradores piscam toda vez que uma instrução termina. Pause e use "1 ciclo".' },
      { config: { workload: 'aleatorio' }, speed: 10,
        texto: 'Acesso aleatório. Repare no estágio "memória": ele fica laranja por centenas de ciclos esperando a RAM, e os três estágios atrás dele param com instrução dentro. Essa é a bolha, e é por isso que um miss na RAM custa tanto: não é uma instrução que atrasa, é o pipeline inteiro.' },
      { config: { smt: true }, speed: 10,
        texto: 'SMT ligado: duas threads, dois pipelines, uma unidade de execução. Quando o pipeline de cima trava na memória, o de baixo continua usando "executar". É assim que o SMT preenche as esperas.' },
    ],
  },
  {
    titulo: 'O código também precisa caber',
    resumo: 'A L1 de instruções e o estágio "buscar".',
    nivel: 4,
    passos: [
      { config: { ...BASE_HW, workload: 'servidor', l1iLines: 4 }, speed: 60,
        texto: 'Esta carga tem 40 linhas de código e a L1i tem 4. Veja partículas chegando no estágio "buscar" (vindas da L2 e da L3): o núcleo para antes mesmo de saber qual é a próxima instrução. Olhe o hit rate da L1i no painel de métricas.' },
      { config: { l1iLines: 64 }, speed: 60,
        texto: 'L1i com 64 linhas: o código inteiro cabe, o hit rate da L1i vai para ~100% e as bolhas em "buscar" somem. Instruções por µs sobem sem mexer em clock nem em L1 de dados. Código grande é um custo real, e é por isso que compiladores reordenam funções para caber melhor na cache.' },
    ],
  },
  {
    titulo: '16 threads em 4 núcleos',
    resumo: 'O escalonador do sistema operacional e o custo de trocar de tarefa.',
    nivel: 5,
    passos: [
      { config: { ...BASE_HW, workload: 'servidor', cores: 2, swThreads: 2, quantum: 2000 }, speed: 40,
        texto: 'Duas threads de software em duas threads de hardware: cada uma tem seu núcleo e ninguém espera na fila. Anote as instruções por µs.' },
      { config: { swThreads: 8 }, speed: 40,
        texto: 'Oito threads de software para as mesmas duas de hardware. Olhe a fila acima da planta: duas rodam (verdes) e seis esperam; a cada fatia de tempo o escalonador troca. Todas avançam, mas instruções por µs não subiram: o hardware já estava cheio. É por isso que "16 threads" funciona, e é por isso que não é mais rápido.' },
      { config: { quantum: 200 }, speed: 40,
        texto: 'Quantum 10× menor. As trocas de contexto por janela disparam e, a cada troca, a tarefa nova encontra a L1 vazia: o hit rate da L1 cai e as instruções por µs caem junto. Trocar de tarefa não é de graça; o sistema operacional escolhe o quantum para equilibrar resposta rápida e cache quente.' },
    ],
  },
];
