/* components.ts — textos didáticos. Cada componente clicável tem uma entrada aqui.
   Campos (BRIEF §7): titulo, oQueE (2–4 frases), analogia, numerosReais, experimente (lista), erroComum.
   A parte "na simulação agora" é gerada ao vivo pela UI a partir do estado do motor (ui/learn.ts). */

export type ComponentKind =
  | 'ssd' | 'ram' | 'l3' | 'l2' | 'l1' | 'core' | 'thread'
  | 'clock' | 'prefetch' | 'bus' | 'carga'
  // nível de detalhe 4 e 5 (BRIEF §9)
  | 'stage' | 'regs' | 'l1i' | 'sched' | 'task';

export interface ComponentText {
  titulo: string;
  oQueE: string;
  analogia: string;
  numerosReais: string;
  experimente: string[];
  erroComum: string;
}

export const CONTENT: Record<ComponentKind, ComponentText> = {
  ssd: {
    titulo: 'SSD (armazenamento)',
    oQueE: 'É onde os programas e arquivos ficam guardados quando o computador está desligado. O processador nunca lê direto do SSD: o sistema operacional copia o que é necessário para a RAM, e só então o núcleo consegue usar. Por isso "abrir um programa" demora: é o tempo de mover dados do SSD para a RAM.',
    analogia: 'O depósito do outro lado da cidade. Tem tudo, mas cada viagem até lá custa caro, então você traz caixas inteiras de uma vez.',
    numerosReais: 'Capacidade: 256 GB a vários TB. Latência de um SSD NVMe: 20 a 100 microssegundos (20.000 a 100.000 ns), ou seja, dezenas de milhares de ciclos de CPU. Um HD mecânico é 100 vezes pior. A simulação usa 1.000 ns para a animação não ficar inassistível.',
    experimente: [
      'Escolha a carga "Programa maior que a RAM" e veja as partículas vermelhas: cada uma é o núcleo parado esperando o disco.',
      'Aumente a RAM até os dados caberem e veja o SSD sumir da hierarquia.',
    ],
    erroComum: 'Achar que um SSD rápido deixa o computador rápido em tudo. Ele acelera abrir programas e arquivos; depois disso, quem manda é RAM e cache.',
  },
  ram: {
    titulo: 'Memória RAM',
    oQueE: 'A memória de trabalho. Tudo que está rodando agora (o sistema, o navegador, o jogo) vive aqui enquanto executa. É grande e barata comparada à cache, mas fica fora do chip do processador, a alguns centímetros de distância, e essa distância custa tempo. Quando você desliga o computador, ela apaga.',
    analogia: 'O estoque nos fundos da loja. Cabe muita coisa, mas cada vez que o vendedor precisa buscar algo lá ele some do balcão por um bom tempo.',
    numerosReais: 'Capacidade típica: 8 a 64 GB. Latência: 60 a 100 ns, o que a 3 GHz dá 180 a 300 ciclos. Nesses ciclos um núcleo moderno executaria centenas de instruções, e é por isso que a cache existe. A largura de banda (quantos bytes por segundo) é alta; o problema é a latência (quanto demora a primeira resposta).',
    experimente: [
      'Carga "Acesso aleatório": quase tudo vem da RAM. Veja o medidor de "esperando memória" perto de 100%.',
      'Aumente o clock de 3 para 5 GHz nessa carga e compare o ganho com a carga "Cálculo pesado". A RAM não fica mais rápida quando o clock sobe.',
      'Reduza a latência da RAM de 80 para 40 ns (memória mais rápida) e compare o efeito com dobrar o clock.',
    ],
    erroComum: 'Achar que mais GB de RAM deixa tudo mais rápido. Mais RAM só ajuda quando os dados não estavam cabendo (aí evita o SSD). Se já cabia, mais RAM não muda nada.',
  },
  l3: {
    titulo: 'Cache L3 (compartilhada)',
    oQueE: 'A maior e mais lenta das caches, mas ainda dezenas de vezes mais rápida que a RAM. Fica dentro do chip e é compartilhada por todos os núcleos: se o núcleo 0 trouxe um dado da RAM, o núcleo 1 pode aproveitá-lo daqui sem repetir a viagem. É também onde os núcleos "se veem": dados que dois núcleos compartilham passam por aqui.',
    analogia: 'A geladeira da cozinha. Todos os cozinheiros usam a mesma; o que um trouxe do estoque, o outro encontra aqui.',
    numerosReais: 'Tamanho: 8 a 96 MB nos processadores de desktop atuais. Latência: 30 a 50 ciclos. Nesta simulação uma "linha" tem 64 bytes (como na vida real), mas as capacidades estão em escala reduzida para as animações fazerem sentido.',
    experimente: [
      'Carga "Acesso aleatório" com L3 = 64 linhas: tudo vai para a RAM. Aumente para 1024 e veja a cor das partículas mudar de laranja para roxo.',
      'Com 4 núcleos rodando "Muitas tarefas pequenas", repare quantos acessos são atendidos aqui em vez da RAM.',
    ],
    erroComum: 'Confundir tamanho de cache com velocidade. Uma cache maior tem mais acertos, mas cada acesso a ela é um pouco mais lento; é por isso que existem três níveis e não um só gigante.',
  },
  l2: {
    titulo: 'Cache L2 (privada do núcleo)',
    oQueE: 'O meio-termo: maior que a L1, mais rápida que a L3, e exclusiva de cada núcleo. Quando um dado sai da L1 por falta de espaço, ele normalmente ainda está aqui, então o próximo acesso custa uns 12 ciclos em vez de 200.',
    analogia: 'A prateleira atrás do cozinheiro. Precisa se virar para pegar, mas não sai do lugar.',
    numerosReais: 'Tamanho: 256 KB a 2 MB por núcleo. Latência: 10 a 15 ciclos. Nos processadores atuais a L2 é onde muita coisa "cabe" quando o programa é bem escrito.',
    experimente: [
      'Ligue o SMT na carga "Loop sobre um array" e veja as duas threads disputando a mesma L1 e L2: o hit rate da L1 cai e a L2 passa a atender.',
      'Aumente a L2 de 32 para 256 linhas na carga "Muitas tarefas pequenas" e compare o hit rate.',
    ],
    erroComum: 'Achar que a cache é "memória que o programador controla". O hardware decide sozinho o que fica e o que sai; o programador só influencia pela forma como acessa os dados.',
  },
  l1: {
    titulo: 'Cache L1 (a mais próxima)',
    oQueE: 'A menor e mais rápida memória do computador, colada na unidade de execução. Quando o dado está aqui, o núcleo praticamente não para: o pipeline continua fluindo. Todo processador real tem duas L1 por núcleo: uma para dados e uma para instruções (esta simulação mostra só a de dados).',
    analogia: 'O que está na mão do cozinheiro. Cabe pouquíssimo, mas não custa nada pegar.',
    numerosReais: 'Tamanho: 32 a 64 KB por núcleo (512 a 1024 linhas de 64 bytes). Latência: 4 a 5 ciclos. Ela é pequena de propósito: quanto maior, mais lenta, e a L1 precisa acompanhar o clock.',
    experimente: [
      'Carga "Cálculo pesado": quase tudo é acerto na L1. É o melhor caso possível.',
      'Desligue o prefetcher na carga "Loop sobre um array": o hit rate da L1 vai de ~100% para ~0% e o núcleo passa a viver esperando a RAM. Religue e observe.',
      'Ligue o SMT: duas threads dividindo a mesma L1 pequena atrapalham uma à outra.',
    ],
    erroComum: 'Achar que 4 ciclos é "quase nada". É 4 vezes mais que um registrador, e por isso o compilador tenta manter as variáveis mais usadas em registradores.',
  },
  core: {
    titulo: 'Núcleo (core)',
    oQueE: 'A parte que realmente executa instruções: busca a instrução, decodifica, faz a conta na ALU e guarda o resultado. Cada núcleo trabalha de forma independente dos outros; dois núcleos são duas coisas acontecendo ao mesmo tempo de verdade. O ciclo de vida de qualquer instrução é: buscar, decodificar, executar, (acessar memória), escrever o resultado.',
    analogia: 'O cozinheiro. Só ele cozinha. Se o ingrediente não está na mão dele, ele fica parado esperando alguém trazer.',
    numerosReais: 'Desktops: 4 a 16 núcleos. Servidores: 32 a 128. Cada núcleo tem sua L1 e L2 próprias e divide a L3 com os outros. A frequência (clock) de 3 a 5 GHz significa 3 a 5 bilhões de ciclos por segundo.',
    experimente: [
      'Carga "Tarefa única (serial)" com 4 núcleos: três ficam ociosos o tempo inteiro. Mais núcleos só ajudam se o trabalho puder ser dividido.',
      'Carga "Muitas tarefas pequenas": de 1 para 4 núcleos o desempenho quase quadruplica.',
      'Compare a cor das faixas de estado: verde é executando, laranja é esperando memória, cinza é sem trabalho.',
    ],
    erroComum: 'Achar que um processador de 8 núcleos roda um programa 8 vezes mais rápido. Só se o programa foi escrito para usar 8 threads, e mesmo assim a parte que não dá para dividir limita o ganho (lei de Amdahl).',
  },
  thread: {
    titulo: 'Threads de hardware (SMT)',
    oQueE: 'Cada faixa dentro do núcleo é uma thread de hardware: um conjunto extra de registradores e contador de programa que permite ao núcleo segurar duas sequências de instruções ao mesmo tempo. As duas dividem a mesma unidade de execução e as mesmas caches. Quando uma para esperando a memória, a outra usa a ALU que ficaria ociosa. A Intel chama isso de Hyper-Threading; a AMD, de SMT. Para o sistema operacional, cada thread de hardware parece uma "CPU" separada.',
    analogia: 'O cozinheiro com dois pedidos na bancada. Enquanto espera a água de um ferver, corta os legumes do outro. Mas ele continua sendo um cozinheiro só.',
    numerosReais: 'Ganho típico do SMT em processadores reais: 10% a 30%, nunca 100%. Em cargas que só fazem conta o ganho é perto de zero. Neste simulador o ganho pode passar de 40% em cargas presas na memória, porque o núcleo modelado não esconde nenhuma espera sozinho (um núcleo real, com execução fora de ordem, esconde parte delas).',
    experimente: [
      'Carga "Muitas tarefas pequenas", 2 núcleos: ligue o SMT e compare instruções/µs. O ganho vem das esperas de memória que a segunda thread preenche.',
      'Carga "Cálculo pesado": ligue o SMT. O ganho quase some, porque não há espera para preencher.',
      'Carga "Loop sobre um array": o SMT pode até piorar, porque as duas threads disputam a mesma L1 minúscula.',
    ],
    erroComum: 'Contar threads de hardware como núcleos. "8 núcleos / 16 threads" continua tendo 8 unidades de execução.',
  },
  clock: {
    titulo: 'Clock (frequência)',
    oQueE: 'O ritmo do processador: quantos ciclos acontecem por segundo. Um clock de 3 GHz dá 3 bilhões de ciclos por segundo, e cada instrução simples gasta um ou poucos ciclos. Só que o clock manda apenas dentro do chip: as caches ficam mais rápidas em tempo real quando o clock sobe, mas a RAM e o SSD, que ficam fora, continuam demorando os mesmos nanossegundos. Em ciclos, eles ficam mais longe.',
    analogia: 'O cozinheiro trabalhando mais rápido. Ajuda em tudo que ele faz com as mãos; não ajuda em nada no tempo que o ingrediente leva para chegar do estoque.',
    numerosReais: 'De 1 a 2 GHz (economia) até 5 a 6 GHz (turbo). Subir o clock aumenta o consumo e o calor mais que proporcionalmente, por isso os fabricantes pararam de subir e passaram a adicionar núcleos.',
    experimente: [
      'Carga "Cálculo pesado": vá de 3 para 5 GHz. Instruções/µs sobem quase 67%.',
      'Carga "Acesso aleatório": mesma mudança. O ganho é bem menor e "esperando memória" continua perto de 100%.',
      'Repare no painel de latências: a RAM em ciclos aumenta quando o clock sobe, mas em nanossegundos fica igual.',
    ],
    erroComum: 'Comparar processadores só pelo GHz. Um núcleo a 3 GHz que faz 4 instruções por ciclo é mais rápido que um a 4 GHz que faz 2.',
  },
  prefetch: {
    titulo: 'Prefetcher',
    oQueE: 'Um circuito que observa o padrão de acessos e tenta adivinhar o próximo dado antes de o programa pedir. Se o programa está lendo os endereços 100, 101, 102, o prefetcher já busca 103, 104, 105 para a cache. Quando acerta, o núcleo nunca espera; quando o acesso é aleatório, ele erra e ainda ocupa espaço na cache com dados inúteis.',
    analogia: 'O ajudante que vê o cozinheiro pegando cebola, alho e já traz o tomate sem ninguém pedir.',
    numerosReais: 'Processadores atuais têm vários prefetchers (de linha seguinte, de passo constante, de padrões mais complexos). É um dos motivos de percorrer um vetor em ordem ser dezenas de vezes mais rápido que pular por ele.',
    experimente: [
      'Carga "Loop sobre um array": desligue e ligue o prefetcher. É a maior diferença que este simulador consegue mostrar.',
      'Carga "Acesso aleatório": o prefetcher não ajuda, e pode até atrapalhar um pouco.',
    ],
    erroComum: 'Achar que a ordem em que o programa acessa os dados não importa para o hardware. Importa mais do que quase qualquer outra coisa.',
  },
  bus: {
    titulo: 'Barramentos e controlador de memória',
    oQueE: 'As linhas entre os blocos representam os caminhos por onde os dados viajam: dentro do chip, entre os níveis de cache; fora dele, o controlador de memória conversa com os pentes de RAM e o SSD é acessado pela interface PCIe/NVMe. Cada um tem sua largura (quantos bytes por ciclo) e sua latência. Um dado que vem do SSD percorre todos os níveis até chegar ao núcleo, e vai ficando uma cópia em cada um.',
    analogia: 'Os corredores entre o balcão, a prateleira, a geladeira e o estoque. Quanto mais longe, mais tempo andando.',
    numerosReais: 'RAM DDR5: cerca de 50 a 80 GB/s. PCIe 4.0 x4 (SSD NVMe): cerca de 7 GB/s. Cache L1: centenas de GB/s por núcleo. A cópia em cada nível é o que faz o segundo acesso ao mesmo dado ser rápido.',
    experimente: [
      'Pause a simulação e clique em "1 ciclo" várias vezes para ver uma partícula andar de nível em nível.',
      'Repare que uma partícula vinda da RAM passa pela L3, L2 e L1 antes de chegar: ela deixa cópia em todas.',
    ],
    erroComum: 'Achar que "largura de banda" e "latência" são a mesma coisa. Um caminhão tem largura de banda enorme e latência péssima; a fibra óptica tem os dois bons.',
  },
  carga: {
    titulo: 'Carga de trabalho',
    oQueE: 'O programa que está rodando. Cada carga tem um padrão de acesso à memória diferente, e é esse padrão que decide qual peça do hardware importa. Não existe "hardware melhor" em abstrato: existe hardware melhor para uma carga.',
    analogia: 'O cardápio do dia. Um dia de sopa usa a cozinha de um jeito; um dia de sushi, de outro.',
    numerosReais: 'Programas reais misturam fases: um jogo tem trechos de cálculo (física), de memória aleatória (IA, colisões) e de carregamento (disco). Por isso um bom processador precisa equilibrar tudo.',
    experimente: [
      'Escolha uma carga e tente descobrir qual controle de hardware mais melhora instruções/µs. A resposta muda a cada carga.',
    ],
    erroComum: 'Testar hardware com uma carga só e generalizar.',
  },
  stage: {
    titulo: 'Pipeline: o ciclo de uma instrução',
    oQueE: 'Toda instrução passa por cinco etapas: buscar (ler a instrução da memória), decodificar (entender o que ela pede), executar (fazer a conta na ALU), memória (ler ou escrever um dado, se a instrução precisar) e escrever (guardar o resultado num registrador). O pipeline é a linha de montagem: enquanto uma instrução executa, a seguinte já está sendo decodificada e a próxima, buscada. Quando o estágio de memória espera um dado que não estava na cache, ele trava, e tudo atrás dele para: é a "bolha".',
    analogia: 'A linha de montagem da cozinha: um lava, um corta, um cozinha, um empratada. Se o que cozinha fica esperando um ingrediente do estoque, quem corta e quem lava também param, com a bancada cheia.',
    numerosReais: 'Um núcleo moderno tem de 14 a 20 estágios, não 5, e mantém dezenas de instruções em voo ao mesmo tempo (execução fora de ordem). O pipeline de 5 estágios é o modelo clássico dos livros (MIPS) e é exatamente o que aparece aqui. Um miss na RAM custa ~300 ciclos: 300 instruções que poderiam ter terminado.',
    experimente: [
      'Carga "Cálculo pesado": os cinco estágios ficam verdes quase o tempo todo. Pause e avance 1 ciclo por vez para ver uma instrução andar de estágio em estágio.',
      'Carga "Acesso aleatório": o estágio "memória" fica laranja por centenas de ciclos, e os três estágios atrás dele ficam parados com instrução dentro. Essa é a bolha.',
      'Ligue o SMT: as duas threads têm pipelines próprios, mas só uma avança em "executar" por ciclo. Quando uma trava na memória, a outra usa a ALU.',
    ],
    erroComum: 'Achar que "um ciclo" é "uma instrução". Uma instrução leva pelo menos 5 ciclos para atravessar o pipeline; o que o pipeline garante é terminar até uma por ciclo quando nada trava.',
  },
  regs: {
    titulo: 'Registradores',
    oQueE: 'Os poucos slots de memória que ficam dentro da própria unidade de execução. Toda conta lê e escreve registradores; eles são a única memória que a ALU acessa sem esperar (latência 0). O estágio "escrever" do pipeline grava o resultado aqui. Um "load" copia um dado da memória para um registrador; um "store" faz o caminho inverso.',
    analogia: 'As mãos do cozinheiro. Só cabem duas coisas, mas é o único lugar de onde ele consegue trabalhar diretamente.',
    numerosReais: 'x86-64 tem 16 registradores inteiros de uso geral (mais 16 a 32 vetoriais); ARM tem 31. Internamente o núcleo tem centenas de registradores físicos para renomear os visíveis. Latência: 0 ciclos (o dado já está na ALU). Por isso o compilador tenta manter as variáveis mais usadas em registradores e não na memória.',
    experimente: [
      'Repare que um registrador acende (fica verde) toda vez que uma instrução termina em "escrever".',
      'Carga "Cálculo pesado": os registradores piscam sem parar. Carga "Acesso aleatório": passam centenas de ciclos apagados, esperando o dado da RAM chegar.',
    ],
    erroComum: 'Confundir registrador com cache. A cache guarda cópias da memória e é gerida pelo hardware; os registradores são nomeados pelo programa (pelo compilador) e não têm endereço.',
  },
  l1i: {
    titulo: 'Cache L1 de instruções (L1i)',
    oQueE: 'O código do programa também mora na memória e também precisa ser buscado. Cada núcleo tem uma L1 só para instruções, colada no estágio "buscar": se a próxima instrução está aqui, a busca leva um ciclo; se não está, o estágio "buscar" trava enquanto a instrução vem da L2, da L3 ou da RAM, e o pipeline fica sem o que fazer. Programas com laços pequenos vivem na L1i; programas com código enorme (frameworks, interpretadores) sofrem aqui.',
    analogia: 'A receita presa na parede na frente do cozinheiro. Se o passo seguinte está nela, ele nem para; se precisa ir ao livro na prateleira, a linha toda espera.',
    numerosReais: 'Tamanho: 32 KB por núcleo (512 linhas), igual à L1 de dados. Latência: 4 a 5 ciclos, escondida pelo pipeline quando acerta. Servidores com código gigante chegam a perder 10% a 20% do tempo em misses de instrução; é por isso que existem otimizações como "profile-guided optimization" e reordenação de funções.',
    experimente: [
      'Carga "Muitas tarefas pequenas" tem 40 linhas de código: com L1i de 4 ou 8 linhas, veja as partículas chegando no estágio "buscar" e o hit rate da L1i baixo. Suba a L1i para 64 e o problema some.',
      'Carga "Cálculo pesado" tem 6 linhas de código: cabe em qualquer L1i.',
    ],
    erroComum: 'Achar que "cache" é só para dados. Se o código não cabe na cache, o processador para antes mesmo de saber o que fazer.',
  },
  sched: {
    titulo: 'Escalonador do sistema operacional',
    oQueE: 'Seu computador roda centenas de threads de software, mas tem só umas poucas threads de hardware. O sistema operacional resolve isso com o escalonador: cada thread de software ganha uma fatia de tempo (quantum) numa thread de hardware; quando a fatia acaba, ela vai para o fim da fila e a próxima entra. A troca de contexto salva os registradores de uma e carrega os da outra, e a tarefa nova não encontra nada seu nas caches: cada troca custa misses.',
    analogia: 'Um cozinheiro atendendo oito mesas em rodízio: alguns minutos em cada uma. Funciona, mas a cada troca ele precisa reler o pedido e buscar os ingredientes de novo.',
    numerosReais: 'Quantum típico do Linux: 1 a 6 ms, ou seja, milhões de ciclos (aqui está em escala reduzida para as trocas serem visíveis). Uma troca de contexto custa de 1 a 5 µs diretos, mais o custo indireto de esfriar as caches, que costuma ser maior. Um desktop ocioso tem de 1.000 a 3.000 threads vivas, quase todas dormindo.',
    experimente: [
      'Carga "Muitas tarefas pequenas", 2 núcleos, 8 threads de software: todas avançam (veja o contador de cada uma na fila), mas instruções/µs não sobem em relação a 2 threads: o hardware já estava cheio.',
      'Reduza o quantum de 2000 para 200 ciclos: as trocas por janela disparam e o hit rate da L1 cai.',
      'Carga "Tarefa única (serial)": só existe uma thread de software, e nenhum escalonador cria trabalho do nada.',
    ],
    erroComum: 'Achar que "16 threads" no gerenciador de tarefas são 16 coisas acontecendo ao mesmo tempo. Ao mesmo tempo só acontecem tantas quantas forem as threads de hardware; o resto é rodízio rápido.',
  },
  task: {
    titulo: 'Thread de software',
    oQueE: 'Uma sequência de instruções de um programa, com seu próprio contador de programa e seus próprios registradores salvos. É o que o sistema operacional escalona. Quando está numa thread de hardware, executa; quando não está, espera na fila com seu estado guardado na memória. Um navegador aberto tem dezenas delas: uma por aba, mais rede, disco, interface.',
    analogia: 'Um pedido de uma mesa. Pode estar sendo preparado agora ou esperando na fila; o pedido em si não muda, só quem está cuidando dele.',
    numerosReais: 'Criar uma thread custa dezenas de µs e uns 8 MB de pilha reservada (Linux). Programas de servidor usam pools de threads (por exemplo, 2 por núcleo) justamente para não pagar trocas de contexto demais.',
    experimente: [
      'Acompanhe o contador de instruções de uma thread na fila: ele só avança quando ela está verde (numa thread de hardware).',
      'Compare 2 e 8 threads de software em 2 núcleos: o total de instruções por µs é o mesmo; cada thread individual anda 4× mais devagar.',
    ],
    erroComum: 'Achar que criar mais threads deixa o programa mais rápido. Só até o número de threads de hardware; depois disso é só rodízio, com custo.',
  },
};
