/* workloads.ts — definição das cargas de trabalho.
   memRatio: fração das instruções que acessam memória
   workingSet: quantas linhas de memória distintas a tarefa usa
   pattern: 'seq' (sequencial), 'rand' (aleatório), 'local' (localidade: janela que anda)
   compute: faixa [min, max] de ciclos por instrução de cálculo
   parallel: se false, só existe UMA tarefa (as outras threads ficam ociosas)
   cold: a RAM começa vazia (o programa ainda não foi carregado do SSD)
   codeLines: tamanho do código (linhas de instruções); só importa no modo pipeline, que busca
     instruções pela L1i. Código maior que a L1i gera misses em "buscar". */

export type Pattern = 'seq' | 'rand' | 'local';

export interface Workload {
  nome: string;
  memRatio: number;
  workingSet: number;
  pattern: Pattern;
  compute: [number, number];
  parallel: boolean;
  cold?: boolean;
  codeLines: number;
  desc: string;
}

export type WorkloadId = 'calculo' | 'sequencial' | 'aleatorio' | 'servidor' | 'serial' | 'carregar' | 'arquivos';

export const WORKLOADS: Record<WorkloadId, Workload> = {
  calculo: {
    nome: 'Cálculo pesado', memRatio: 0.08, workingSet: 16, pattern: 'seq',
    compute: [3, 8], parallel: true,
    codeLines: 6,
    desc: 'Muita conta, pouquíssima memória (ex.: renderizar, comprimir vídeo). O clock manda; a cache quase não importa.',
  },
  sequencial: {
    nome: 'Loop sobre um array', memRatio: 0.5, workingSet: 400, pattern: 'seq',
    compute: [1, 3], parallel: true,
    codeLines: 4,
    desc: 'Percorre dados em ordem (ex.: somar um vetor). Os dados cabem na L2/L3 e a hierarquia brilha.',
  },
  aleatorio: {
    nome: 'Acesso aleatório', memRatio: 0.7, workingSet: 800, pattern: 'rand',
    compute: [1, 3], parallel: true,
    codeLines: 12,
    desc: 'Pula por um conjunto grande de dados (ex.: banco de dados, ponteiros). Cache erra muito; latência da RAM domina.',
  },
  servidor: {
    nome: 'Muitas tarefas pequenas', memRatio: 0.4, workingSet: 256, pattern: 'local',
    compute: [1, 4], parallel: true,
    codeLines: 40,
    desc: 'Tarefas independentes com boa localidade (ex.: servidor web). Núcleos e SMT rendem bem.',
  },
  serial: {
    nome: 'Tarefa única (serial)', memRatio: 0.3, workingSet: 128, pattern: 'seq',
    compute: [1, 4], parallel: false,
    codeLines: 8,
    desc: 'Só uma thread de software existe. Adicionar núcleos não ajuda em nada (lei de Amdahl).',
  },
  carregar: {
    nome: 'Programa maior que a RAM', memRatio: 0.8, workingSet: 3000, pattern: 'seq',
    compute: [1, 2], parallel: true, cold: true,
    codeLines: 6,
    desc: 'Os dados não cabem na RAM: o processador fica esperando o SSD. Aumente a RAM e veja o SSD sumir.',
  },
  arquivos: {
    nome: 'Abrir muitos arquivos pequenos', memRatio: 0.6, workingSet: 3000, pattern: 'rand',
    compute: [1, 2], parallel: true, cold: true,
    codeLines: 10,
    desc: 'Lê pedaços espalhados pelo disco (ex.: abrir um projeto com milhares de arquivos). Num HD cada leitura move a cabeça; num SSD não há o que mover.',
  },
};

export const WORKLOAD_IDS = Object.keys(WORKLOADS) as WorkloadId[];
