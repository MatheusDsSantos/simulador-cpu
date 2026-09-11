# Planta da CPU

Um simulador visual, em português, que mostra o computador visto de cima: SSD, RAM, cache L3 e, para cada núcleo, suas caches L2 e L1 e suas threads de hardware. Os dados são partículas que viajam pelos fios, e quanto mais longe fica o bloco, mais devagar a partícula anda. Você muda o hardware e a carga de trabalho e vê o efeito na hora; clica em qualquer peça e lê o que ela é, o que está acontecendo nela agora e o que vale experimentar.

Não é um jogo. Não tem pontuação, fases nem orçamento. É um laboratório que ensina sozinho.

## O que dá para fazer

**Cinco níveis de detalhe.** Comece no 1, com só o núcleo e a RAM, e vá abrindo: as caches, vários núcleos e SMT, o pipeline de cinco estágios com registradores e cache de instruções, e o escalonador do sistema operacional com threads de software numa fila.

**Nove lições guiadas.** Cada uma configura o simulador, fixa o nível e diz o que observar. Elas ensinam por que o processador passa a maior parte do tempo esperando, por que a ordem de acesso aos dados muda tudo, quando mais clock ajuda, quando mais núcleos ajudam, o que o SMT faz, o que acontece quando a RAM acaba, como uma instrução atravessa o pipeline, por que o código também precisa caber na cache, e como dezesseis threads rodam em quatro núcleos.

**Painel por peça.** Clique num bloco da planta e receba o que é, o que está acontecendo nele neste instante, uma analogia, os números reais de um processador de verdade, o que experimentar e o erro comum que a peça desfaz.

**Dois inspetores 3D.** O selo "3D" na RAM abre um pente de memória que gira, com os chips, os contatos dourados, as trilhas e suas serpentinas, o chip de identificação e o gerenciador de energia. O selo no núcleo abre o processador com a tampa translúcida, mostrando o die, os núcleos, a cache L3 com seu anel, o controlador de memória, o substrato e os contatos. Cada parte é clicável e explicada.

**Comparação lado a lado.** Congele o hardware atual, mude o que quiser e compare os dois com a mesma carga e a mesma semente.

## Como rodar em outra máquina

### O que instalar

| O quê | Versão | Para quê |
|---|---|---|
| Node.js | 22 LTS ou mais nova | rodar o servidor de desenvolvimento, os testes e o build |
| npm | vem junto com o Node | instalar as dependências |
| Git | qualquer versão recente | clonar o repositório |
| Um navegador atual | Chrome, Edge, Firefox ou Safari | abrir o simulador; os inspetores 3D precisam de WebGL 2 |

Não precisa de mais nada. Sem Python, sem compilador C++, sem banco de dados, sem conta em serviço nenhum.

O Node 18 não serve: o Vite 8 exige Node 20.19 ou mais nova, e o recomendado é a versão 22 de suporte longo.

### Instalando o Node

No Windows, pelo terminal:

```powershell
winget install OpenJS.NodeJS.LTS
```

No macOS, com Homebrew:

```bash
brew install node
```

No Linux com apt:

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
```

Feche e reabra o terminal, e confira:

```bash
node --version   # precisa mostrar v22 ou maior
npm --version
```

### Rodando o projeto

```bash
git clone <url-do-repositorio>
cd simulador-cpu
npm install
npm run dev
```

Abra o endereço que aparecer no terminal, normalmente `http://localhost:5173`.

### Os outros comandos

```bash
npm test         # 39 testes do motor de simulação
npm run build    # checa os tipos e gera o site estático em dist/
npm run preview  # serve o dist/ já construído, para conferir antes de publicar
```

O `dist/` é um site estático comum: dá para hospedar em qualquer lugar que sirva arquivos, inclusive GitHub Pages.

### Se você só quer ver funcionando

A pasta `prototipo/` tem a versão original em HTML e JavaScript puros. Dê dois cliques em `prototipo/index.html` e pronto: não precisa de Node, de instalação nem de servidor. É menos completa que a versão principal, mas roda em qualquer navegador.

## Como o simulador funciona por dentro

A simulação anda ciclo a ciclo. Cada núcleo tem uma ou duas threads de hardware e uma única unidade de execução, que atende uma thread pronta por ciclo. Cada thread executa um fluxo infinito de instruções: ou uma conta, que ocupa a unidade de execução por alguns ciclos, ou uma leitura, que procura o dado na L1, depois na L2, na L3, na RAM e por fim no SSD.

O detalhe que faz o simulador ensinar: as caches ficam dentro do chip e contam o tempo em ciclos, então aceleram junto com o clock. A RAM e o SSD ficam fora e contam em nanossegundos, então não aceleram. Subir o clock aproxima o núcleo das caches e afasta ele da memória. É por isso que gigahertz a mais rende pouco num programa preso na memória, e o simulador deixa isso visível em vez de só afirmar.

### Limitações conhecidas

São escolhas de escopo, não defeitos, e a interface avisa sobre elas. A execução é em ordem e uma instrução por vez, sem sobreposição de falhas de cache; um núcleo real executa fora de ordem e mantém dezenas de falhas em voo. O pipeline tem cinco estágios, como nos livros, contra catorze a vinte de um núcleo atual. Só existe latência, não largura de banda, e não há coerência de cache entre núcleos. As capacidades, a latência do SSD e a fatia de tempo do escalonador estão em escala reduzida para a animação caber na tela; os números reais aparecem no painel de cada peça.

## Estrutura do código

```
src/sim/        o motor, em TypeScript puro, sem DOM e testável em Node
src/ui/         a planta em Canvas, as partículas, os controles, as métricas,
                o painel de aprendizado, a comparação e os inspetores 3D
src/content/    os textos didáticos das peças e as lições
prototipo/      o protótipo original, que continua rodando sozinho
BRIEF.md        a especificação completa do projeto
CLAUDE.md       o resumo operacional para quem for mexer no código
```

O Three.js só é baixado quando alguém abre um inspetor 3D, então a página inicial continua leve.

## Licença

Sem licença definida. Se for usar em aula ou em cima disso, combine com o autor.
