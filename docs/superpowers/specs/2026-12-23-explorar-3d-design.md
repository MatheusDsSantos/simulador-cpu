# Explorar em 3D: o computador antes da planta

## Intenção

O simulador está bom, mas abre direto na planta do processador, a tela mais densa. Para apresentar a
alguém leigo, isso cansa: há muita informação por segundo e nenhuma introdução. O dono quer mostrar
primeiro o computador como ele é — monitor e gabinete em 3D —, abrir o gabinete com um clique, clicar
em cada peça e ler o que ela é em poucas palavras. A planta técnica (as três pranchas de hoje) vira
uma opção, "Visualização técnica", para quem quer os números. As lições saem da lateral e ganham um
lugar próprio.

## Objetivos

- Abrir no 3D: uma mesa com monitor e gabinete, uma frase e "clique no gabinete".
- Clicar no gabinete: a lateral de vidro sai, a câmera entra, cada peça mostra o nome ao passar o mouse.
- Clicar numa peça: a câmera vai até ela e abre um cartão com o que ela é (2–3 frases), um exemplo do
  dia a dia e uma linha "agora" com o que a simulação está fazendo. Botões: "Ver por dentro em 3D" (o
  inspetor de hoje) e "Visualização técnica" (a prancha daquela peça, já selecionada).
- Voltar recua um passo (peça → gabinete → mesa); Esc também.
- O 3D é vivo, mas calmo: as ventoinhas giram conforme os watts, o monitor mostra o que o PC está
  fazendo (o jogo no fps calculado, limitado aos 60 Hz do monitor; a IA escrevendo tokens; a cena
  renderizando), um brilho discreto corre nos cabos de energia. Nenhum número solto na cena; números só
  no cartão.
- Três modos no topo: Explorar em 3D · Visualização técnica · Lições. As três pranchas ficam dentro da
  visualização técnica.
- Lições numa tela própria. Começar uma lição leva à visualização técnica, com os passos na lateral.

## Não objetivos

- Não muda nenhum motor (`src/sim`), nenhuma lição, nenhuma prancha.
- Não é um configurador de PC: não se troca peça arrastando no 3D.

## Anti-objetivos

- Uma cena 3D cheia de rótulos e números — exatamente o cansaço que motivou o pedido.
- Abertura lenta: a página continua abrindo em menos de dois segundos; o 3D mostra "montando o
  computador" enquanto o Three.js chega.

## Restrições

- Modelos em escala real (1 unidade = 1 cm), reaproveitando `three/dimm`, `cpu`, `gpu`, `storage`,
  `psu`. O Three.js continua carregado por import dinâmico.
- Sem WebGL, abre na visualização técnica com um aviso.
- Respeita `prefers-reduced-motion`: sem voo de câmera (corte seco), sem giro automático.
- Os textos do cartão seguem o espírito do §7 do brief, em versão curta; a linha "agora" vem dos
  números reais da simulação e é testada.

## Abordagens

1. **Vivo, mas calmo (escolhida pelo dono).** A cena mostra a simulação por sinais físicos (ventoinha,
   monitor, cabos), sem números.
2. Só exploração, cena parada: mais limpa, mas vira catálogo.
3. Cena com os números da prancha flutuando: recusada, repete o problema.

## O que fica para quem constrói

Forma do gabinete e da mesa, cores (dentro da paleta da prancha), enquadramentos de câmera, o desenho do
que aparece na tela do monitor, o texto curto de cada peça.
