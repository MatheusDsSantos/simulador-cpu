# Planta da CPU — simulador de estudo

Brief completo para desenvolvimento com Claude Code. Um protótipo funcional
acompanha este documento em `prototipo/` (abra `index.html` no navegador).
Ele já implementa o núcleo do que está descrito aqui e serve como base
e como referência de comportamento.

## 1. O que é

Um simulador visual, para rodar no navegador, que mostra o computador
visto de cima como uma planta baixa: SSD, RAM, cache L3, e para cada
núcleo suas caches L2 e L1 e suas threads de hardware. Dados são
partículas que viajam pelos "fios" entre os blocos. O usuário muda o
hardware (clock, núcleos, SMT, tamanhos de cache, latência da RAM,
prefetcher) e a carga de trabalho (o programa que está rodando), e vê o
efeito em tempo real. Clicar em qualquer peça abre um painel que explica
o que ela é, o que está acontecendo nela agora e o que experimentar.

Não é um jogo. Não tem pontuação, fases nem orçamento. É um laboratório
que ensina sozinho: por lições guiadas, por explicação ao clicar, e por
métricas que mudam quando você mexe em algo.

Público: estudantes de engenharia/ciência da computação e curiosos com
noção básica do que é um processador. Idioma: português do Brasil.

## 2. Princípios (não negociáveis)

1. **Distância é tempo.** Blocos mais longe do núcleo são mais lentos, e
   as partículas que vêm de lá andam mais devagar. A pessoa deve sentir
   um acesso à RAM antes de ler sobre ele.
2. **Hardware × carga.** Não existe hardware "melhor": existe hardware
   melhor para uma carga. Toda alavanca tem um trade-off visível.
3. **Tudo clicável, tudo explicado.** Nenhum bloco, controle ou métrica
   sem um "o que é isso?" a um clique.
4. **Motor separado da tela.** O simulador é JavaScript puro, sem DOM,
   testável em Node. A interface só desenha e mostra números.
5. **Honestidade sobre a escala.** Capacidades e a latência do SSD estão
   em escala reduzida para a animação funcionar; a interface diz isso e
   mostra os números reais no painel de cada peça.

## 3. Arquitetura

Stack sugerida para a versão de verdade: **Vite + TypeScript + Canvas 2D**,
sem framework de UI (o protótipo é HTML/JS puro e prova que não precisa).
Se preferir React para os painéis, tudo bem, mas a planta continua em
Canvas: são centenas de partículas por quadro.

```
src/
  sim/
    engine.ts        # Simulator, LRU, cargas, métricas (portar de prototipo/engine.js)
    workloads.ts     # definição das cargas
    engine.test.ts   # testes (vitest) dos efeitos didáticos, ver §12
  ui/
    floorplan.ts     # layout da planta + desenho + hit-test (de prototipo/index.html)
    particles.ts     # caminhos e interpolação das partículas
    controls.ts      # painel de configuração
    metrics.ts       # cartões e barra de hit rate
    learn.ts         # painel "peça selecionada" e lições
  content/
    components.ts    # textos didáticos (de prototipo/content.js)
    lessons.ts       # lições guiadas
  main.ts
index.html
```

Regra: `src/sim/` não importa nada de `src/ui/` nem toca `window`/`document`.

## 4. Modelo de simulação (regras exatas do protótipo)

Ciclo a ciclo. Um "tick" = 1 ciclo de clock.

**Instruções.** Cada thread de hardware executa um fluxo infinito gerado
pela carga: `{type:'compute', cycles}` ou `{type:'load', addr}`. Um
endereço = uma linha de cache de 64 bytes.

**Núcleo.** Tem 1 thread de hardware (SMT desligado) ou 2 (ligado). Por
ciclo, a unidade de execução atende **uma** thread pronta (round-robin).
Threads esperando memória não ocupam a unidade. Estados da thread:
`compute` (na ALU), `wait` (parada esperando dado), `free` (vai buscar a
próxima instrução), `idle` (sem tarefa de software).

**Hierarquia.** L1 e L2 privadas por núcleo; L3 e RAM compartilhadas;
SSD infinito. Todas LRU e inclusivas: ao trazer um dado, fica uma cópia
em cada nível acima. Busca: L1 → L2 → L3 → RAM → SSD.

**Latências (total até o núcleo, em ciclos).**
- L1: 4 · L2: 4+12 = 16 · L3: 16+40 = 56 (ciclos, dentro do chip, escalam com o clock)
- RAM: 56 + `ramNs × GHz` (padrão 80 ns → 296 ciclos a 3 GHz)
- SSD: RAM + `ssdNs × GHz` (padrão 1000 ns, escala reduzida; real: 20.000–100.000 ns)

Esse é o mecanismo que ensina "mais clock não ajuda quando a carga é
presa na memória": RAM e SSD são fixos em nanossegundos, então em ciclos
ficam mais longe quando o clock sobe.

**Acerto na L1** não para a thread: conta como executando por `latL1`
ciclos (o pipeline esconde). Qualquer nível abaixo é stall.

**SSD** entrega páginas de 64 linhas para a RAM (como a memória virtual
real). **Prefetcher** (ligável): a cada acesso, traz `addr+1..addr+4`
para L1/L2 se já estiverem em algum nível; nunca busca no SSD.

**RAM começa carregada** com o working set de cada tarefa (o programa já
foi aberto), exceto em cargas marcadas `cold` (ex.: "Programa maior que a
RAM").

**Cargas** (`workloads.ts`): `memRatio` (fração de instruções que acessam
memória), `workingSet` (linhas distintas), `pattern` (`seq`, `rand`,
`local`), `compute` (faixa de ciclos por instrução de cálculo),
`parallel` (se `false`, só existe uma tarefa de software). As seis do
protótipo: cálculo pesado, loop sobre array, acesso aleatório, muitas
tarefas pequenas, tarefa única (serial), programa maior que a RAM. Cada
uma existe para ensinar uma coisa; ver `desc` em cada carga.

**Métricas** sobre uma janela dos últimos ~20.000 ciclos: instruções por
µs, fração de ciclos executando / esperando memória / ociosos (por
núcleo-ciclo), hit rate por nível, latências atuais, tempo simulado.

**Limitações conhecidas** (documentar na UI em "sobre o modelo"; são
itens de roadmap, não bugs): execução em ordem, uma instrução por vez,
sem sobreposição de misses (um núcleo real tem execução fora de ordem e
dezenas de misses em voo); sem L1 de instruções; sem escalonador do SO
(cada thread de hardware tem uma tarefa fixa); sem largura de banda
(só latência); sem coerência de cache entre núcleos.

## 5. A planta (tela principal)

Layout lógico de 900 px de largura, escalado para o container. Da
esquerda para a direita, na ordem da distância: **SSD** (fora do chip),
**RAM** (fora do chip), **L3** (dentro do chip, compartilhada, altura
total), um barramento vertical, e uma **linha por núcleo** com L2, L1 e
o bloco do núcleo, que contém uma faixa por thread de hardware.

- Rótulos acima: "fora do chip / dentro do chip", "mais longe / mais perto".
- Cada bloco mostra nome, capacidade e latência atual. L1 e L2 mostram
  uma grade de células (uma por linha) cuja opacidade indica a idade
  LRU: a mais recente é a mais escura, a próxima a ser expulsa é a mais
  clara. L3, RAM mostram barra de ocupação.
- Faixa da thread: verde = executando (mostra ciclos restantes), laranja
  = esperando (mostra de qual nível e quantos ciclos faltam), cinza =
  sem tarefa.
- Partículas: círculo de 5 px na cor do nível de origem (L1 teal, L2 azul,
  L3 roxo, RAM âmbar, SSD vermelho). O caminho passa por todos os níveis
  intermediários até a faixa da thread que pediu; a posição é
  `(ciclo_atual − ciclo_pedido) / latência` ao longo do caminho. Assim,
  uma partícula da RAM anda muito mais devagar que uma da L2, e o
  usuário vê "o núcleo esperando o dado chegar".
- O bloco de origem de um acesso recente (últimos 40 ciclos) ganha
  borda na sua cor.
- Hover muda o cursor; clique seleciona a peça e abre o painel.

Visual de prancha técnica (substituiu a paleta do protótipo em dezembro
de 2026): papel #edf1f0, folha #fbfcfb, nanquim #14202b, grafite
#55626d, linhas #cdd6d8 e #9eadb2. As cores dos níveis continuam (L1
#1d9e75, L2 #378add, L3 #7f77dd, RAM #ef9f27, armazenamento #e24b4a);
GDDR #c8651b e PCIe #4257b2 são novas. Uma família só, Archivo (eixos de
largura e peso), com algarismos tabulares; sem caixa alta nos rótulos e
sem monoespaçado. Cada prancha tem cotas (as medidas desenhadas como num
projeto: banda, TFLOPS, watts) e um carimbo no canto. Sem gradientes,
sombras ou animações decorativas: tudo o que se move carrega significado.

### 5.1 Os três modos e as três pranchas

O topo tem três modos (dezembro de 2026, a pedido do dono: a planta é densa
demais para a primeira impressão):

- **Explorar em 3D**, a porta de entrada: monitor e gabinete sobre a mesa; o
  gabinete se abre e cada peça tem um cartão curto (o que é, um exemplo do dia
  a dia, o que ela faz agora na simulação). Sem números na cena. Ver
  `docs/superpowers/specs/2026-12-23-explorar-3d-design.md`.
- **Visualização técnica**, com as três pranchas abaixo e a lateral da peça
  selecionada.
- **Lições**, numa tela própria; a lição acontece na visualização técnica.

As três pranchas da visualização técnica:

1. **PC inteiro.** A placa-mãe vista de cima: soquete com mini núcleos
   acesos pelo motor da CPU, pentes de memória, M.2 com o NVMe, chipset,
   SSD SATA e HD fora da placa, a placa de vídeo no slot ×16 e a fonte.
   Os cabos de energia são tracejados que andam na proporção da
   corrente, com os watts escritos; as ligações de dados têm a banda ao
   lado. Embaixo, a curva de eficiência 80 Plus Gold com o ponto de
   carga atual. Se as peças pedem mais que a fonte aguenta, a proteção
   desliga tudo e as duas simulações param até religar.
2. **Processador e memória.** A planta deste documento (§4 a §10), com o
   armazenamento escolhível: SSD NVMe, SSD SATA ou HD (com busca).
3. **Placa de vídeo.** Um modelo de vazão separado, em milissegundos: o
   tempo de cada quadro (ou token, ou lote) é o maior entre calcular nos
   SMs, ler a VRAM e receber dados pelo PCIe. A prancha desenha um fio
   por bit do barramento (192 bits = 6 chips × 32) e uma linha por lane
   do PCIe; quando a VRAM não cabe, o que transborda passa pelo PCIe.

A especificação completa das pranchas 1 e 3 está em
`docs/superpowers/specs/2026-12-22-pc-completo-design.md`.

## 6. Controles

**Transporte** (acima da planta): Pausar/Continuar, 1 ciclo, 100 ciclos,
Reiniciar, velocidade (1 a 1000 ciclos por quadro, escala logarítmica),
contador de ciclos e tempo simulado em µs. Atalhos: espaço, ponto.

**Carga de trabalho**: seletor + descrição de uma linha.

**Hardware** (mudar reinicia a simulação, e a UI avisa):

| Controle | Faixa | O que ensina |
|---|---|---|
| Núcleos | 1–4 (v2: 8) | Paralelismo real; lei de Amdahl com a carga serial |
| SMT | liga/desliga (2 threads) | Preenche esperas; não dobra nada; disputa a L1 |
| Clock | 1–5 GHz | Só acelera o que está dentro do chip |
| L1 | 4–64 linhas | Menor e mais rápida; hit rate vs tamanho |
| L2 | 16–512 linhas | Amortece expulsões da L1 |
| L3 | 64–2048 linhas | Compartilhada; salva cargas aleatórias |
| RAM | 1k–32k linhas | Só importa quando os dados não cabem (evita o SSD) |
| Latência da RAM | 40–200 ns | Memória mais rápida vs clock mais alto |
| Prefetcher | liga/desliga | Localidade; a maior diferença que o simulador mostra |

v2: associatividade da cache, política (LRU/aleatória/FIFO), latência do
SSD, tamanho da página, largura de banda da RAM.

## 7. Painel "Peça selecionada"

Estrutura fixa para toda peça (já escrito em `content.js` para: SSD, RAM,
L3, L2, L1, núcleo, thread de hardware, clock, prefetcher, barramentos,
carga de trabalho):

1. Título
2. O que é (2–4 frases, sem jargão não explicado)
3. **Na simulação agora** (gerado ao vivo: capacidade, ocupação,
   latência em ns e em ciclos no clock atual, % dos acessos recentes
   atendidos ali, estado da thread, etc.)
4. Analogia (a cozinha: cozinheiro = núcleo, mão = L1, prateleira = L2,
   geladeira compartilhada = L3, estoque nos fundos = RAM, depósito do
   outro lado da cidade = SSD)
5. Números reais (tamanhos e latências de processadores atuais)
6. Experimente (2–3 ações concretas com o resultado esperado)
7. Erro comum (o mito que a peça desfaz)

Regras de escrita: frases curtas, voz ativa, nomes reais das peças (a
analogia é apoio, não substituto), sempre um número. Quando um controle
de hardware também for clicável (v2), ele usa a mesma estrutura.

## 8. Lições guiadas

Uma lição é uma sequência de passos; cada passo é um patch de
configuração + um texto "o que observar" (+ opcionalmente a velocidade da
simulação, para passos com SSD). Ao entrar num passo, o
simulador aplica os patches acumulados até ali e volta a rodar. O usuário
pode sair a qualquer momento e continuar mexendo. As seis do protótipo:

1. O gargalo da memória (aleatório; clock 3→5; L3 ×4)
2. Cache e localidade (sequencial; prefetch off→on; depois aleatório)
3. Mais clock ajuda quando? (cálculo 3→5 vs aleatório 3→5)
4. Mais núcleos ajudam quando? (serial 1→4 vs servidor 1→4)
5. Threads de hardware (servidor sem/com SMT vs cálculo sem/com SMT)
6. Quando a RAM acaba (programa maior que a RAM; RAM 1k→4k; a lição também sobe a velocidade)

v2: cada passo pode destacar uma peça (borda pulsante) e um cartão de
métrica, e pode ter uma "pergunta" com resposta revelável ("quanto você
acha que vai subir?"). v3: comparação lado a lado (dois simuladores com a
mesma carga e hardware diferente, mesma semente).

## 9. "Todo o ciclo do PC": roadmap de componentes

O protótipo cobre o caminho dos dados (SSD → RAM → caches → núcleo).
Para cobrir o ciclo completo, nesta ordem de valor didático:

1. **Ciclo de instrução dentro do núcleo** (v2). Trocar a faixa da thread
   por um mini-pipeline de 5 estágios: buscar, decodificar, executar,
   memória, escrever. Uma instrução anda pelos estágios; um miss trava o
   estágio "memória" e os anteriores param (bolha visível). Isso mostra o
   que "ciclo" significa e por que um miss custa tanto.
2. **L1 de instruções e registradores** (v2). Os registradores como 8
   slots ao lado da ALU (latência 0); a L1i alimentando o estágio
   "buscar". Ensina por que o código também precisa caber na cache.
3. **Escalonador do sistema operacional e threads de software** (v2).
   Uma fila acima da planta com N threads de software; o escalonador
   distribui pelas threads de hardware em fatias de tempo; trocas de
   contexto esvaziam a L1 (custo visível). Fecha a pergunta "por que 16
   threads de software em 4 núcleos ainda funciona".
4. **Barramento com largura de banda** (v3). Hoje só há latência. Com
   largura de banda, muitos núcleos disputando a RAM saturam o
   barramento: o ganho de núcleos para de crescer.
5. **Memória virtual / TLB** (v3). Páginas, tabela de páginas e o TLB
   como uma cache de traduções. Já existe a noção de página no SSD.
6. **GPU e dispositivos de E/S** (v3, opcional). Um bloco "GPU" com sua
   própria memória e o caminho PCIe; um bloco "rede/disco" gerando
   interrupções. Aqui vale parar: o simulador é sobre CPU e memória.
   *Feito em parte (dezembro de 2026):* a placa de vídeo ganhou a prancha
   3, com um modelo de vazão próprio (não entra no motor da CPU); o
   armazenamento virou escolhível (NVMe, SATA, HD com busca); energia e
   fonte ficaram na prancha 1. Interrupções e rede continuam de fora. O
   item 4 também existe só na placa de vídeo: lá há banda; na CPU,
   continua só latência.

Cada item entra como novo nível de detalhe que o usuário liga (§10), não
como complexidade obrigatória.

## 10. Níveis de detalhe (zoom)

Um seletor "nível de detalhe" que mostra ou esconde partes da planta:

1. Núcleo + RAM
2. + caches L1/L2/L3
3. + vários núcleos e SMT
4. + pipeline, registradores e L1i (após §9.1–9.2)
5. + escalonador do SO e threads de software (após §9.3)

As lições fixam o nível ao começar. O padrão ao abrir é o 3 (o que o
protótipo mostra hoje).

## 11. Imagens

Recomendação: **não usar imagens raster na planta**. Os blocos são
desenhados em Canvas/SVG (retângulos, células, partículas) e é isso que
os deixa configuráveis, escaláveis e consistentes. "Imagem" entra em três
lugares:

1. **Ícones dos blocos** (opcional, pequenos, monocromáticos): Tabler
   Icons ou Lucide (licença MIT, formato SVG, contêm `cpu`, `device-sd-card`,
   `database`, `server`). Instalar via npm e importar como SVG inline.
2. **Fotos reais no painel de cada peça** ("como é de verdade"): usar
   fotos com licença livre do Wikimedia Commons, procurando por
   `die shot` do processador (fotografias do chip aberto, onde dá para
   ver núcleos e L3), `DDR5 DIMM`, `NVMe SSD`. Verificar a licença de
   cada arquivo (CC BY ou CC BY-SA) e mostrar o crédito embaixo da foto.
   Não usar imagens de sites de fabricantes ou de reviews sem licença.
   Sites de peças eletrônicas com fotos em domínio público: Fritzing
   (partes) e o próprio Wikimedia.
3. **Diagramas explicativos** (pipeline, associatividade, memória
   virtual): pedir ao Claude Code para gerar como SVG inline, no mesmo
   estilo da planta. Mantém o visual coeso e evita licenças.

Se quiser uma capa/ilustração para a página inicial, gere com uma
ferramenta de imagem por IA a partir de um prompt tipo "floor plan
schematic of a CPU seen from above, flat vector, muted blue-gray palette,
labeled blocks" e trate como ilustração, não como referência técnica.

## 12. Testes e critérios de aceitação

Testes do motor (vitest, em `engine.test.ts`), todos com 60.000 ciclos e
a mesma semente. Eles codificam os efeitos didáticos: se um deles quebrar,
uma lição deixou de funcionar.

- `calculo`: clock 3→5 GHz aumenta instr/µs em ≥ 55%.
- `aleatorio`: clock 3→5 GHz aumenta instr/µs em < 55%, e `waitFraction` > 0,9.
- `sequencial`: prefetch ligado → hit rate L1 > 0,9; desligado → hit rate RAM > 0,9.
- `serial`: 1 vs 4 núcleos → instr/µs idêntico; `idleFraction` ≈ 0,75 com 4.
- `servidor`: 1 vs 4 núcleos → instr/µs cresce ≥ 2×.
- `servidor` 2 núcleos: SMT ligado ganha ≥ 10%; `calculo`: SMT ganha < 10%.
- `carregar` (1 núcleo): com RAM 1024 linhas, hit rate SSD > 0 e `waitFraction` > 0,9; com RAM 4096 e após 300k ciclos, hit rate SSD da janela recente = 0.
- LRU: inserir além da capacidade expulsa o mais antigo; `resize` reduz.

Critérios da v1 (interface):
- Abrir e ver partículas em movimento em < 2 s, sem interação.
- Clicar em cada bloco abre o painel com os sete itens de §7 preenchidos.
- Cada lição roda do começo ao fim e o texto de cada passo é verdadeiro
  para os números que aparecem (conferir manualmente).
- 60 fps com 4 núcleos, SMT ligado e velocidade 1000 ciclos/quadro.
- Funciona por teclado (foco visível, tabs, botões) e respeita
  `prefers-reduced-motion` (nesse caso, começa pausado).
- Layout responsivo: abaixo de 1100 px as colunas empilham.

## 13. Como conduzir com Claude Code

Ordem sugerida de tarefas (uma por sessão ou por commit):

1. "Crie o projeto Vite + TypeScript. Porte `prototipo/engine.js` para
   `src/sim/engine.ts` com tipos, sem mudar o comportamento. Escreva os
   testes de §12 e faça todos passarem."
2. "Porte a planta de `prototipo/index.html` para `src/ui/floorplan.ts`
   e `particles.ts`. Mesma geometria, mesmas cores. Tire um screenshot e
   compare com o protótipo."
3. "Porte controles, métricas, painel de peça selecionada e lições.
   Conteúdo vem de `prototipo/content.js` → `src/content/`."
4. "Adicione o seletor de nível de detalhe (§10) com os níveis 1 a 3."
5. "Implemente o pipeline de 5 estágios dentro do núcleo (§9.1) como
   nível de detalhe 4, com seus testes e uma lição nova."
6. "Implemente registradores + L1i (§9.2)."
7. "Implemente escalonador do SO e threads de software (§9.3), nível 5,
   com lição."
8. "Comparação lado a lado (§8, v3)."

Prompt inicial sugerido para a primeira sessão:

> Leia `BRIEF.md` inteiro e o código em `prototipo/`. Vamos construir o
> simulador descrito no brief. Comece pela tarefa 1 de §13. Antes de
> codar, me diga em 10 linhas o que você entendeu do modelo de simulação
> (§4) e quais testes de §12 você vai escrever. Não mude regras do modelo
> sem me perguntar; se algo no brief parecer errado, aponte.

Dicas:
- Crie um `CLAUDE.md` na raiz com: stack, regra "sim/ não toca o DOM",
  comando de teste, e a frase "o comportamento de referência é o
  protótipo em prototipo/; o brief manda quando os dois divergirem".
- Peça screenshots a cada mudança visual. A planta é geometria: um
  bloco 10 px fora do lugar só aparece olhando.
- Se o skill `modern-web-guidance` estiver disponível na sua instalação,
  peça para rodá-lo antes de mexer em layout/CSS (precisa de rede).
- Quando escrever conteúdo novo (peças ou lições), exija os sete itens de
  §7 e teste o texto contra os números reais da simulação: um "veja o
  hit rate subir" que não sobe destrói a confiança.

## 14. Fora do escopo (por enquanto)

Multiplayer, contas, salvar progresso, versão mobile dedicada, modo
jogo com pontuação, simulação de energia/temperatura (boa ideia para v3:
o clock sobe, o consumo sobe ao quadrado), suporte a assembly real.
