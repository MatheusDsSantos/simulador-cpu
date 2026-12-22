/* storage3d.ts — as partes de um HD, de um SSD SATA e de um SSD NVMe, para o inspetor 3D. */
import type { RamPart } from './ram3d';

export const HDD_PARTS: RamPart[] = [
  {
    id: 'platters', nome: 'Pratos',
    oQueE: 'Discos de alumínio ou vidro cobertos por uma camada magnética, empilhados no mesmo eixo e girando juntos. Os dados ficam em trilhas circulares, cada bit uma região magnetizada para um lado ou para o outro.',
    paraQueServe: 'Guardar muitos dados por pouco dinheiro, sem energia. Um HD é o jeito mais barato de guardar terabytes.',
    numeroReal: 'Um HD de 3,5" tem de 1 a 10 pratos de 95 mm. A 7.200 rpm, a borda do prato passa a uns 130 km/h embaixo da cabeça.',
    cor: '#9eadb2',
  },
  {
    id: 'arm', nome: 'Braço e cabeça de leitura',
    oQueE: 'O braço que gira sobre um eixo no canto leva na ponta a cabeça de leitura, que voa sobre o prato numa almofada de ar. Na simulação, ele salta para outra trilha sempre que o motor faz uma busca.',
    paraQueServe: 'Ler e escrever os bits. Para ir de um arquivo a outro, o braço precisa se mover (busca) e depois esperar o setor passar embaixo (meia volta, em média).',
    numeroReal: 'A cabeça voa a cerca de 3 nanômetros do prato. Busca média: 8 a 9 ms; meia volta a 7.200 rpm: 4,2 ms. Por isso um HD faz só de 80 a 200 leituras aleatórias por segundo.',
    cor: '#e24b4a',
  },
  {
    id: 'actuator', nome: 'Atuador (bobina e ímã)',
    oQueE: 'A bobina na base do braço fica entre dois ímãs fortes. A corrente na bobina empurra o braço para um lado ou para o outro, como um alto-falante.',
    paraQueServe: 'Posicionar a cabeça com precisão de nanômetros, milhares de vezes por segundo, seguindo marcas gravadas no próprio prato.',
    numeroReal: 'Os ímãs são de neodímio. As trilhas de um HD moderno têm menos de 100 nm de largura.',
    cor: '#7f77dd',
  },
  {
    id: 'spindle', nome: 'Motor do eixo',
    oQueE: 'O motor no centro gira todos os pratos sem parar enquanto o HD está ligado.',
    paraQueServe: 'Manter a rotação constante. Quanto mais rápido gira, menos se espera o setor passar, e mais o HD consome e esquenta.',
    numeroReal: 'Desktop: 5.400 ou 7.200 rpm. Servidores: 10.000 a 15.000 rpm. Ligar o motor do zero leva uns segundos; é o "acordar" do HD.',
    cor: '#55626d',
  },
  {
    id: 'board', nome: 'Placa controladora',
    oQueE: 'A placa verde por baixo, com o processador do disco, uma memória cache e o driver do motor.',
    paraQueServe: 'Traduzir os pedidos do computador em posições do braço, reordenar pedidos para o braço andar menos e guardar escritas na cache.',
    numeroReal: 'Cache de 64 a 512 MB. A reordenação de pedidos (NCQ) aceita até 32 pedidos na fila.',
    cor: '#1d9e75',
  },
  {
    id: 'sata', nome: 'Conectores SATA',
    oQueE: 'Na traseira: o conector menor é o de dados, o maior é o de energia, que vem da fonte.',
    paraQueServe: 'Ligar o HD à placa-mãe (dados) e à fonte (energia).',
    numeroReal: 'Dados: 7 pinos, 6 Gb/s. Energia: 15 pinos com 3,3 V, 5 V e 12 V. O HD usa os 12 V para o motor e os 5 V para a eletrônica.',
    cor: '#ef9f27',
  },
];

export const SATA_PARTS: RamPart[] = [
  {
    id: 'nand', nome: 'Chips de memória flash (NAND)',
    oQueE: 'Os chips pretos maiores guardam os dados em células que prendem elétrons numa camada isolada. Não há peça móvel: ler um bloco em qualquer lugar do chip custa o mesmo.',
    paraQueServe: 'Guardar os dados sem energia, com leitura aleatória milhares de vezes mais rápida que a de um HD.',
    numeroReal: 'TLC: 3 bits por célula. As células são empilhadas em mais de 170 camadas. Cada célula aguenta de mil a três mil regravações.',
    cor: '#1d9e75',
  },
  {
    id: 'controller', nome: 'Controladora',
    oQueE: 'O chip que conversa com o computador e espalha cada leitura e escrita entre os chips de flash.',
    paraQueServe: 'Ler de vários chips ao mesmo tempo, distribuir o desgaste entre as células e decidir onde cada bloco fica.',
    numeroReal: 'De 4 a 8 canais para os chips de flash. Num SSD SATA, ela é mais rápida que a interface: quem limita é o SATA.',
    cor: '#7f77dd',
  },
  {
    id: 'dram', nome: 'Cache DRAM',
    oQueE: 'O chip menor ao lado da controladora é uma memória DRAM, como a RAM do PC.',
    paraQueServe: 'Guardar o mapa de onde está cada bloco de dados na flash, para não precisar procurar.',
    numeroReal: 'Regra comum: 1 GB de DRAM para cada 1 TB de flash. SSDs baratos sem DRAM ficam lentos em escritas longas.',
    cor: '#ef9f27',
  },
  {
    id: 'sata', nome: 'Conector SATA',
    oQueE: 'O mesmo conector do HD: dados e energia.',
    paraQueServe: 'Ligar o SSD ao chipset da placa-mãe e à fonte. O SSD SATA existe para ser trocado direto no lugar de um HD.',
    numeroReal: 'SATA III: 6 Gb/s, cerca de 550 MB/s de verdade. O SSD usa só os 5 V.',
    cor: '#e24b4a',
  },
  {
    id: 'case', nome: 'Carcaça de 2,5"',
    oQueE: 'A caixa, aqui translúcida, no tamanho dos HDs de notebook. Por dentro ela é quase vazia.',
    paraQueServe: 'Caber no mesmo lugar que um HD de 2,5" e proteger a placa.',
    numeroReal: '100 × 70 × 7 mm. Uns 50 gramas, contra uns 450 gramas de um HD de 3,5".',
    cor: '#9eadb2',
  },
];

export const NVME_PARTS: RamPart[] = [
  {
    id: 'nand', nome: 'Chips de memória flash (NAND)',
    oQueE: 'Como no SSD SATA: células que guardam elétrons. A diferença está na estrada até o processador, não na memória.',
    paraQueServe: 'Guardar os dados; a controladora lê vários chips ao mesmo tempo para chegar aos GB/s.',
    numeroReal: 'Samsung 990 Pro: V-NAND TLC de 176 camadas, até 4 TB num pente de 22 × 80 mm.',
    cor: '#1d9e75',
  },
  {
    id: 'controller', nome: 'Controladora',
    oQueE: 'O chip que fala NVMe pelo PCIe e distribui o trabalho entre os chips de flash.',
    paraQueServe: 'Aceitar milhares de pedidos ao mesmo tempo (o NVMe tem até 64 mil filas) e ler os chips em paralelo.',
    numeroReal: 'Samsung 990 Pro: 8 canais, até 7.450 MB/s de leitura e cerca de 1,4 milhão de leituras aleatórias de 4 KB por segundo.',
    cor: '#7f77dd',
  },
  {
    id: 'dram', nome: 'Cache DRAM',
    oQueE: 'Um chip de memória LPDDR4 guardando o mapa dos blocos.',
    paraQueServe: 'Achar qualquer bloco sem procurar na própria flash.',
    numeroReal: 'O 990 Pro de 2 TB tem 2 GB de LPDDR4.',
    cor: '#ef9f27',
  },
  {
    id: 'key', nome: 'Contatos e chave M',
    oQueE: 'Os contatos dourados na ponta encaixam no slot M.2. O entalhe (a "chave") diz que tipo de ligação o pente usa.',
    paraQueServe: 'Levar as 4 lanes PCIe direto ao processador, sem passar pelo chipset (no primeiro M.2 da placa).',
    numeroReal: 'Chave M: PCIe ×4. Chave B+M: SATA ou PCIe ×2. PCIe 4.0 ×4 dá até 7,9 GB/s; PCIe 5.0 ×4, até 15,8 GB/s.',
    cor: '#4257b2',
  },
  {
    id: 'pcb', nome: 'Placa 2280',
    oQueE: 'A placa estreita, presa à placa-mãe por um parafuso na ponta oposta aos contatos.',
    paraQueServe: 'Ser pequena o bastante para ficar deitada na placa-mãe, sem cabo nenhum: energia e dados vêm pelo próprio slot.',
    numeroReal: '"2280" quer dizer 22 mm de largura por 80 mm de comprimento. Consome de 2 a 8 W; os mais rápidos usam dissipador.',
    cor: '#55626d',
  },
];
