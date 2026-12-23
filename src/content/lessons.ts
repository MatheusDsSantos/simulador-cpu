/* lessons.ts — lições guiadas (BRIEF §8).
   Cada lição é uma sequência de passos. Cada passo é um patch de configuração + um texto
   "o que observar" (+ opcionalmente a velocidade da simulação, em posição 0–100 do slider).
   Ao entrar num passo, o simulador aplica os patches acumulados até ali e volta a rodar. */
import type { ConfigPatch } from '../sim/engine';
import { STORAGE, type StorageId } from '../sim/storage';
import { GPU_PRESETS, type GpuConfig } from '../sim/gpu';

/** prancha em que a lição acontece (as mesmas abas da interface) */
export type LessonView = 'pc' | 'cpu' | 'gpu';

export interface LessonStep {
  /** patch da CPU (vazio nas lições só da placa de vídeo) */
  config?: ConfigPatch;
  /** patch da placa de vídeo; o primeiro passo parte da placa padrão */
  gpu?: Partial<GpuConfig>;
  /** capacidade da fonte, em watts */
  psu?: number;
  texto: string;
  speed?: number;
}

export interface Lesson {
  titulo: string;
  resumo: string;
  /** nível de detalhe (BRIEF §10) fixado ao começar a lição; só nas lições que mexem na CPU */
  nivel?: 1 | 2 | 3 | 4 | 5;
  view: LessonView;
  grupo: string;
  passos: LessonStep[];
}

/** estado acumulado até o passo i: os passos são patches aplicados em sequência */
export function stepState(l: Lesson, i: number): { config: ConfigPatch; gpu: Partial<GpuConfig>; psu?: number } {
  const config: ConfigPatch = {}, gpu: Partial<GpuConfig> = {};
  let psu: number | undefined;
  for (let k = 0; k <= i && k < l.passos.length; k++) {
    const p = l.passos[k];
    Object.assign(config, p.config); Object.assign(gpu, p.gpu);
    if (p.psu != null) psu = p.psu;
  }
  return { config, gpu, psu };
}

const disk = (id: StorageId): ConfigPatch => ({ storage: id, ssdNs: STORAGE[id].ssdNs, hddSeqNs: STORAGE[id].seqNs });
const card = (id: string): Partial<GpuConfig> => {
  const p = GPU_PRESETS.find(x => x.id === id);
  if (!p) throw new Error(`modelo ${id} não existe`);
  return { gbps: undefined, slotGen: 4, ...p.config };
};

const BASE_HW: ConfigPatch = { cores: 1, smt: false, clockGHz: 3, l1Lines: 8, l2Lines: 32, l3Lines: 256, ramLines: 4096, prefetch: true };

const CPU_LESSONS: Array<Omit<Lesson, 'view' | 'grupo'>> = [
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

const NEW_LESSONS: Lesson[] = [
  {
    titulo: 'HD, SSD SATA e NVMe',
    resumo: 'O mesmo programa com três discos, e por que arquivo pequeno é o pior caso.',
    nivel: 3, view: 'cpu', grupo: 'Armazenamento',
    passos: [
      { config: { ...BASE_HW, ramLines: 1024, workload: 'arquivos', ...disk('nvme') }, speed: 100,
        texto: 'Um núcleo abrindo muitos arquivos pequenos espalhados, com um SSD NVMe. A RAM é pequena de propósito, então quase todo arquivo vem do disco: as partículas vermelhas. Anote as instruções por microssegundo (o número oscila, porque cada leitura do disco para o núcleo por um tempo).' },
      { config: disk('sata'),
        texto: 'O mesmo programa com um SSD SATA. Cada leitura custa o dobro (2.000 ns em vez de 1.000), e as instruções por µs caem para a metade ou menos. Os dois são memória flash; o que muda é a estrada: SATA passa pelo chipset e usa um protocolo feito para HD.' },
      { config: disk('hdd'),
        texto: 'Agora um HD. Cada arquivo pequeno está num lugar diferente do disco, e cada um exige uma busca: o braço se move e espera o prato girar (40.000 ns aqui; de 4 a 10 ms num HD real). O núcleo praticamente para, e o número fica em zero quase o tempo todo. Embaixo das métricas, o contador de buscas do HD acompanha o de leituras do disco: uma busca para cada leitura.' },
      { config: { workload: 'carregar' },
        texto: 'Mesmo HD, outro programa: carregar um arquivo grande, lido em ordem. Agora a próxima página está logo depois da anterior e o braço não precisa se mover: o contador mostra pouquíssimas buscas para muitas leituras. É por isso que o HD ainda serve para guardar filmes e backups.' },
      { config: { cores: 2 },
        texto: 'Dois núcleos, cada um carregando o seu arquivo grande. Eles se revezam no mesmo braço: um lê aqui, o outro lá, e quase toda leitura vira uma busca. Os dois juntos rendem menos do que um sozinho rendia. Um HD odeia fazer duas coisas ao mesmo tempo.' },
      { config: disk('nvme'),
        texto: 'Os mesmos dois núcleos com o NVMe, que não tem braço nem prato: os dois rendem quase o dobro de um. Para o sistema operacional e os programas, que leem muitos arquivos pequenos ao mesmo tempo, o SSD faz toda a diferença.' },
    ],
  },
  {
    titulo: 'CUDA cores e clock',
    resumo: 'Quando mais núcleos na placa de vídeo ajudam, e quando não mudam nada.',
    view: 'gpu', grupo: 'Placa de vídeo',
    passos: [
      { gpu: { ...card('rtx4070'), cudaCores: 3072, workload: 'render' },
        texto: 'Uma placa com a memória da RTX 4070 e só 3.072 CUDA cores, renderizando uma cena 3D. A renderização é quase só conta: o gargalo é o cálculo (a barra verde é a mais longa) e saem cerca de 15 amostras por segundo.' },
      { gpu: { cudaCores: 5888 },
        texto: '5.888 CUDA cores, os da RTX 4070 de verdade: 1,9 vez mais, e as amostras por segundo sobem 1,9 vez, para 29,4. Repare na prancha: a grade de SMs cresceu de 24 para 46.' },
      { gpu: { clockGHz: 3 },
        texto: 'Clock de 2,5 para 3,0 GHz: mais 20% de clock, mais 20% de amostras. Quando a conta é o gargalo, cores e clock valem a mesma coisa: o que importa é cores × clock (os TFLOPS da cota).' },
      { gpu: { workload: 'llm' },
        texto: 'Mesma placa, outro trabalho: uma IA de texto gerando palavras. Cada palavra exige ler o modelo inteiro da VRAM e fazer pouca conta. O gargalo agora é a memória (barra laranja), com cerca de 129 tokens por segundo.' },
      { gpu: { cudaCores: 3072, clockGHz: 2.5 },
        texto: 'Voltamos para 3.072 cores e 2,5 GHz, quase um terço da capacidade de cálculo. Os tokens por segundo continuam exatamente os mesmos: os SMs só passam mais tempo esperando (as warps âmbar). Para IA local, quem manda é a banda da memória.' },
    ],
  },
  {
    titulo: 'O que significa "192 bits"',
    resumo: 'A largura do barramento de memória, fio por fio.',
    view: 'gpu', grupo: 'Placa de vídeo',
    passos: [
      { gpu: { ...card('rtx4070'), workload: 'llm' },
        texto: 'A RTX 4070 tem barramento de 192 bits: são 192 fios entre a GPU e a memória, desenhados um por um na prancha, em seis faixas de 32 (um chip GDDR6X em cada). Cada fio manda 21 Gbps: 192 ÷ 8 × 21 = 504 GB/s. Nesta IA de texto, isso dá cerca de 129 tokens por segundo.' },
      { gpu: { busBits: 128 },
        texto: '128 bits, como na RTX 4060: quatro faixas, quatro chips. A banda cai para 336 GB/s (um terço a menos) e os tokens por segundo caem exatamente na mesma proporção. A VRAM também caiu de 12 para 8 GB, porque são dois chips a menos.' },
      { gpu: { busBits: 256 },
        texto: '256 bits, oito chips: 672 GB/s e cerca de 172 tokens por segundo. Quando a memória é o gargalo, a vazão acompanha a banda fio por fio. É por isso que placas para IA anunciam GB/s antes de TFLOPS.' },
    ],
  },
  {
    titulo: 'GDDR ou DDR',
    resumo: 'Por que a placa de vídeo não usa a mesma memória do PC.',
    view: 'gpu', grupo: 'Placa de vídeo',
    passos: [
      { gpu: { ...card('rtx4070'), workload: 'jogo1080' },
        texto: 'A RTX 4070 num jogo em 1080p, com GDDR6X: 21 Gbps por fio, 504 GB/s, cerca de 196 quadros por segundo.' },
      { gpu: { memType: 'ddr5', gbps: undefined },
        texto: 'A mesma GPU e os mesmos 192 bits, mas com DDR5, a memória do PC. Cada fio faz só 6,4 Gbps, e cada chip DDR tem 16 bits em vez de 32: a prancha passa a ter 12 chips. A banda despenca para 154 GB/s, a memória vira o gargalo e o jogo cai para cerca de 70 fps.' },
      { gpu: { memType: 'ddr4' },
        texto: 'Com DDR4, 3,2 Gbps por fio: 77 GB/s e cerca de 35 fps, metade da DDR5. Isso aconteceu de verdade: a GT 1030 foi vendida com GDDR5 (48 GB/s) e com DDR4 (17 GB/s), com o mesmo nome. A versão DDR4 tem um terço da banda e perde até metade do desempenho nos jogos.' },
    ],
  },
  {
    titulo: 'PCIe ×8 ou ×16',
    resumo: 'Quando a estrada até a placa de vídeo faz diferença.',
    view: 'gpu', grupo: 'Placa de vídeo',
    passos: [
      { gpu: { ...card('rtx4070'), workload: 'jogo1080' },
        texto: 'A RTX 4070 num jogo em 1080p, em PCIe 4.0 ×16: 16 linhas azuis entre a placa-mãe e a placa, 31,5 GB/s. Tudo o que o jogo usa já está na VRAM, então a estrada passa só um quarto do tempo ocupada.' },
      { gpu: { pcieLanes: 8 },
        texto: 'Só 8 lanes, metade da estrada. O fps não mudou nada: a estrada passa a ficar metade do tempo ocupada, mas ainda não é o gargalo.' },
      { gpu: { pcieLanes: 16, workload: 'treino' },
        texto: 'Outro trabalho: treinar uma IA com imagens que saem da RAM do PC a cada lote. Agora a estrada é o gargalo (barra azul), com cerca de 52,5 lotes por segundo.' },
      { gpu: { pcieLanes: 8 },
        texto: 'Com ×8, os lotes por segundo caem pela metade, para 26,3. Quem treina IA ou mexe com muito dado vindo da RAM sente as lanes; quem joga, quase nunca.' },
      { gpu: { ...card('rtx4060'), workload: 'jogo1080', slotGen: 3 },
        texto: 'A RTX 4060 é uma placa ×8. Numa placa-mãe antiga, de PCIe 3.0, a ligação cai para 3.0 ×8: 7,9 GB/s, um quarto do que a 4070 tinha. No jogo em 1080p, nada muda: 100,8 fps nos dois casos. O problema só aparece quando a VRAM acaba (próxima lição).' },
    ],
  },
  {
    titulo: 'Quando a VRAM acaba',
    resumo: 'Placa com pouca memória em jogo pesado: o PCIe vira o gargalo.',
    view: 'gpu', grupo: 'Placa de vídeo',
    passos: [
      { gpu: { ...card('rtx4060'), workload: 'jogo1080' },
        texto: 'A RTX 4060, com 8 GB, num jogo em 1080p: as texturas ocupam 6 GB e cabem. Cerca de 101 fps, presa no cálculo.' },
      { gpu: { workload: 'jogo4k' },
        texto: 'O mesmo jogo em 4K precisa de 10 GB, e a placa tem 8. O que não cabe fica na RAM do PC e precisa atravessar o PCIe a cada quadro (veja "não cabe: faltam 2 GB" na prancha e os pacotes azuis). A estrada ×8 vira o gargalo e o jogo cai para cerca de 12,5 fps.' },
      { gpu: { chipGB: 4 },
        texto: 'Mesma GPU e mesmo barramento de 128 bits, agora com dois chips por canal: 16 GB. É o caso real da RTX 4060 Ti, vendida com 8 e com 16 GB. Em 4K tudo volta a caber, o PCIe fica livre e o jogo sobe para cerca de 36 fps, quase 3 vezes mais. Mais VRAM não acelera nada enquanto cabe; quando falta, é a diferença entre jogar ou não.' },
    ],
  },
  {
    titulo: 'A fonte aguenta?',
    resumo: 'Watts de cada peça, picos da placa de vídeo e a eficiência da fonte.',
    nivel: 3, view: 'pc', grupo: 'Energia',
    passos: [
      { config: { cores: 4, smt: false, workload: 'calculo', clockGHz: 3 }, gpu: card('rtx4070'), psu: 650,
        texto: 'Um PC com 4 núcleos calculando a 3 GHz e uma RTX 4070, numa fonte de 650 W. O processador consome cerca de 48 W, e a fonte trabalha com 42% de carga, perto do ponto mais eficiente da curva. Repare nos cabos: cada tracejado anda conforme a corrente.' },
      { config: { clockGHz: 5 },
        texto: 'Processador a 5 GHz: o desempenho sobe cerca de 67%, mas o consumo dele mais que dobra, porque clock maior pede tensão maior e a potência cresce com o quadrado da tensão. O cabo de 8 pinos da CPU anda bem mais rápido.' },
      { gpu: card('rtx4090'),
        texto: 'Agora uma RTX 4090 na mesma fonte de 650 W. A média cabe (cerca de 89% de carga), mas a placa tem picos de milissegundos muito acima da média, e os picos passam da capacidade: a fonte está no limite.' },
      { psu: 550,
        texto: 'Com uma fonte de 550 W, o consumo contínuo passa da capacidade e a proteção desliga o computador. É o que acontece quando o PC "desliga sozinho" no meio do jogo. Escolha uma fonte maior ou avance para o próximo passo.' },
      { psu: 850,
        texto: 'Com 850 W, o PC liga e a fonte trabalha com cerca de 68% de carga, com folga para os picos. Uma fonte trabalhando com folga também esquenta menos e faz menos barulho.' },
      { psu: 1200,
        texto: 'Com 1.200 W, a carga cai para 48%, mas a tomada economiza menos de 10 W: a curva de eficiência é quase plana no meio. Fonte grande demais não gasta mais; só custa mais caro na loja.' },
    ],
  },
];

export const LESSONS: Lesson[] = [
  ...CPU_LESSONS.map(l => ({ ...l, view: 'cpu' as const, grupo: 'Processador e memória' })),
  ...NEW_LESSONS,
];
