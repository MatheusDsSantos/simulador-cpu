# PC completo — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Acrescentar ao simulador a placa de vídeo (simulação de vazão), o armazenamento escolhível (HD, SSD SATA, NVMe), a energia e a fonte, a tela do PC inteiro, inspetores 3D novos e um visual de prancha técnica.

**Architecture:** Três motores puros em `src/sim/` (CPU existente + `gpu.ts` + `power.ts`), três pranchas em Canvas em `src/ui/` (uma por aba), conteúdo em `src/content/`. A UI troca de prancha por abas; um laço único avança os dois simuladores e recalcula a energia.

**Tech Stack:** Vite 8, TypeScript, Canvas 2D, Three.js (import dinâmico), vitest.

**Spec:** `docs/superpowers/specs/2026-12-22-pc-completo-design.md`

## Global Constraints

- `src/sim/` não importa de `src/ui/` nem toca `window`/`document`.
- Com `storage: 'nvme'`, `pipeline: false`, `scheduler: false` o motor da CPU é idêntico ao protótipo; os 39 testes atuais passam sem edição.
- Toda frase de lição que afirma um efeito numérico tem teste.
- Interface em português do Brasil; números reais citáveis.
- Paleta: papel `#EDF1F0`, folha `#FBFCFB`, nanquim `#14202B`, grafite `#55626D`, linha `#CDD6D8`, linha forte `#9EADB2`, GDDR `#C8651B`, PCIe `#4257B2`; níveis L1 `#1d9e75` L2 `#378add` L3 `#7f77dd` RAM `#ef9f27` armazenamento `#e24b4a`.
- Fonte única Archivo (Google Fonts, eixos `wdth 62..125`, `wght 400..700`), algarismos tabulares, sem rótulos em caixa alta, sem monoespaçado nos rótulos.
- `prefers-reduced-motion`: começa pausado; sem animação decorativa.
- `npm run build` e `npm test` passam ao fim de cada tarefa.

## Review Focus

1. Lição de uma aba iniciada estando em outra aba: a lição troca a aba e a prancha certa aparece (teste de navegador, Tarefa 10).
2. Fonte desarmada e depois reconfigurada: "Religar" só liga se a configuração couber; se ainda não couber, desarma de novo com a mensagem (teste `power.test.ts` "religar com a mesma sobrecarga desarma de novo", Tarefa 3; navegador, Tarefa 10).
3. GPU com VRAM maior que os assets (transbordo nunca negativo), `slotGen` maior que `pcieGen` (vale o menor), DDR conta chips de 16 bits (teste `gpu.test.ts`, Tarefa 2).
4. Peça selecionada de uma aba que deixa de existir (aba trocada, HD → NVMe): o painel não quebra (`learn.refresh`, Tarefa 7).
5. Canvas de aba escondida com largura 0: ao mostrar a aba, a prancha recalcula o tamanho (Tarefa 4; navegador, Tarefa 10).

---

### Task 1: Armazenamento no motor da CPU

**Files:**
- Create: `src/sim/storage.ts`
- Modify: `src/sim/engine.ts`, `src/sim/workloads.ts`
- Test: `src/sim/engine.test.ts` (novo `describe`, sem tocar os existentes)

**Interfaces:**
- Produces: `type StorageId = 'nvme' | 'sata' | 'hdd'`; `STORAGE: Record<StorageId, { nome: string; curto: string; ssdNs: number; seqNs: number; realNs: string; bandaMBs: number; watts: { idle: number; ativo: number } }>`; `STORAGE_IDS`; `Config.storage: StorageId` (padrão `'nvme'`); `Config.hddSeqNs: number` (padrão 1500); `Simulator.latencyOf(level: Level, addr: number): number` (usada no lugar de `latencyFor` nos acessos); `Simulator.lastStorageSeq: boolean`; `Bucket.seeks: number`; `Metrics.seeks`; carga `'arquivos'`.
- Valores: nvme ssdNs 1000; sata 2000; hdd 40000, seqNs 1500.

- [ ] **Step 1: Testes que falham** em `describe('armazenamento')`:
  - `nvme padrão: latencyFor('SSD') igual a hoje (56 + 240 + 3000)`.
  - `arquivos, 1 núcleo, RAM 1024: instr/µs nvme > sata > hdd, e nvme ≥ 3 × hdd`.
  - `carregar, 1 núcleo, RAM 1024: com HD, ≥ 80% das leituras do disco são sequenciais (seeks/acessos SSD ≤ 0,2)`.
  - `carregar, 2 núcleos, RAM 1024: HD faz mais buscas por leitura que com 1 núcleo (tarefas disputam a cabeça)`.
  - `sem HD, seeks é sempre 0`.
- [ ] **Step 2:** `npm test` → falham (`storage` não existe).
- [ ] **Step 3:** Implementar. `access()` registra a página pedida ao SSD; `latencyOf('SSD', addr)` devolve `ram + round(hddSeqNs × GHz)` se `storage === 'hdd'` e a página é a seguinte à última página lida do disco, senão `latencyFor('SSD')`. Com outro tipo, `latencyOf === latencyFor`. Carga `arquivos`: `memRatio 0.6, workingSet 3000, pattern 'rand', compute [1,2], parallel true, cold true, codeLines 10`.
- [ ] **Step 4:** `npm test` → todos passam (39 antigos + novos).
- [ ] **Step 5:** Commit.

### Task 2: Simulador da placa de vídeo

**Files:**
- Create: `src/sim/gpu.ts`, `src/sim/gpu.test.ts`

**Interfaces:**
- Produces:
  - `type MemType = 'ddr4' | 'ddr5' | 'gddr6' | 'gddr6x' | 'gddr7'`; `MEM_TYPES: Record<MemType, { nome: string; gbps: number; bitsPorChip: 16 | 32; fatorEnergia: number }>` (3,2/6,4/17/21/28 Gbps; DDR 16 bits, GDDR 32 bits).
  - `type GpuWorkloadId = 'jogo1080' | 'jogo4k' | 'llm' | 'render' | 'treino'`; `GPU_WORKLOADS: Record<GpuWorkloadId, { nome; unidade: string; unidadeCurta: string; tflop; vramGB; uploadGB; assetsGB; desc }>`.
  - `interface GpuConfig { cudaCores; clockGHz; memType; busBits; chipGB: 1 | 2; pcieGen: 3|4|5; pcieLanes: 4|8|16; slotGen: 3|4|5; workload }`; `DEFAULT_GPU: GpuConfig` = RTX 4070 (5888, 2.5, gddr6x, 192, 2, 4, 16, 4, 'jogo1080').
  - `PCIE_LANE_GBS = { 3: 0.985, 4: 1.969, 5: 3.938 }`.
  - `interface GpuDerived { sms; tflops; memGBs; chips; vramGB; pcieGenEf; pcieGBs; spillGB; tCompute; tMem; tPcie; tUnit (ms); gargalo: 'calculo' | 'memoria' | 'pcie'; occ: { sm; mem; pcie } ; porSegundo }`; `deriveGpu(c: GpuConfig): GpuDerived`.
  - `class GpuSim { config; timeMs; units; constructor(p?: Partial<GpuConfig>); configure(p); reset(); step(ms: number): void; derived(): GpuDerived; metrics(): { porSegundo; units; timeMs; derived } }`; `GPU_PRESETS: Array<{ id; nome; config: Partial<GpuConfig> }>` com RTX 4060, RTX 4070, RTX 4090, GT 1030 GDDR5 e GT 1030 DDR4. `GpuConfig.gbps?: number` sobrescreve a taxa do tipo (a GT 1030 GDDR5 usa `memType: 'gddr6', gbps: 6`, rotulada "GDDR5").
- Valores: SM = 128 cores; TFLOPS = cores × 2 × GHz / 1000; banda = bits/8 × gbps; transbordo = max(0, assets − vram); spillGB por unidade = vramGB × transbordo / assets; tUnit = max(tCompute, tMem, tPcie).

- [ ] **Step 1: Testes que falham** (`gpu.test.ts`):
  - `RTX 4070: 5888 cores → 46 SMs, 29,4 TFLOPS, 504 GB/s, 6 chips, 12 GB, PCIe 31,5 GB/s`.
  - `192 bits = 6 chips de 32 bits; 128 = 4; 384 = 12; DDR4 64 bits = 4 chips`.
  - `llm: 128 → 192 bits aumenta tokens/s em ≥ 45%; gargalo memória`.
  - `llm: dobrar CUDA cores muda tokens/s < 5%`.
  - `render: dobrar CUDA cores ganha ≥ 80%; gargalo cálculo`.
  - `GDDR6 → DDR4 no mesmo barramento: banda cai ≥ 5×` e `jogo1080 perde ≥ 50%`.
  - `jogo1080: PCIe ×16 → ×8 muda fps < 5%`; `treino: ×16 → ×8 perde ≥ 30%`.
  - `placa 4.0 ×8 em slot 3.0: banda PCIe = 7,9 GB/s (gen efetiva 3)`; `slot 5 com placa 4 → gen 4`.
  - `jogo4k: 8 GB de VRAM transborda e perde ≥ 50% contra 12 GB; 12 GB não transborda (spillGB = 0)`.
  - `transbordo nunca negativo com VRAM 24 GB`.
  - `step(1000) conta porSegundo unidades (±1)`.
- [ ] **Step 2:** `npx vitest run src/sim/gpu.test.ts` → falha.
- [ ] **Step 3:** Implementar `gpu.ts`. Calibrar as cargas para que os testes passem com números plausíveis (jogo1080 4070 entre 120 e 250 fps; llm 4070 entre 80 e 200 tokens/s).
- [ ] **Step 4:** testes passam.
- [ ] **Step 5:** Commit.

### Task 3: Energia e fonte

**Files:**
- Create: `src/sim/power.ts`, `src/sim/power.test.ts`

**Interfaces:**
- Consumes: `Simulator.metrics()` e `.config` (Task 1), `GpuSim.derived()`/`.config` (Task 2), `STORAGE[..].watts`.
- Produces: `cpuWatts(c: Config, m: Metrics): number`; `gpuWatts(c: GpuConfig, d: GpuDerived): { medio: number; pico: number }`; `PSU_SIZES = [350, 450, 550, 650, 750, 850, 1000, 1200]`; `eficiencia(carga: number): number` (0..1 de carga → 0.80 a 10%, 0.87 a 20%, 0.90 a 50%, 0.87 a 100%, interpolação linear, abaixo de 10% = 0.80); `interface PowerReport { partes: { cpu; gpu; ram; armazenamento; placa }; dc; pico; tomada; calor; carga; capacidade; conectoresGpu: string; estado: 'ok' | 'pico' | 'desarmou'; motivo: string }`; `powerReport(cpu: Simulator, gpu: GpuSim, psuW: number): PowerReport`; `class Psu { watts; desarmada: boolean; motivo; check(r: PowerReport): void; religar(r: PowerReport): boolean }`.
- Valores do spec: CPU `8 + Σ(0,6 + 9,5·a)·(f/3)·(V(f)/V(3))²`, V = 0,75 + 0,12f, a = util + 0,3·espera (média do motor); GPU `12 + 3,6·SMs·occ.sm·(f/2,5)·(V(f)/V(2,5))² + chips·(0,5 + 2·occ.mem)·fator`, V = 0,7 + 0,16f; pico = 12 + 1,5 × (medio − 12); RAM 6 W; placa 25 W; desarma se dc > capacidade ou pico > 1,25 × capacidade. Conectores: ≤ 75 W "só o slot"; ≤ 225 "1 × 8 pinos"; ≤ 375 "2 × 8 pinos"; acima "12V-2x6".

- [ ] **Step 1: Testes que falham:**
  - `CPU 4 núcleos ocupados: 3 → 5 GHz aumenta watts em > 67% (mais que o clock)`.
  - `eficiência máxima perto de 50% de carga`.
  - `tomada = dc / eficiência; calor = tomada − dc`.
  - `RTX 4090 (16384 cores, 384 bits, 24 GB) em jogo4k com fonte 450 W desarma; com 850 W não`.
  - `RTX 4060 (3072, gddr6, 128 bits, 8 GB, ×8) com 450 W não desarma`.
  - `religar com a mesma sobrecarga desarma de novo; com fonte maior religa`.
  - `HD gasta energia mesmo sem acesso (idle > 0); NVMe ocioso < HD ocioso`.
  - `conectores da 4090 = 12V-2x6; da 4060 = 1 × 8 pinos`.
- [ ] **Step 2:** falham.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** passam.
- [ ] **Step 5:** Commit.

### Task 4: Fundação visual e abas

**Files:**
- Modify: `index.html`, `src/style.css`, `src/main.ts`, `src/ui/floorplan.ts`, `src/ui/particles.ts` (só se o layout mudar caminhos), `src/ui/controls.ts`, `src/ui/metrics.ts`
- Create: `src/ui/theme.ts` (cores e fontes compartilhadas pelas pranchas: `INK, GRAPHITE, RULE, RULE_STRONG, PAPER, SHEET, COLORS, GDDR, PCIE, FONT`, `cota(ctx, x1, y1, x2, y2, texto)`, `carimbo(ctx, w, h, linhas)`), `src/ui/views.ts` (`type ViewId = 'pc' | 'cpu' | 'gpu'`; `createViews(onChange: (v: ViewId) => void): { set(v: ViewId): void; current: ViewId }`)

**Interfaces:**
- Produces: `ViewId`; prancha da CPU com bloco de armazenamento rotulado `STORAGE[c.storage].curto`; seletor `#storage` na ficha técnica da CPU; `Floorplan.resize()` chamado quando a aba fica visível.

- [ ] **Step 1:** Cabeçalho com título expandido e abas (`role="tablist"`, setas do teclado trocam), coluna de trabalho (transporte, `.sheet` com o canvas da aba, faixa de métricas da aba, ficha técnica da aba) e painel de leitura à direita; cada aba tem seu bloco `[data-view=...]`.
- [ ] **Step 2:** CSS novo pelos tokens; Archivo; ficha técnica como tabela de especificação (rótulo clicável, controle, valor na unidade real); empilha abaixo de 1100 px com a prancha logo depois das abas.
- [ ] **Step 3:** Prancha da CPU restilizada pelo `theme.ts`: cotas de latência entre armazenamento/RAM/L3/núcleo, hachura em "fora do chip", carimbo com escala e relógio, bloco de armazenamento com o tipo escolhido (no HD, desenho de prato e cabeça; a cabeça pula quando houve busca recente).
- [ ] **Step 4:** Ficha técnica da CPU inclui "Armazenamento" (NVMe/SATA/HD) que aplica `{ storage, ssdNs: STORAGE[id].ssdNs }`.
- [ ] **Step 5:** `npm run build` passa; screenshot com Edge headless em 1440 × 1000 e 1000 × 1400; conferir legibilidade (texto da prancha ≥ 11 px na largura de 1440) e corrigir.
- [ ] **Step 6:** Commit.

### Task 5: Prancha da placa de vídeo

**Files:**
- Create: `src/ui/gpufloor.ts`, `src/ui/gpucontrols.ts`
- Modify: `index.html`, `src/main.ts`, `src/ui/metrics.ts` (função `renderGpuMetrics(gpu: GpuSim)`)

**Interfaces:**
- Consumes: `GpuSim`, `deriveGpu`, `MEM_TYPES`, `GPU_WORKLOADS`, `GPU_PRESETS`, `theme.ts`.
- Produces: `class GpuFloor { constructor(canvas, gpu); layout(); resize(); draw(); hitTest(ev): string | null; hot }`; chaves `gpu`, `sm:i`, `gpu-l2`, `memctl:i`, `gddr:i`, `pcie`, `bus`, `gpu3d`; `createGpuControls(gpu, apply: (p: Partial<GpuConfig>) => void): { sync() }`.

- [ ] **Step 1:** Geometria: link PCIe à esquerda com uma linha por lane e cota "PCIe 4.0 ×16 · 31,5 GB/s"; die no centro com a grade de SMs (cada SM com 4 casas de warp acesas em verde na proporção `occ.sm`, esperando em âmbar); faixa de L2; controladores na borda; chips GDDR fora do die (metade em cima, metade embaixo), cada um ligado por uma faixa "32 bits"; cota total "6 × 32 = 192 bits · 504 GB/s".
- [ ] **Step 2:** Pacotes: na memória, por canal, com taxa proporcional a `occ.mem`; no PCIe, por lane, proporcional a `occ.pcie`; velocidade constante, cor da peça de origem. Com movimento reduzido, sem pacotes.
- [ ] **Step 3:** Ficha técnica: modelo pronto (presets), carga, CUDA cores, clock, tipo de memória, barramento, densidade do chip, PCIe geração e lanes da placa, geração do slot. Faixa de métricas: unidades/s, gargalo em palavras, TFLOPS, GB/s memória, GB/s PCIe, VRAM usada/total, watts da GPU.
- [ ] **Step 4:** build + screenshot; conferir que mudar 192 → 128 bits redesenha 4 chips e a cota.
- [ ] **Step 5:** Commit.

### Task 6: Prancha do PC inteiro e fonte

**Files:**
- Create: `src/ui/pcfloor.ts`, `src/ui/pccontrols.ts`
- Modify: `index.html`, `src/main.ts`, `src/ui/metrics.ts` (`renderPcMetrics(r: PowerReport)`)

**Interfaces:**
- Consumes: `Simulator`, `GpuSim`, `powerReport`, `Psu`, `STORAGE`, `theme.ts`.
- Produces: `class PcFloor { constructor(canvas, sim, gpu, getReport: () => PowerReport); layout(); resize(); draw(); hitTest(ev); hot }`; chaves `psu`, `board`, `socket`, `dimm`, `m2`, `chipset`, `sata`, `hdd-drive`, `sata-ssd`, `pcie16`, `gpu-card`, `link:ram|gpu|nvme|dmi|sata`, `cable:atx|eps|pcie|sata`, `psu3d`, `storage3d`, `gpu3d`; `createPcControls(psu, apply)`.

- [ ] **Step 1:** Desenho: placa-mãe, soquete com mini núcleos acesos pelo estado do motor, dois pentes, slot M.2 com o NVMe, chipset, portas SATA com SSD e HD fora da placa, slot ×16 com a placa de vídeo, fonte embaixo à esquerda com cabos tracejados (tracejado anda proporcional à corrente) e rótulos em watts. Ligações com cotas de banda (DDR5 2 × 64 bits; PCIe ×16; PCIe ×4; DMI ×8; SATA 6 Gb/s); o armazenamento ativo da simulação fica destacado.
- [ ] **Step 2:** Barra de carga da fonte com a curva de eficiência e o ponto atual; estado "desarmou" cobre a prancha com a mensagem do motivo e o botão "Religar".
- [ ] **Step 3:** O laço principal calcula `powerReport` a cada 120 ms, chama `psu.check`; desarmada → os dois simuladores param.
- [ ] **Step 4:** build + screenshot; conferir a fonte de 450 W com a RTX 4090 desarmando.
- [ ] **Step 5:** Commit.

### Task 7: Conteúdo das peças novas

**Files:**
- Modify: `src/content/components.ts`, `src/ui/learn.ts`

**Interfaces:**
- Produces: `ComponentKind` ganha `'storage-nvme' | 'storage-sata' | 'storage-hdd' | 'gpu' | 'sm' | 'gpu-l2' | 'memctl' | 'gddr' | 'membus' | 'pcie' | 'psu' | 'board' | 'chipset' | 'dimm' | 'socket' | 'cable' | 'energia'`; `learn.select(key)` aceita as chaves das Tarefas 5 e 6; `liveText` gera "na simulação agora" com números do `GpuSim` e do `PowerReport`; `stillExists` cobre as chaves novas.

- [ ] **Step 1:** Escrever os sete itens do §7 para cada peça nova, com números reais (RTX 4060/4070/4090, GT 1030, PCIe 3/4/5, 990 Pro, HD 7200 rpm, 80 Plus).
- [ ] **Step 2:** `liveText` para cada chave nova; botões "ver em 3D" para placa de vídeo, armazenamento e fonte.
- [ ] **Step 3:** build; clicar em cada peça das três pranchas e conferir os sete itens.
- [ ] **Step 4:** Commit.

### Task 8: Lições novas

**Files:**
- Modify: `src/content/lessons.ts`, `src/ui/learn.ts`, `src/sim/gpu.test.ts`, `src/sim/power.test.ts`, `src/sim/engine.test.ts`

**Interfaces:**
- Produces: `LessonStep` ganha `gpu?: Partial<GpuConfig>`, `psu?: number`; `Lesson` ganha `view: ViewId` (as nove atuais = `'cpu'`) e `grupo: string`; `LearnDeps` ganha `setView(v: ViewId)`, `applyGpu(p)`, `setPsu(w)`.

- [ ] **Step 1:** As sete lições do spec, cada passo com texto conferido; lista agrupada por grupo.
- [ ] **Step 2:** Para cada afirmação numérica, um teste com o nome da lição (ex.: `lição "192 bits": passo 2 sobe ≥ 45%`).
- [ ] **Step 3:** `npm test` passa.
- [ ] **Step 4:** Commit.

### Task 9: Inspetores 3D novos

**Files:**
- Create: `src/ui/three/modal.ts` (o modal genérico extraído de `inspector3d.ts`), `src/ui/three/dimm.ts`, `src/ui/three/cpu.ts`, `src/ui/three/gpu.ts`, `src/ui/three/storage.ts`, `src/ui/three/psu.ts`, `src/content/gpu3d.ts`, `src/content/storage3d.ts`, `src/content/psu3d.ts`
- Modify: `src/ui/inspector3d.ts` (vira só o registro `SPECS` + `openInspector`), `src/main.ts`

**Interfaces:**
- Produces: `type InspectorKind = 'ram' | 'cpu' | 'gpu' | 'storage' | 'psu'`; `openInspector(ctx: { sim: Simulator; gpu: GpuSim; report: () => PowerReport }, kind)`; `Built` ganha `update?(dt: number): void` (animações próprias: pratos do HD girando, braço buscando, ventoinhas).

- [ ] **Step 1:** Extrair o modal sem mudar comportamento; RAM e CPU continuam iguais.
- [ ] **Step 2:** Placa de vídeo: PCB, die com grade de SMs, chips GDDR em volta (quantidade = chips do config), VRM, conector de borda com contatos de ×16 (só metade com cobre se a placa for ×8), conector de energia, cooler translúcido com ventoinhas girando, saídas de vídeo.
- [ ] **Step 3:** Armazenamento conforme o tipo ativo: HD (pratos girando, braço que busca, motor, controladora), SSD SATA 2,5" (carcaça translúcida, controladora, NAND, conector SATA), NVMe M.2 2280 (controladora, NAND, DRAM, chave M).
- [ ] **Step 4:** Fonte: caixa translúcida, ventoinha, filtro EMI, ponte retificadora, PFC, capacitor primário, transformador, dissipadores, painel modular e cabos.
- [ ] **Step 5:** Textos das partes (o que é, para que serve, número real).
- [ ] **Step 6:** build; abrir cada inspetor e conferir sem erros no console (inclusive o `t = 1` e o `dt` negativo).
- [ ] **Step 7:** Commit.

### Task 10: Documentação, verificação no navegador e entrega

**Files:**
- Modify: `BRIEF.md` (§5 visual, §9 itens 4 e 6 agora feitos em parte, telas novas), `CLAUDE.md` (estrutura, número de testes, telas), `README.md`

- [ ] **Step 1:** Script Playwright na pasta temporária contra `npm run dev`, com o Edge instalado: abre em < 2 s; clica cada bloco das três pranchas e confere os sete itens; percorre todas as lições (inclusive começando de outra aba); troca níveis 1–5; mede fps com 4 núcleos + SMT a 1000 ciclos/quadro (≥ 55); atalhos; empilhamento abaixo de 1100 px; abre os cinco inspetores 3D; desarma e religa a fonte; zero erros no console.
- [ ] **Step 2:** Corrigir o que falhar.
- [ ] **Step 3:** Atualizar documentação; `npm test` e `npm run build` passam.
- [ ] **Step 4:** Commit, push do branch e pull request.
