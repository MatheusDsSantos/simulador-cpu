# Simulador — Planta da CPU

Simulador visual e didático de CPU e hierarquia de memória, em português do Brasil. O documento de referência é `BRIEF.md`; este arquivo é o resumo operacional para quem for mexer no código.

## Stack e comandos

Vite + TypeScript + Canvas 2D, sem framework de UI. Three.js só nos inspetores 3D, carregado por import dinâmico.

```
npm install
npm run dev      # servidor de desenvolvimento em http://localhost:5173
npm test         # 39 testes do motor (vitest)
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
src/sim/        motor: engine.ts, workloads.ts, engine.test.ts
src/ui/         floorplan.ts (planta em Canvas), particles.ts, controls.ts,
                metrics.ts, learn.ts, compare.ts, inspector3d.ts
src/content/    components.ts (textos das peças), ram3d.ts e cpu3d.ts
                (partes dos modelos 3D), lessons.ts (as nove lições)
src/main.ts     liga motor, planta, controles, métricas, painel e comparação
prototipo/      protótipo original em HTML/JS puro — referência, não editar
```

## Modelo de simulação, em uma tela

Ciclo a ciclo. Cada núcleo tem uma ou duas threads de hardware (SMT) e uma única unidade de execução, que atende uma thread pronta por ciclo em rodízio. Cada thread executa um fluxo infinito de instruções geradas pela carga: cálculo (ocupa a ALU por N ciclos) ou leitura (procura o dado em L1, L2, L3, RAM, SSD).

As caches contam em ciclos e escalam com o clock; a RAM e o SSD contam em nanossegundos e não escalam. É isso que faz mais clock render pouco em carga presa na memória, e é o coração didático do simulador.

Níveis de detalhe: 1 núcleo e RAM · 2 mais as caches · 3 mais vários núcleos e SMT · 4 mais o pipeline de cinco estágios, registradores e L1 de instruções · 5 mais o escalonador do sistema operacional.

## Visual

- Paleta e tipografia do protótipo (§5 do brief). Só a planta e a faixa de métricas têm moldura; o resto se separa por espaço em branco e uma linha fina. Um fundo único agrupa o que está dentro do chip.
- Movimento só onde carrega significado: as partículas, os números das métricas caminhando até o valor real, as barras de ocupação suavizadas, a entrada da planta depois de mudar o layout. Tudo respeita `prefers-reduced-motion`.
- Rótulos da lateral são curtos; o contexto vem do título do grupo, e a coluna da direita mostra o valor na unidade real.
- Os inspetores 3D vivem em modais, fora da planta. A planta continua sendo geometria desenhada, nunca imagem.

## Armadilhas já pagas

- `CatmullRomCurve3.getPointAt(t)` do Three.js lança exceção na borda `t = 1`: a busca binária do comprimento de arco para no último índice e lê um segmento que não existe. Os pulsos param em `0.999`.
- O timestamp do primeiro `requestAnimationFrame` pode ser anterior ao `performance.now()` lido ao montar a cena, o que dá um intervalo de tempo negativo, joga o parâmetro da curva para fora e cai no mesmo erro. Sempre limite o intervalo a zero ou mais.
- `Simulator.metrics()` ganhou campos que o protótipo não tem (`l1iHitRate`, `switches`). O teste de paridade usa `toMatchObject`, não `toEqual`.
- O painel "Peça selecionada" pode estar apontando para uma peça que sumiu (menos núcleos, SMT desligado, nível abaixo de 4). `learn.refresh()` checa isso antes de redesenhar.

## Testes de navegador

Os testes de interface não moram no repositório: são scripts Playwright criados na pasta temporária da sessão, apontando para o Edge já instalado. Rodam contra `npm run dev`. Se precisar recriá-los, o que eles cobrem é: abrir em menos de dois segundos, clicar em cada bloco e conferir os sete itens do painel, percorrer as lições conferindo que os números batem com o texto, trocar os cinco níveis, medir os quadros por segundo com quatro núcleos e SMT, os atalhos de teclado, o empilhamento abaixo de 1100 px e os dois inspetores 3D.
