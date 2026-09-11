/* ram3d.ts — as partes de um pente de memória (DIMM), para o inspetor 3D.
   Cada parte tem um id que o modelo 3D usa para destacar a peça, um nome, o que é,
   para que serve, e um número real. Ordem = ordem da lista no painel. */

export interface RamPart {
  id: string;
  nome: string;
  oQueE: string;
  paraQueServe: string;
  numeroReal: string;
  /** cor de destaque no 3D */
  cor: string;
}

export const RAM_PARTS: RamPart[] = [
  {
    id: 'chips',
    nome: 'Chips de DRAM',
    oQueE: 'Os retângulos pretos são os chips de memória. Cada um guarda bilhões de células, e cada célula é um capacitor minúsculo com um transistor: carregado = 1, descarregado = 0. O capacitor vaza, então o chip precisa reescrever tudo dezenas de vezes por segundo (refresh). É por isso que a RAM apaga quando desliga.',
    paraQueServe: 'É onde os dados ficam de fato. Um endereço vira linha e coluna dentro de um banco; abrir uma linha (activate) e ler uma coluna (CAS) é o que gasta a maior parte dos 80 ns de latência que a simulação mostra. Vários chips trabalham juntos: cada um entrega 8 bits e oito deles formam os 64 bits do barramento.',
    numeroReal: '8 a 16 chips por pente; 8 a 32 Gb (gigabits) por chip; cada célula tem uns 10 nm de largura. O refresh acontece a cada 64 ms.',
    cor: '#1d9e75',
  },
  {
    id: 'contacts',
    nome: 'Contatos dourados',
    oQueE: 'A fileira de dentes na borda de baixo é o conector: cada dente é um contato banhado a ouro (não oxida) que encosta numa mola dentro do slot da placa-mãe. Os dois lados do pente têm contatos diferentes.',
    paraQueServe: 'É por aqui que passam todos os sinais: endereço, comando, dados e alimentação. Uma parte dos pinos carrega os 64 bits de dados; outra leva o endereço e o clock; outra é só terra e energia. O entalhe fora do centro impede encaixar o pente ao contrário ou uma geração errada.',
    numeroReal: 'DDR4 e DDR5: 288 contatos (144 de cada lado). SO-DIMM (notebook): 260 (DDR4) e 262 (DDR5). Ouro: cerca de 0,5 a 1 micrômetro de espessura.',
    cor: '#ef9f27',
  },
  {
    id: 'traces',
    nome: 'Trilhas',
    oQueE: 'As linhas finas na placa são trilhas de cobre: fios impressos que ligam os contatos aos chips. A placa tem várias camadas (6 a 10) e a maioria das trilhas corre por dentro, escondida; as que aparecem na superfície são só uma parte.',
    paraQueServe: 'Levar cada sinal do conector até o chip certo. Repare nos ziguezagues (serpentinas): eles esticam de propósito as trilhas mais curtas para que todos os sinais de um mesmo grupo cheguem ao mesmo tempo, com diferença menor que alguns picossegundos. Sem isso, os 64 bits de uma palavra chegariam desalinhados e a memória não funcionaria na frequência anunciada.',
    numeroReal: 'Largura de uma trilha: 75 a 100 µm. Um sinal percorre cerca de 15 cm por nanossegundo no cobre da placa; o pente inteiro tem 13 cm, então as trilhas custam menos de 1 ns dos 80 ns de latência. O tempo é gasto dentro do chip, não no caminho.',
    cor: '#378add',
  },
  {
    id: 'pcb',
    nome: 'Placa (PCB)',
    oQueE: 'A placa verde ou preta é fibra de vidro com resina (FR-4), com camadas de cobre laminadas dentro. Ela segura os chips e leva as trilhas, e sua espessura e cor são padronizadas para caber no slot.',
    paraQueServe: 'Suporte mecânico e elétrico. As camadas internas de cobre servem de plano de terra e de energia: um "chão" elétrico limpo para os sinais rápidos correrem em cima sem ruído.',
    numeroReal: 'Espessura: 1,27 mm. Comprimento de um DIMM: 133,35 mm. Camadas: 6 a 10.',
    cor: '#7f77dd',
  },
  {
    id: 'spd',
    nome: 'Chip SPD',
    oQueE: 'Um chip pequenino de memória não volátil (EEPROM) que guarda a "ficha técnica" do pente: capacidade, frequência, temporizações (CL, tRCD, tRP) e perfis de overclock (XMP na Intel, EXPO na AMD).',
    paraQueServe: 'Quando o computador liga, a BIOS lê o SPD para saber como configurar o controlador de memória. Sem ele, o sistema não saberia nem a que velocidade falar com o pente. Em DDR5 ele também traz um sensor de temperatura.',
    numeroReal: '256 bytes (DDR4) a 1024 bytes (DDR5) de conteúdo. Lido por um barramento serial (I²C/I3C) de 2 fios.',
    cor: '#e24b4a',
  },
  {
    id: 'pmic',
    nome: 'PMIC e capacitores',
    oQueE: 'O PMIC (gerenciador de energia) é o chip quadrado que, nos pentes DDR5, converte os 5 V que vêm da placa-mãe nas tensões exatas que os chips DRAM precisam. Os pontinhos ao redor são capacitores e resistores SMD.',
    paraQueServe: 'Entregar energia limpa e estável perto de quem consome. Os capacitores funcionam como pequenos reservatórios: quando muitos chips mudam de estado ao mesmo tempo, eles seguram a tensão. Antes do DDR5 essa conversão ficava na placa-mãe.',
    numeroReal: 'DDR5: 1,1 V para os chips (DDR4 usava 1,2 V; DDR3, 1,5 V). Dezenas de capacitores de 0,1 a 10 µF por pente.',
    cor: '#b4b2a9',
  },
];
