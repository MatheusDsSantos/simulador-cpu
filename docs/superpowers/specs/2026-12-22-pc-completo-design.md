# PC completo: placa de vídeo, armazenamento, fonte e nova aparência

Data: 2026-12-22 · Status: aprovado (o usuário escolheu a abordagem C e pediu para seguir sem novas perguntas)

## Intenção

O dono do projeto quer entender as peças que aparecem na ficha técnica de um computador e de uma
placa de vídeo, e não só o processador: **PCI Express** (linhas ×4/×8/×16 e gerações), **CUDA cores**,
**"192 bits"** (a largura do barramento de memória da placa de vídeo), **GDDR × DDR**, **NVMe × SSD SATA × HD**,
e a **fonte** alimentando tudo. Tudo deve ser explicado, interativo e ter modelos 3D. Ele também não gosta
da aparência atual e quer um visual melhor, escolhido por nós.

O fio condutor didático novo é **largura de banda** (quantos bytes por segundo passam), ao lado da
**latência** (quanto demora a primeira resposta), que o simulador já ensina.

## Objetivos

1. Três telas ("pranchas"), escolhidas por abas no topo:
   - **PC inteiro**: a placa-mãe vista de cima com fonte, processador, RAM, NVMe, chipset, SATA (SSD e HD),
     slot PCIe ×16 com a placa de vídeo. Cada ligação mostra sua largura de banda; cada peça mostra seu
     consumo em watts; os cabos da fonte mostram a energia fluindo. Tudo clicável.
   - **Processador e memória**: a planta que já existe (níveis 1–5), restilizada, com o bloco "SSD" virando
     **Armazenamento** de tipo escolhível (SSD NVMe, SSD SATA, HD).
   - **Placa de vídeo**: planta nova da GPU: SMs com CUDA cores, cache L2, controladores de memória, chips
     GDDR (um por 32 bits de barramento) e o link PCIe desenhado com uma linha por lane.
2. Simulação própria da placa de vídeo (vazão), pura e testável em Node.
3. Modelo de energia (CPU, GPU, RAM, armazenamento, placa-mãe) e da fonte (capacidade, eficiência,
   picos, desligamento por sobrecarga).
4. Inspetores 3D novos: placa de vídeo, armazenamento (HD com pratos girando e braço buscando, SSD SATA
   2,5", NVMe M.2) e fonte. Os modelos 3D refletem a configuração (ex.: 6 chips GDDR em 192 bits).
5. Conteúdo com os sete itens do §7 do brief para toda peça nova, e lições novas conferidas contra os
   números da simulação por testes.
6. Aparência nova (ver "Design visual").

## Não objetivos

- Não mexer nas regras do modelo do processador (§4 do brief). O caminho padrão continua idêntico ao
  protótipo; o teste de paridade continua passando sem mudanças.
- Não simular a GPU ciclo a ciclo nem a CPU com largura de banda. A GPU é um modelo de vazão (roofline).
- Não unir os relógios: a tela da CPU anda em nanossegundos, a da GPU em milissegundos. A tela "PC inteiro"
  mostra as duas ao vivo e diz isso.
- Nada de rede, contas, salvar progresso.

## Anti-objetivos (seria fracasso mesmo funcionando)

- Um texto de lição que diz "veja subir" e o número não sobe.
- Números inventados: todo "número real" vem de peças reais citáveis (RTX 4060/4070/4090, GT 1030 DDR4 ×
  GDDR5, PCIe 3/4/5, Samsung 990 Pro, SSD SATA, HD 7200 rpm, fontes 80 Plus).
- Visual genérico de dashboard (cartões idênticos, sombras, gradientes).
- Quebrar uma lição existente ou o desempenho (60 fps com 4 núcleos + SMT a 1000 ciclos/quadro).

## Abordagens consideradas

- **A. Tudo simulado com largura de banda no motor da CPU.** Mais fiel, mas muda as regras que as lições
  atuais usam e quebra a paridade com o protótipo. Descartada.
- **B. Só explicado** (peças clicáveis e números calculados, sem simulação nova). Rápido, mas o usuário lê
  a diferença sem vê-la. Descartada.
- **C. Meio a meio (escolhida pelo usuário).** O armazenamento entra no motor existente como opção (só muda a
  latência do nível SSD, mais a regra de busca do HD quando o tipo é HD). A GPU ganha um simulador próprio de
  vazão em que barramento, tipo de memória, CUDA cores, clock e PCIe mudam quadros por segundo e a ocupação de
  cada ligação. Energia e fonte são um modelo calculado a partir do estado dos dois simuladores.

## Modelos

### Armazenamento (no motor da CPU)

`Config.storage: 'nvme' | 'sata' | 'hdd'`, padrão `'nvme'`. A latência do nível SSD continua vindo de
`ssdNs`; trocar o tipo aplica o `ssdNs` da tabela (feito pela UI e pelas lições). Escala 1:50 para os SSDs;
o HD fica em 1:150 para a animação andar (a UI diz isso).

| tipo | ssdNs na simulação | real (leitura 4 KB, fila 1) | banda sequencial real |
|---|---|---|---|
| SSD NVMe (PCIe 4.0 ×4) | 1.000 ns | ~50 µs | ~7.000 MB/s |
| SSD SATA | 2.000 ns | ~90 µs | ~550 MB/s |
| HD 7200 rpm | 40.000 ns (busca) · 1.500 ns (página seguinte) | 4–10 ms (busca) | ~200 MB/s |

Regra nova, só com `storage === 'hdd'`: se a página pedida é a seguinte à última lida, não há busca
(`hddSeqNs`); senão paga a busca completa. Isso faz o HD ir razoável em leitura sequencial de uma tarefa
só e desabar com acesso aleatório ou com várias tarefas disputando o disco. Com `nvme` (padrão) o motor faz
exatamente o que faz hoje.

Carga nova `arquivos` ("Abrir muitos arquivos pequenos"): aleatória, fria (RAM vazia), maior que a RAM.

### Placa de vídeo (`src/sim/gpu.ts`)

Configuração: `cudaCores` (1536–16384; SM = 128 cores), `clockGHz` (1,5–3,0), `memType`
(`ddr4`, `ddr5`, `gddr6`, `gddr6x`, `gddr7`, com Gbps por pino 3,2 / 6,4 / 17 / 21 / 28), `busBits`
(64–384), `chipGB` (1 ou 2), `pcieGen` (3/4/5) e `pcieLanes` (4/8/16) da placa, `slotGen` (3/4/5) da
placa-mãe, `workload`.

Derivados: TFLOPS = cores × 2 × GHz / 1000; banda da memória (GB/s) = bits / 8 × Gbps; chips =
bits / 32 (GDDR) ou bits / 16 (DDR); VRAM = chips × chipGB; PCIe (GB/s) = lanes × taxa por lane da
geração efetiva min(pcieGen, slotGen) (0,985 / 1,969 / 3,938).

Cada carga define, por unidade de trabalho (quadro, token, lote): `tflop`, `vramGB` (tráfego de memória),
`uploadGB` (vem da CPU pelo PCIe), `assetsGB` (precisa caber na VRAM) e o nome da unidade. Tempo por
unidade = max(cálculo, memória, PCIe), com cálculo = tflop / TFLOPS, memória = vramGB / banda,
PCIe = (upload + transbordo) / banda PCIe e transbordo = vramGB × fração dos assets que não coube.
O maior dos três é **o gargalo** e a UI diz qual é. Ocupação de cada parte = seu tempo / tempo total.

Cargas: jogo em 1080p, jogo em 4K, IA rodando um modelo de linguagem de 7 bilhões de parâmetros
(presa na memória), renderizar cena 3D (presa no cálculo), treinar IA com dados vindos da RAM (presa no
PCIe). O simulador avança no tempo (`step(ms)`) contando unidades e mantém uma janela recente.

### Energia e fonte (`src/sim/power.ts`)

CPU: `8 W + Σ núcleos (0,6 + 9,5 × atividade) × (f/3) × (V(f)/V(3))²`, com V(f) = 0,75 + 0,12·f
e atividade = executando + 0,3 × esperando. Subir o clock aumenta o consumo mais que proporcionalmente.
GPU: `12 W + 3,6 W × SMs × ocupação dos SMs × (f/2,5) × (V(f)/V(2,5))² + chips × (0,5 + 2 × ocupação da
memória) × fator do tipo`. Pico transitório da GPU = 1,5 × consumo dinâmico. RAM, armazenamento
(o HD gasta mesmo parado: o motor gira) e placa-mãe com ventoinhas completam.
Fonte: capacidades de 350 a 1200 W; eficiência 80 Plus Gold (curva com pico em 50% de carga); consumo da
tomada = DC / eficiência; calor = diferença. Se o consumo contínuo passa da capacidade, ou o pico passa de
125% dela, a proteção desliga o PC: a tela mostra "desligado pela proteção da fonte" e os simuladores
param até trocar a fonte ou religar. Conectores necessários (24 pinos, EPS 8 pinos, PCIe 8 pinos de 150 W ou
12V-2x6 de 600 W, slot 75 W) aparecem na tela e no 3D.

## Design visual: "prancha técnica"

Assunto: desenho técnico de engenharia de um computador visto de cima; público: estudantes de engenharia e
computação; trabalho principal: ver os dados andarem e entender o que cada número da ficha técnica significa.

- **Cor**: papel `#EDF1F0` (fundo), folha `#FBFCFB` (planta e painéis), nanquim `#14202B` (texto e traço),
  grafite `#55626D` (secundário), linha de construção `#CDD6D8`, linha forte `#9EADB2`. As cores dos níveis
  (L1 verde-azulado, L2 azul, L3 violeta, RAM âmbar, armazenamento vermelho) continuam: são o código didático
  das lições. Novas: memória da GPU (GDDR) laranja-queimado `#C8651B`, PCIe índigo `#4257B2`, SMs usam o verde
  da execução. Energia não tem cor própria: é traço tracejado de nanquim com o tracejado andando no sentido da
  corrente e rótulo em watts.
- **Tipo**: Archivo (variável em largura e peso), uma família só. Título em Archivo expandido
  (largura 125, peso 600) como letreiro de prancha; rótulos da planta em semicondensado; números com
  algarismos tabulares. Sai o monoespaçado dos rótulos. Sem rótulos em caixa alta.
- **Elemento memorável (a ousadia num lugar só)**: **as cotas**. Entre as peças, linhas de cota como numa
  planta baixa medem tempo e largura: "80 ns", "×16 · 31,5 GB/s", "6 × 32 = 192 bits". Na placa de vídeo o
  barramento é desenhado com a largura real (uma faixa por chip, 32 bits cada) e o PCIe com uma linha por lane:
  dá para contar.
- **Carimbo**: no canto inferior direito de cada prancha, o bloco de título do desenho técnico diz o nome da
  prancha, a escala ("1 linha = 64 bytes · capacidades em escala reduzida") e o relógio. É também onde mora a
  honestidade sobre a escala (princípio 5 do brief).
- **Layout**: cabeçalho com o título e as três abas; à esquerda a coluna de trabalho (transporte, prancha
  grande, faixa de métricas e a **ficha técnica**, que são os controles do hardware dispostos como a ficha de
  especificações da peça, com cada rótulo clicável para explicação); à direita o painel de leitura (Lições |
  Peça selecionada). Abaixo de 1100 px tudo empilha, com a prancha logo depois das abas.
- **Movimento**: partículas e pacotes (com significado), tracejado de energia andando, pratos do HD girando
  no 3D, números caminhando até o valor. Nada decorativo. `prefers-reduced-motion` começa pausado.
- Cantos de 3 px nos blocos, 6 px nos painéis; sem sombras exceto no modal 3D.

## Lições novas

1. HD, SSD SATA e NVMe (carga de arquivos pequenos e carga sequencial, uma e duas tarefas).
2. CUDA cores e clock (renderização: dobrar cores quase dobra; IA de texto: quase nada).
3. O que significa "192 bits" (128 → 192 → 256 com a IA de texto: a vazão acompanha a banda).
4. GDDR × DDR (mesma placa e barramento com DDR4: a banda despenca, caso real da GT 1030).
5. PCIe ×8 × ×16 (jogo quase não muda; treino com dados da RAM muda; placa ×8 em slot 3.0).
6. Quando a VRAM acaba (jogo em 4K com 8 GB × 12 GB).
7. A fonte aguenta? (clock da CPU e consumo; placa grande com fonte pequena desliga; eficiência).

Cada frase de lição que afirma um efeito tem um teste que o verifica.

## Restrições

- `src/sim/` sem DOM; testes em vitest; `npm run build` passa; 39 testes atuais continuam passando.
- Three.js só nos inspetores, por import dinâmico.
- Português do Brasil em toda a interface.
- `BRIEF.md` §5 e `CLAUDE.md` são atualizados para o novo visual e as telas novas.

## Deixado para quem constrói

Geometria exata das pranchas, calibração fina dos números dentro das faixas reais (validada pelos testes),
forma dos modelos 3D, textos finais.
