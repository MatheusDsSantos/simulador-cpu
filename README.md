# Planta da CPU

Um simulador visual, em português, que abre num computador em 3D sobre a mesa: clique no gabinete, ele se abre, e cada peça explica o que faz em poucas palavras. Para os números, a visualização técnica mostra o computador visto de cima, em três pranchas: o PC inteiro (placa-mãe, fonte, placa de vídeo e discos, com os cabos de energia), o processador e a memória (disco, RAM, cache L3 e, para cada núcleo, suas caches L2 e L1 e suas threads de hardware) e a placa de vídeo por dentro. Os dados são partículas que viajam pelos fios, e quanto mais longe fica o bloco, mais devagar a partícula anda. Você muda o hardware e a carga de trabalho e vê o efeito na hora; clica em qualquer peça e lê o que ela é, o que está acontecendo nela agora e o que vale experimentar.

Não é um jogo. Não tem pontuação, fases nem orçamento. É um laboratório que ensina sozinho.

## O que dá para fazer

**Explorar em 3D.** A porta de entrada, feita para mostrar a alguém. Uma mesa com monitor, teclado e o gabinete de lateral de vidro. Clique no gabinete: o vidro desliza e a câmera entra. Clique numa peça (placa-mãe, processador debaixo do cooler, RAM, placa de vídeo, fonte, SSD NVMe, SSD SATA, HD, ventoinhas, cabos ou o monitor) e um cartão diz o que ela é, um exemplo do dia a dia e o que ela está fazendo agora na simulação. Do cartão dá para trocar a placa de vídeo, a fonte, o clock, o disco e o que aparece no monitor, abrir a peça por dentro em 3D ou ir direto para a prancha técnica dela. A cena é viva, mas calma: as ventoinhas giram conforme os watts, um brilho corre nos cabos na velocidade da corrente e o monitor mostra o jogo no fps que a placa calcula (no máximo os 60 do monitor), a IA escrevendo no ritmo dos tokens ou a imagem renderizando amostra a amostra. Se a fonte não aguenta, tudo apaga e o monitor fica sem sinal.

**Três pranchas, na visualização técnica.** A do PC inteiro mostra a placa-mãe de cima, com a fonte alimentando cada peça por cabos que andam na proporção dos watts, a curva de eficiência da fonte e a proteção que desliga tudo quando você pede mais do que ela aguenta. A do processador é a planta clássica, com o disco escolhível entre SSD NVMe, SSD SATA e HD (com o braço buscando o setor). A da placa de vídeo desenha os SMs, a cache L2, um fio por bit do barramento de memória (192 bits são 6 chips de 32), os chips de VRAM e as lanes do PCIe, e calcula quadros por segundo, tokens por segundo ou lotes de treino a partir de quem limita: o cálculo, a memória ou o PCIe.

**Cinco níveis de detalhe.** Comece no 1, com só o núcleo e a RAM, e vá abrindo: as caches, vários núcleos e SMT, o pipeline de cinco estágios com registradores e cache de instruções, e o escalonador do sistema operacional com threads de software numa fila.

**Dezesseis lições guiadas, numa tela própria.** Cada uma abre a prancha certa da visualização técnica, configura o simulador e diz o que observar, com números que a simulação confirma. As nove do processador ensinam por que ele passa a maior parte do tempo esperando, por que a ordem de acesso aos dados muda tudo, quando mais clock ajuda, quando mais núcleos ajudam, o que o SMT faz, o que acontece quando a RAM acaba, como uma instrução atravessa o pipeline, por que o código também precisa caber na cache, e como dezesseis threads rodam em quatro núcleos. As sete novas tratam de HD, SSD SATA e NVMe; CUDA cores e clock; o que significa "192 bits"; GDDR contra DDR; PCIe ×8 contra ×16; o que acontece quando a VRAM acaba; e se a fonte aguenta.

**Painel por peça.** Clique num bloco da planta e receba o que é, o que está acontecendo nele neste instante, uma analogia, os números reais de um processador de verdade, o que experimentar e o erro comum que a peça desfaz.

**Cinco inspetores 3D.** O selo "3D" na RAM abre um pente de memória que gira, com os chips, os contatos dourados, as trilhas e suas serpentinas, o chip de identificação e o gerenciador de energia. O selo no núcleo abre o processador com a tampa translúcida, mostrando o die, os núcleos, a cache L3 com seu anel, o controlador de memória, o substrato e os contatos. A placa de vídeo aparece com o número de chips de VRAM da configuração atual, os contatos do PCIe só até a largura em uso e as ventoinhas girando com os watts. O disco aparece como HD (o braço salta a cada busca de verdade), SSD SATA ou NVMe, conforme a escolha. A fonte abre mostrando o caminho da energia da tomada até os cabos. Cada parte é clicável e explicada, com o texto ao vivo atualizado pela simulação.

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
npm test         # 115 testes (motores, navegação e textos do tour 3D)
npm run build    # checa os tipos e gera o site estático em dist/
npm run preview  # serve o dist/ já construído, para conferir antes de publicar
```

O `dist/` é um site estático comum: dá para hospedar em qualquer lugar que sirva arquivos, inclusive GitHub Pages.

### Se você só quer ver funcionando

A pasta `prototipo/` tem a versão original em HTML e JavaScript puros. Dê dois cliques em `prototipo/index.html` e pronto: não precisa de Node, de instalação nem de servidor. É menos completa que a versão principal, mas roda em qualquer navegador.

## Como o simulador funciona por dentro

A simulação anda ciclo a ciclo. Cada núcleo tem uma ou duas threads de hardware e uma única unidade de execução, que atende uma thread pronta por ciclo. Cada thread executa um fluxo infinito de instruções: ou uma conta, que ocupa a unidade de execução por alguns ciclos, ou uma leitura, que procura o dado na L1, depois na L2, na L3, na RAM e por fim no SSD.

O detalhe que faz o simulador ensinar: as caches ficam dentro do chip e contam o tempo em ciclos, então aceleram junto com o clock. A RAM e o SSD ficam fora e contam em nanossegundos, então não aceleram. Subir o clock aproxima o núcleo das caches e afasta ele da memória. É por isso que gigahertz a mais rende pouco num programa preso na memória, e o simulador deixa isso visível em vez de só afirmar.

A placa de vídeo tem um modelo à parte, que não anda ciclo a ciclo: o tempo de cada quadro é o maior entre calcular nos SMs, ler a VRAM e receber dados pelo PCIe (o modelo do telhado, ou roofline). O que não cabe na VRAM vira tráfego no PCIe. A energia segue P ∝ f·V² para o processador e a ocupação para a placa de vídeo; a fonte tem a curva de eficiência 80 Plus Gold e desliga se a carga contínua passar da capacidade ou o pico passar de 1,25 vez.

### Limitações conhecidas

São escolhas de escopo, não defeitos, e a interface avisa sobre elas. A execução é em ordem e uma instrução por vez, sem sobreposição de falhas de cache; um núcleo real executa fora de ordem e mantém dezenas de falhas em voo. O pipeline tem cinco estágios, como nos livros, contra catorze a vinte de um núcleo atual. No processador só existe latência, não largura de banda, e não há coerência de cache entre núcleos; banda existe na placa de vídeo. O modelo da placa de vídeo é de vazão, sem ordem de execução, sem a cache L2 afetando a banda e sem trocas de contexto. O HD só distingue a próxima página em sequência (sem busca) de qualquer outra (busca inteira). As capacidades, a latência do SSD e a fatia de tempo do escalonador estão em escala reduzida para a animação caber na tela; os números reais aparecem no painel de cada peça.

## Estrutura do código

```
src/sim/        os motores, em TypeScript puro, sem DOM e testáveis em Node:
                processador (engine), discos (storage), placa de vídeo (gpu)
                e energia (power)
src/ui/         os três modos (explorar, técnica, lições), as três pranchas em
                Canvas, as partículas, os controles, as métricas, o painel de
                aprendizado, a comparação e o desenho da tela do monitor
src/ui/three/   a cena do tour (mesa, monitor, gabinete), os modelos 3D e o
                modal dos inspetores
src/content/    os textos didáticos das peças, das partes 3D e as lições
prototipo/      o protótipo original, que continua rodando sozinho
BRIEF.md        a especificação completa do projeto
CLAUDE.md       o resumo operacional para quem for mexer no código
```

O Three.js chega por import dinâmico logo depois que a página abre (o palco mostra "montando o computador" enquanto isso), então a primeira tela continua leve. Sem WebGL, o simulador abre direto na visualização técnica.

## Licença

Sem licença definida. Se for usar em aula ou em cima disso, combine com o autor.
