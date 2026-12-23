/* gpu3d.ts — as partes de uma placa de vídeo, para o inspetor 3D. Ordem = ordem da lista. */
import type { RamPart } from './ram3d';

export const GPU_PARTS: RamPart[] = [
  {
    id: 'die', nome: 'GPU (o chip)',
    oQueE: 'O quadrado escuro no centro é o chip da GPU, sobre um substrato verde. A grade desenhada nele são os SMs: cada um com 128 CUDA cores. Quantos SMs aparecem depende da ficha técnica da prancha 3.',
    paraQueServe: 'É onde as contas acontecem. Milhares de CUDA cores executam a mesma instrução em dados diferentes, em grupos de 32 (as warps), o que serve bem para pixels, vértices e as matrizes de uma IA.',
    numeroReal: 'AD104 (RTX 4070): 294 mm², 35,8 bilhões de transistores, processo TSMC 4N. AD102 (RTX 4090): 609 mm² e 76,3 bilhões. O núcleo trabalha perto de 1 V.',
    cor: '#1d9e75',
  },
  {
    id: 'vram', nome: 'Chips de VRAM (GDDR)',
    oQueE: 'Os chips pretos em volta da GPU são a memória de vídeo. Cada um tem 32 fios de dados até a GPU (16 se for DDR), e a quantidade de chips é a largura do barramento dividida por 32: seis chips, 192 bits.',
    paraQueServe: 'Guardar as texturas, a geometria e os pesos de uma IA bem ao lado da GPU, com trilhas curtas que aguentam dezenas de Gbps por fio.',
    numeroReal: 'GDDR6X da Micron: 2 GB por chip, 21 Gbps por pino, 84 GB/s por chip; cada um consome uns 2 a 3 W com carga. A RTX 4090 tem 12 chips em volta da GPU.',
    cor: '#c8651b',
  },
  {
    id: 'membus', nome: 'Trilhas da memória',
    oQueE: 'As linhas laranja entre a GPU e cada chip são as trilhas do barramento: um feixe de 32 por chip, todas com o mesmo comprimento. Na placa real elas fazem curvas em serpentina para igualar os comprimentos.',
    paraQueServe: 'Levar os bits ao mesmo tempo. A 21 Gbps, cada bit dura menos de 48 picossegundos, e o sinal anda só uns 7 mm na placa nesse tempo: uma trilha mais comprida que a vizinha chegaria atrasada.',
    numeroReal: 'Diferença de comprimento tolerada entre trilhas do mesmo grupo: frações de milímetro. As pistas ficam em camadas internas de uma placa de 10 a 14 camadas de cobre.',
    cor: '#e0904a',
  },
  {
    id: 'vrm', nome: 'VRM (fases de alimentação)',
    oQueE: 'Os cubinhos cinza (indutores) e os chips ao lado deles (MOSFETs) formam o regulador de tensão. Cada conjunto é uma "fase", e as fases se revezam muito rápido.',
    paraQueServe: 'Transformar os 12 V da fonte em cerca de 1 V para a GPU. Como potência é tensão × corrente, 200 W a 1 V são 200 ampères, divididos entre as fases.',
    numeroReal: 'De 6 a mais de 20 fases, cada uma com 50 a 70 A. Os indutores chaveiam a centenas de kHz; o "chiado de bobina" que algumas placas fazem vem daqui.',
    cor: '#7f77dd',
  },
  {
    id: 'edge', nome: 'Conector PCIe (contatos)',
    oQueE: 'A fileira de contatos dourados na borda é o que encaixa no slot PCIe da placa-mãe. Todo conector ×16 tem o mesmo tamanho; numa placa ×8, como a RTX 4060, só metade dos contatos de dados tem cobre, e o resto fica sem uso.',
    paraQueServe: 'Passar os dados das lanes (um par de fios para ir e outro para voltar em cada lane) e até 75 W de energia do slot.',
    numeroReal: 'PCIe ×16: 164 contatos, 82 de cada lado, em 89 mm. ×8: 56 mm de contatos ligados. ×4: 39 mm. ×1: 25 mm. O pequeno entalhe separa a parte de energia da parte de dados.',
    cor: '#4257b2',
  },
  {
    id: 'power', nome: 'Conector de energia',
    oQueE: 'O conector na borda de cima recebe o cabo PCIe da fonte. O tipo depende do consumo máximo da placa: nenhum (até 75 W, só o slot), um ou dois de 8 pinos, ou o 12V-2x6 nas placas grandes.',
    paraQueServe: 'Trazer o que o slot não consegue dar. Quase toda a energia de uma placa grande entra por aqui, em 12 V.',
    numeroReal: '8 pinos PCIe: 150 W. 12V-2x6 (RTX 40 e 50): até 600 W por 12 pinos de força e 4 de sinal. Um conector mal encaixado aquece: foi o problema dos primeiros 12VHPWR.',
    cor: '#e24b4a',
  },
  {
    id: 'cooler', nome: 'Cooler e ventoinhas',
    oQueE: 'A carcaça translúcida é o cooler: um bloco de aletas de alumínio ligado à GPU por heatpipes ou câmara de vapor, e as ventoinhas que empurram o ar. Elas giram mais rápido conforme a placa consome mais.',
    paraQueServe: 'Tirar o calor. Toda a energia que a placa consome vira calor, e a GPU reduz o próprio clock se passar de uns 83 a 90 °C.',
    numeroReal: 'Uma placa de 200 W precisa dissipar 200 W, o mesmo que um ferro de solda grande. Muitas placas desligam as ventoinhas abaixo de 50 a 60 °C.',
    cor: '#9eadb2',
  },
  {
    id: 'outputs', nome: 'Saídas de vídeo',
    oQueE: 'A chapa de metal na ponta, com os conectores HDMI e DisplayPort. É ela que fica para fora, na traseira do gabinete.',
    paraQueServe: 'Mandar a imagem pronta ao monitor. O monitor vai ligado aqui, não na placa-mãe: ligar na placa-mãe usa o vídeo integrado do processador.',
    numeroReal: 'HDMI 2.1: até 48 Gb/s (4K a 120 Hz). DisplayPort 1.4a: 32,4 Gb/s. A RTX 4070 tem 1 HDMI e 3 DisplayPort.',
    cor: '#55626d',
  },
];
