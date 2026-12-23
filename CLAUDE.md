# Simulador — Planta da CPU

Simulador visual e didático de CPU e hierarquia de memória, em português do Brasil. O documento de referência é `BRIEF.md`; este arquivo é o resumo operacional para quem for mexer no código.

## Stack e comandos

Vite + TypeScript + Canvas 2D, sem framework de UI. Three.js só nos inspetores 3D, carregado por import dinâmico.

```
npm install
npm run dev      # servidor de desenvolvimento em http://localhost:5173
npm test         # 115 testes: motores, navegação e textos do tour (vitest)
npm run build    # tsc --noEmit + build de produção em dist/
npm run preview  # serve o dist/ já construído
```

Requer Node 22 LTS ou mais novo (o Vite 8 não roda em Node 18). Ver `README.md` para a instalação completa.

## Regras que não se negociam

- `src/sim/` é o motor: TypeScript puro, sem DOM. **Nunca importa nada de `src/ui/` nem toca `window`/`document`.** Tem que rodar em Node.
- O comportamento de referência é o protótipo em `prototipo/`; o brief manda quando os dois divergirem. Não mude as regras do modelo (§4 do brief) sem perguntar.
- Com `pipeline` e `scheduler` desligados (o padrão), o motor é idêntico ao protótipo, e `engine.test.ts` verifica essa paridade rodando os dois em paralelo por 60 mil ciclos. As extensões do §9 do brief entram como opções ligadas pelos níveis de detalhe 4 e 5, nunca mudando o caminho padrão.
- `src/sim/engine.test.ts` codifica os efeitos didáticos do §12 do brief. Se um teste quebrar, uma lição deixou de funcionar; conserte o motor, não o teste.
- Conteúdo novo (peça ou lição) segue os sete itens do §7 do brief e é conferido contra os números reais da simulação. Um "veja o hit rate subir" que não sobe destrói a confiança.

## Estrutura

```
src/sim/        engine.ts (CPU, ciclo a ciclo), storage.ts (NVMe, SATA, HD),
                gpu.ts (vazão da placa de vídeo, em ms), power.ts (watts,
                fonte, cabos), workloads.ts, e os testes *.test.ts
src/ui/         modes.ts (explorar · técnica · lições), explore.ts (cartão e
                navegação do tour), tourstate.ts (mesa → gabinete → peça, puro),
                screen.ts (o que o monitor mostra), views.ts (as três pranchas
                dentro da técnica), theme.ts (tokens da prancha),
                pcfloor.ts + pccontrols.ts (PC inteiro), floorplan.ts +
                controls.ts (processador), gpufloor.ts + gpucontrols.ts
                (placa de vídeo), particles.ts, metrics.ts, learn.ts,
                compare.ts, inspector3d.ts (escolhe o modelo 3D)
src/ui/three/   tour.ts (cena do modo Explorar: câmera, vidro, destaque,
                ventoinhas, cabos, monitor), case.ts (gabinete e peças por
                fora), modal.ts (inspetores), common.ts e um arquivo por modelo
                de dentro: dimm, cpu, gpu, storage, psu
src/content/    tour.ts (cartões curtos do 3D, com a linha "agora" testada),
                components.ts (textos das peças), ram3d, cpu3d, gpu3d,
                storage3d, psu3d (partes 3D), lessons.ts (dezesseis lições)
src/main.ts     liga motores, pranchas, controles, métricas, painel,
                energia e comparação
prototipo/      protótipo original em HTML/JS puro — referência, não editar
```

Especificação das pranchas do PC e da placa de vídeo:
`docs/superpowers/specs/2026-12-22-pc-completo-design.md`. Do modo Explorar:
`docs/superpowers/specs/2026-12-23-explorar-3d-design.md`.

## Modelo de simulação, em uma tela

Ciclo a ciclo. Cada núcleo tem uma ou duas threads de hardware (SMT) e uma única unidade de execução, que atende uma thread pronta por ciclo em rodízio. Cada thread executa um fluxo infinito de instruções geradas pela carga: cálculo (ocupa a ALU por N ciclos) ou leitura (procura o dado em L1, L2, L3, RAM, SSD).

As caches contam em ciclos e escalam com o clock; a RAM e o SSD contam em nanossegundos e não escalam. É isso que faz mais clock render pouco em carga presa na memória, e é o coração didático do simulador.

O armazenamento (`storage.ts`) entra no motor da CPU como o último nível: NVMe e SATA têm latência fixa; o HD paga uma busca inteira para qualquer página que não seja a seguinte.

A placa de vídeo (`gpu.ts`) é outro modelo, de vazão: o tempo por quadro, token ou lote é o maior entre cálculo, VRAM e PCIe; o que transborda da VRAM passa pelo PCIe. Ela avança por milissegundos, independente do motor da CPU. `power.ts` junta as duas: P ∝ f·V² na CPU, ocupação na GPU, curva 80 Plus Gold e proteção da fonte (contínua acima da capacidade ou pico acima de 1,25×). Com a fonte desligada, as duas simulações param.

Níveis de detalhe: 1 núcleo e RAM · 2 mais as caches · 3 mais vários núcleos e SMT · 4 mais o pipeline de cinco estágios, registradores e L1 de instruções · 5 mais o escalonador do sistema operacional.

## Visual

- Paleta e tipografia do protótipo (§5 do brief). Só a planta e a faixa de métricas têm moldura; o resto se separa por espaço em branco e uma linha fina. Um fundo único agrupa o que está dentro do chip.
- Movimento só onde carrega significado: as partículas, os números das métricas caminhando até o valor real, as barras de ocupação suavizadas, a entrada da planta depois de mudar o layout. Tudo respeita `prefers-reduced-motion`.
- Rótulos da lateral são curtos; o contexto vem do título do grupo, e a coluna da direita mostra o valor na unidade real.
- Três modos no topo. **Explorar em 3D** abre primeiro: a mesa, o gabinete que se abre e um cartão curto por peça, sem números soltos na cena (números só no cartão). **Visualização técnica** tem as três pranchas (PC inteiro, processador e memória, placa de vídeo), com cotas e carimbo. **Lições** é uma tela própria; começar uma lição leva à técnica, com os passos na lateral. Tokens em `theme.ts`; fonte única Archivo.
- No 3D o computador está sempre ligado e a placa de vídeo anda em tempo real; o Pausar, a câmera lenta e os atalhos de teclado são da visualização técnica.
- Os inspetores 3D vivem em modais, fora da planta. A planta continua sendo geometria desenhada, nunca imagem.

## Armadilhas já pagas

- `CatmullRomCurve3.getPointAt(t)` do Three.js lança exceção na borda `t = 1`: a busca binária do comprimento de arco para no último índice e lê um segmento que não existe. Os pulsos param em `0.999`.
- O timestamp do primeiro `requestAnimationFrame` pode ser anterior ao `performance.now()` lido ao montar a cena, o que dá um intervalo de tempo negativo, joga o parâmetro da curva para fora e cai no mesmo erro. Sempre limite o intervalo a zero ou mais.
- `Simulator.metrics()` ganhou campos que o protótipo não tem (`l1iHitRate`, `switches`). O teste de paridade usa `toMatchObject`, não `toEqual`.
- O painel "Peça selecionada" pode estar apontando para uma peça que sumiu (menos núcleos, SMT desligado, nível abaixo de 4). `learn.refresh()` checa isso antes de redesenhar.

- A janela das métricas da CPU é de uns 20 mil ciclos, mas uma busca do HD dura uns 120 mil. Afirmações sobre o HD (lição, painel) usam totais desde o início, não a janela.
- O picking dos modelos 3D é recursivo e sobe até o primeiro pai com `userData.part`; um material compartilhado entre partes faz uma seleção acender a outra (o cubo da ventoinha já teve esse bug).
- Ids de elementos repetidos entre as pranchas quebram em silêncio: o controle preenche o primeiro que achar. Já aconteceu com `g-mem`; o cartão de métrica virou `g-band`.
- Trocar `transparent` de um material do Three.js em tempo de execução exige `needsUpdate = true` (o shader muda); sem isso o cooler não fica translúcido.
- O tour não desenha enquanto um inspetor está aberto por cima, nem fora do modo Explorar: são dois contextos WebGL.
- Lições de outras pranchas só aplicam a configuração da CPU se ela mudou; reaplicar zera as métricas e a lição da fonte desarmava pelo pico em vez da média.

## Testes de navegador

Os testes de interface não moram no repositório: são scripts Playwright criados na pasta temporária da sessão, apontando para o Edge já instalado. Rodam contra `npm run dev`. Se precisar recriá-los, o que eles cobrem é: abrir em menos de dois segundos, clicar em cada bloco e conferir os sete itens do painel, percorrer as lições conferindo que os números batem com o texto, trocar os cinco níveis, medir os quadros por segundo com quatro núcleos e SMT, os atalhos de teclado, o empilhamento abaixo de 1100 px, as três pranchas (clique em cada peça, fonte desarmando e religando), os inspetores 3D e o tour (cada peça em foco, cartão → inspetor, cartão → técnica, Esc, fps na mesa e aberto, 1000 e 700 px). Os scripts começam clicando em `#mode-tecnica`; o tour é guiado por `window.__tour.dispatch`, que só existe no servidor de desenvolvimento.
