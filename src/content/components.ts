/* components.ts — textos didáticos. Cada componente clicável tem uma entrada aqui.
   Campos (BRIEF §7): titulo, oQueE (2–4 frases), analogia, numerosReais, experimente (lista), erroComum.
   A parte "na simulação agora" é gerada ao vivo pela UI a partir do estado do motor (ui/learn.ts). */

export type ComponentKind =
  | 'ssd' | 'ram' | 'l3' | 'l2' | 'l1' | 'core' | 'thread'
  | 'clock' | 'prefetch' | 'bus' | 'carga'
  // nível de detalhe 4 e 5 (BRIEF §9)
  | 'stage' | 'regs' | 'l1i' | 'sched' | 'task'
  // armazenamento (prancha 2 e 1)
  | 'storage-nvme' | 'storage-sata' | 'storage-hdd'
  // placa de vídeo (prancha 3)
  | 'gpu' | 'sm' | 'gpu-l2' | 'memctl' | 'gddr' | 'membus' | 'pcie' | 'gpucarga' | 'gpuclock'
  // PC inteiro e energia (prancha 1)
  | 'psu' | 'board' | 'chipset' | 'dimm' | 'socket' | 'cable' | 'energia';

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
  'storage-nvme': {
    titulo: 'SSD NVMe (no slot M.2)',
    oQueE: 'Um SSD que conversa com o processador pelo PCIe, a mesma estrada da placa de vídeo, usando quatro lanes. Não tem peça nenhuma se mexendo: os dados ficam em chips de memória flash (NAND), e um controlador lê vários chips ao mesmo tempo. O protocolo NVMe foi desenhado para flash: aceita milhares de pedidos na fila ao mesmo tempo, em vez de um de cada vez.',
    analogia: 'Um depósito com dezenas de balcões abertos ao mesmo tempo e uma estrada própria até a cozinha.',
    numerosReais: 'Samsung 990 Pro (PCIe 4.0 ×4): até 7.450 MB/s de leitura e cerca de 1,4 milhão de leituras aleatórias de 4 KB por segundo. Latência de uma leitura: 20 a 100 µs. PCIe 4.0 ×4 dá no máximo uns 7,9 GB/s; um NVMe PCIe 5.0 chega a 12 a 14 GB/s. A simulação usa 1.000 ns por leitura para a animação continuar assistível.',
    experimente: [
      'Na prancha 2, carga "Abrir muitos arquivos pequenos": com o NVMe, as instruções por µs ficam várias vezes acima do SSD SATA.',
      'Troque para o HD na prancha 1 e volte para cá: as partículas vermelhas ficam paradas no caminho por muito mais tempo.',
    ],
    erroComum: 'Achar que NVMe e M.2 são a mesma coisa. M.2 é o formato do encaixe; existe SSD M.2 que fala SATA (e é tão lento quanto um SATA comum). NVMe é o protocolo que usa o PCIe.',
  },
  'storage-sata': {
    titulo: 'SSD SATA (2,5 polegadas)',
    oQueE: 'O mesmo tipo de memória flash do NVMe, mas ligado por SATA, uma interface criada para HDs. O cabo SATA vai até o chipset, não direto ao processador, e o protocolo antigo (AHCI) aceita uma fila só, de 32 pedidos. Mesmo sem peças móveis, ele fica preso no teto da interface: 6 Gb/s.',
    analogia: 'O mesmo depósito moderno, mas com um único portão estreito e uma estrada que passa pelo centro da cidade (o chipset).',
    numerosReais: 'SATA III: 6 Gb/s no fio. Com a codificação 8b/10b sobram 600 MB/s, e os SSDs reais ficam em 530 a 560 MB/s. Leituras aleatórias de 4 KB: perto de 100 mil por segundo. Latência típica: 50 a 100 µs. A simulação usa 2.000 ns por leitura.',
    experimente: [
      'Carga "Abrir muitos arquivos pequenos": compare SATA com NVMe. O SATA perde porque cada leitura pequena paga mais caro, não por falta de "GB/s".',
      'Carga "Carregar um arquivo grande": a diferença existe, mas é menor que a dos arquivos pequenos.',
    ],
    erroComum: 'Achar que um SSD SATA é "lento". Comparado a um HD, ele é dezenas de vezes mais rápido em leitura aleatória. Para um PC de escritório, a diferença para o NVMe quase não aparece.',
  },
  'storage-hdd': {
    titulo: 'HD (disco rígido)',
    oQueE: 'Pratos magnéticos girando e um braço com a cabeça de leitura que voa a nanômetros da superfície. Para ler um dado, o braço precisa ir até a trilha certa (busca) e esperar o setor passar embaixo dele (meia volta, em média). Depois de posicionado, ler os setores seguintes é rápido: é por isso que o HD vai bem em arquivos grandes e muito mal em arquivos pequenos espalhados.',
    analogia: 'Uma vitrola: trocar de faixa exige levantar o braço e esperar o disco girar até o começo dela; ouvir a faixa inteira é contínuo.',
    numerosReais: 'HD de 7.200 rpm: uma volta leva 8,3 ms, então meia volta são 4,2 ms. A busca média leva de 8 a 9 ms. Somando, cada leitura fora de sequência custa de 4 a 10 ms, e isso dá de 80 a 200 leituras aleatórias por segundo. Em leitura sequencial, de 150 a 250 MB/s. A simulação cobra 40.000 ns por busca e 2.500 ns pela próxima página da sequência.',
    experimente: [
      'Carga "Abrir muitos arquivos pequenos" com o HD: o processador praticamente para. Repare o braço do HD na prancha 1 ficando vermelho a cada busca.',
      'Carga "Carregar um arquivo grande" com 1 núcleo: quase toda leitura é a página seguinte, sem busca. Agora use 2 núcleos: os dois disputam o braço e quase toda leitura vira busca.',
    ],
    erroComum: 'Comparar HD e SSD só pelos MB/s da caixa. Em leitura sequencial o HD perde "só" de 3 a 30 vezes; em leitura aleatória, perde mil vezes. É isso que faz um PC com HD demorar para ligar.',
  },
  gpu: {
    titulo: 'Placa de vídeo (GPU)',
    oQueE: 'Um segundo computador dentro do PC, especializado em fazer a mesma conta em milhares de dados ao mesmo tempo. Tem o seu chip (a GPU), a sua memória (VRAM) e a sua alimentação, e conversa com o processador pelo PCIe. Cada quadro de um jogo, ou cada token de uma IA, depende de três coisas ao mesmo tempo: calcular, ler a VRAM e receber dados pelo PCIe. A mais lenta das três decide.',
    analogia: 'Uma fábrica com milhares de operários fazendo a mesma tarefa simples, abastecida por um armazém próprio ao lado (a VRAM) e por uma estrada que vem da cidade (o PCIe).',
    numerosReais: 'RTX 4060: 3.072 CUDA cores, 8 GB em 128 bits, 272 GB/s, 115 W. RTX 4070: 5.888 cores, 12 GB em 192 bits, 504 GB/s, 200 W. RTX 4090: 16.384 cores, 24 GB em 384 bits, 1.008 GB/s, 450 W. Na simulação, a 4070 faz 196 quadros por segundo no jogo em 1080p.',
    experimente: [
      'Na ficha técnica, alterne os modelos prontos e veja o gargalo mudar de nome: a 4090 em 1080p fica presa na memória, a 4060 em 4K fica presa no PCIe.',
      'Escolha a carga "IA respondendo (LLM)": em todas as RTX, o gargalo é a memória, e mais CUDA cores não mudam os tokens por segundo. Na GT 1030, o modelo nem cabe nos 2 GB, e o gargalo vira o PCIe.',
    ],
    erroComum: 'Escolher placa de vídeo só pela quantidade de VRAM. Uma placa com 16 GB num barramento estreito pode ser mais lenta que outra com 12 GB num barramento largo.',
  },
  sm: {
    titulo: 'SM (multiprocessador de streaming)',
    oQueE: 'O bloco de construção da GPU. Cada SM da geração Ada (RTX 40) tem 128 CUDA cores divididos em quatro grupos de 32. Um grupo executa uma warp: 32 threads fazendo exatamente a mesma instrução, cada uma no seu dado. Quando uma warp espera dado da memória, o SM passa para outra warp pronta no ciclo seguinte. É o mesmo truque do SMT do processador, levado ao extremo.',
    analogia: 'Uma bancada com quatro equipes de 32 operários. Cada equipe recebe uma ordem por vez, e todos da equipe fazem a mesma coisa. Se uma equipe está esperando material, outra trabalha.',
    numerosReais: 'RTX 4060: 24 SMs. RTX 4070: 46 SMs. RTX 4090: 128 SMs. Cada SM tem 128 KB de L1/memória compartilhada, 4 tensor cores e 1 RT core. "CUDA cores" é só SMs × 128: 46 × 128 = 5.888.',
    experimente: [
      'Na RTX 4070 em 1080p, caia de 5.888 para 3.072 CUDA cores: o fps vai de 196 para 102.',
      'Agora suba para 7.680: o fps vai só a 229, porque a memória virou o gargalo e os SMs passam a esperar (as warps ficam âmbar).',
    ],
    erroComum: 'Comparar CUDA cores com núcleos de CPU. Um núcleo de CPU executa um programa inteiro sozinho; um CUDA core é uma via de uma conta, que só anda junto com as outras 31 da warp.',
  },
  'gpu-l2': {
    titulo: 'Cache L2 da GPU',
    oQueE: 'Uma cache compartilhada por todos os SMs, entre eles e a VRAM. Tudo o que sai da memória passa por ela, e o que vários SMs leem (uma textura, um peso da rede neural) pode ser atendido aqui sem nova viagem até os chips. A geração RTX 40 aumentou muito a L2, justamente para economizar barramento.',
    analogia: 'O almoxarifado no meio da fábrica: o que todas as bancadas usam fica ali, perto, em vez de ir buscar no armazém lá fora.',
    numerosReais: 'RTX 3070: 4 MB de L2. RTX 4060: 24 MB. RTX 4070: 36 MB. RTX 4090: 72 MB. Foi a L2 grande que permitiu à Nvidia usar barramentos mais estreitos (128 bits na 4060) sem perder tanto desempenho.',
    experimente: [
      'Esta simulação não modela a L2 à parte: o tráfego de cada carga (GB lidos por quadro) já é o que sobra depois dela. Repare na prancha que todo pacote laranja passa pela L2 antes de chegar a um SM.',
    ],
    erroComum: 'Achar que barramento mais estreito é sempre pior. Com uma L2 grande, parte das leituras nunca chega ao barramento; por isso a 4060 com 128 bits supera placas antigas com 256 bits.',
  },
  memctl: {
    titulo: 'Controlador de memória',
    oQueE: 'Cada chip de VRAM tem o seu controlador na borda da GPU, ligado a ele por 32 fios de dados (16 no caso de DDR). É ele que transforma "preciso deste endereço" em comandos para o chip. Mais controladores significam mais chips lidos em paralelo, e por isso o número de bits do barramento vem da conta controladores × 32.',
    analogia: 'Cada doca de carga da fábrica atende um caminhão só. Mais docas, mais caminhões descarregando ao mesmo tempo.',
    numerosReais: 'RTX 4070: 6 controladores de 32 bits = 192 bits. RTX 4090: 12 × 32 = 384. RTX 4060: 4 × 32 = 128. O número de controladores é decidido quando o chip é projetado, e não muda: por isso a 4060 Ti de 16 GB continua com 128 bits (usa chips de 4 GB, ou dois chips por controlador).',
    experimente: [
      'Mude o barramento de 192 para 128 bits: dois controladores e dois chips somem da prancha.',
      'Troque GDDR6X por DDR5 mantendo 192 bits: o número de chips dobra para 12, porque cada chip DDR tem só 16 bits.',
    ],
    erroComum: 'Achar que dá para "adicionar memória" a uma placa de vídeo. Os chips são soldados e cada um está amarrado a um controlador do chip.',
  },
  gddr: {
    titulo: 'Chip de VRAM (GDDR)',
    oQueE: 'A memória da placa de vídeo. GDDR é uma versão da DDR feita para vazão: cada fio carrega muito mais bits por segundo, cada chip tem 32 bits de largura (DDR tem 8 ou 16) e os chips ficam soldados a poucos centímetros da GPU, com trilhas curtas. Em troca, gasta mais energia, custa mais por GB e não pode ser trocada. A RAM do PC (DDR) faz o caminho inverso: mais capacidade, mais barata e em pentes.',
    analogia: 'A DDR é um armazém enorme na periferia; a GDDR é um armazém menor colado na fábrica, com dez portas largas.',
    numerosReais: 'DDR5-6400: 6,4 Gbps por fio. GDDR6: 14 a 20 Gbps. GDDR6X (RTX 4070 e 4090): 21 Gbps. GDDR7 (RTX 50): 28 a 32 Gbps. Cada chip GDDR6X de 32 bits entrega 21 × 32 ÷ 8 = 84 GB/s; um pente de DDR5-6400, com 64 bits, entrega 51 GB/s.',
    experimente: [
      'Na RTX 4070, troque GDDR6X por DDR5: o jogo em 1080p cai de 196 para cerca de 70 fps. É o que acontece com as placas baratas que usam DDR.',
      'Compare os dois modelos prontos da GT 1030: a mesma GPU, uma com GDDR5 (48 GB/s) e outra com DDR4 (17 GB/s).',
    ],
    erroComum: 'Achar que "GDDR6" é a sexta geração da DDR e mais nova que a DDR5. São famílias diferentes: GDDR6 é derivada da DDR4, otimizada para outra coisa.',
  },
  membus: {
    titulo: 'Barramento de memória ("192 bits")',
    oQueE: 'A soma dos fios de dados entre a GPU e todos os chips de VRAM. "192 bits" quer dizer 192 fios, cada um mandando um bit por vez, ao mesmo tempo. A banda de memória sai de uma conta simples: bits do barramento ÷ 8 (para virar bytes) × Gbps por fio. A prancha desenha um fio por bit, então dá para contar.',
    analogia: 'Uma rodovia: o número de bits é o número de faixas, os Gbps são a velocidade de cada carro. Banda é carros por segundo.',
    numerosReais: 'RTX 4070: 192 ÷ 8 × 21 = 504 GB/s. RTX 4060: 128 ÷ 8 × 17 = 272 GB/s. RTX 4090: 384 ÷ 8 × 21 = 1.008 GB/s. Para comparar, a RAM do PC com dois pentes DDR5-6000 dá 96 GB/s.',
    experimente: [
      'RTX 4070 em 1080p: de 192 para 128 bits, o fps cai de 196 para 153 e a memória vira o gargalo. A VRAM também cai de 12 para 8 GB, porque são dois chips a menos.',
      'Carga "IA respondendo (LLM)": de 192 para 256 bits, os tokens por segundo sobem de 129 para 172. Na IA, banda é quase tudo.',
    ],
    erroComum: 'Ler "128 bits" como capacidade. É a largura da estrada, não o tamanho do armazém: a capacidade vem de quantos GB cada chip tem.',
  },
  pcie: {
    titulo: 'PCI Express (PCIe)',
    oQueE: 'A estrada entre o processador e a placa de vídeo (e o NVMe). É feita de lanes: cada lane é um par de fios para ir e outro para voltar. Uma placa ×16 usa 16 lanes; uma ×8 usa 8, e tem a metade da banda. Cada geração dobra a velocidade de cada lane. A ligação funciona na menor geração entre a placa e o slot da placa-mãe.',
    analogia: 'A estrada entre a cidade e a fábrica. Enquanto a fábrica tem tudo no armazém dela (a VRAM), a estrada quase não é usada; quando falta espaço e é preciso buscar na cidade, a estrada vira o problema.',
    numerosReais: 'Por lane, em cada sentido: PCIe 3.0 0,985 GB/s, 4.0 1,97 GB/s, 5.0 3,94 GB/s. Então PCIe 4.0 ×16 = 31,5 GB/s, e 4.0 ×8 = 15,8 GB/s. A RTX 4060 usa só 8 lanes; numa placa-mãe PCIe 3.0, ela fica com 7,9 GB/s.',
    experimente: [
      'RTX 4060 no jogo em 4K (as texturas não cabem nos 8 GB): 12,5 fps. Ponha o slot em PCIe 3.0: 6,3 fps. Mude as lanes para ×16: 25 fps.',
      'A mesma 4060 no jogo em 1080p (tudo cabe na VRAM): o slot em PCIe 3.0 não muda nada, 100,8 fps.',
      'RTX 4070 na carga "Treino de IA (lotes vindos da RAM)": de ×16 para ×8, os lotes por segundo caem de 52,5 para 26,3.',
    ],
    erroComum: 'Achar que PCIe 5.0 deixa o jogo mais rápido. Enquanto tudo cabe na VRAM, a estrada fica quase vazia; ela só importa quando a VRAM transborda ou a carga manda muito dado da RAM.',
  },
  gpucarga: {
    titulo: 'Carga da placa de vídeo',
    oQueE: 'O que a placa está fazendo. Cada carga é descrita por quatro números por unidade de trabalho (quadro, token, lote): quantos trilhões de contas exige, quantos GB lê da VRAM, quantos GB chegam da CPU pelo PCIe e quantos GB precisam caber na VRAM. É a proporção entre esses números que decide o gargalo, não a placa sozinha.',
    analogia: 'A mesma fábrica pode fazer parafusos (muita máquina, pouco material) ou móveis (pouca máquina, muito material). O que trava depende do produto.',
    numerosReais: 'Jogo em 1080p: 0,15 TFLOP, 2,2 GB de VRAM e 6 GB de texturas por quadro. LLM de 7 bilhões de parâmetros em 4 bits: cada token lê os 3,9 GB do modelo inteiro e faz só 0,014 TFLOP. Por isso IA local é limitada pela banda da VRAM.',
    experimente: [
      'Mantenha a RTX 4070 e troque só a carga: em 1080p o gargalo é o cálculo, na IA é a memória, no treino é o PCIe.',
    ],
    erroComum: 'Achar que "a placa X faz Y fps" é uma propriedade da placa. É da placa com uma carga; a mesma placa em outra carga troca de gargalo.',
  },
  gpuclock: {
    titulo: 'Clock da GPU',
    oQueE: 'Quantas vezes por segundo cada CUDA core faz uma conta. A capacidade de cálculo é cores × 2 × clock (o "2" é porque cada core faz uma multiplicação e uma soma por ciclo). Mas o clock só acelera o cálculo: a VRAM e o PCIe têm o seu próprio ritmo. E a energia sobe mais rápido que o clock, porque clock maior pede tensão maior.',
    analogia: 'Fazer os operários trabalharem mais rápido não traz o caminhão de material mais cedo.',
    numerosReais: 'RTX 4070: 2,48 GHz de boost; 5.888 × 2 × 2,5 GHz = 29,4 TFLOPS. Overclock típico: +100 a +200 MHz. A potência cresce com clock × tensão²: na simulação, de 2,5 para 3,0 GHz a placa vai de 195 W para 254 W.',
    experimente: [
      'RTX 4070 em 1080p: suba o clock de 2,5 para 3,0 GHz. O fps vai de 196 para 229 e para aí: a memória virou o gargalo.',
      'Carga "IA respondendo (LLM)": o clock não muda os tokens por segundo (129 nos dois casos).',
    ],
    erroComum: 'Fazer overclock na GPU para IA local. O gargalo ali é a banda da memória; o overclock só aumenta o consumo.',
  },
  psu: {
    titulo: 'Fonte de alimentação',
    oQueE: 'Transforma a tensão da tomada (127 ou 220 V alternados) em 12 V, 5 V e 3,3 V contínuos para as peças. Os watts da etiqueta são o máximo que ela entrega continuamente às peças, não o que ela puxa da tomada. Nenhuma fonte é perfeita: parte da energia vira calor dentro dela. E toda fonte boa tem proteção contra sobrecarga: se as peças pedem mais do que ela aguenta, ela desliga tudo de uma vez.',
    analogia: 'A caixa d\'água do prédio: tem um limite de vazão, e se todos abrirem as torneiras ao mesmo tempo além desse limite, a válvula de segurança fecha.',
    numerosReais: '80 Plus Gold: pelo menos 87% de eficiência com 20% de carga, 90% com 50% e 87% com 100% (em 115 V). Uma fonte de 650 W entregando 325 W puxa uns 361 W da tomada. Placas de vídeo grandes têm picos de milissegundos bem acima da média: a RTX 4090 passa de 600 W em picos curtos.',
    experimente: [
      'Escolha a RTX 4090 na prancha 3 e uma fonte de 550 W aqui: a média cabe (90% de carga), mas o pico desarma a proteção.',
      'Com a mesma 4090: 650 W fica no limite (aviso de pico) e 750 W funciona com folga.',
      'Repare no ponto da curva de eficiência: ele fica no alto entre 40% e 60% de carga.',
    ],
    erroComum: 'Comprar a fonte "do tamanho exato" da soma das peças. Os picos da placa de vídeo e a perda de eficiência perto de 100% pedem folga; e uma fonte grande demais não gasta mais por ser grande.',
  },
  board: {
    titulo: 'Placa-mãe',
    oQueE: 'A placa que liga tudo: tem o soquete do processador, os slots de memória, os slots PCIe, os encaixes M.2, o chipset e os conectores de energia. As trilhas de cobre dela são os fios das ligações desenhadas na prancha. Ela também tem seu próprio consumo: reguladores de tensão (VRM), chipset, ventoinhas, USB, rede e som.',
    analogia: 'O mapa viário da cidade: decide quais bairros têm avenida larga e quais só têm rua.',
    numerosReais: 'ATX: 305 × 244 mm. Uma placa B650 ou B760 típica: 1 slot PCIe ×16 ligado ao processador, 2 a 3 encaixes M.2, 4 a 6 portas SATA, 4 slots de memória. Consumo próprio: 15 a 40 W (a simulação usa 25 W).',
    experimente: [
      'Passe o mouse pelas ligações: cada uma tem a banda escrita ao lado. A da memória e a da placa de vídeo saem direto do processador; SATA passa pelo chipset.',
    ],
    erroComum: 'Achar que a placa-mãe deixa o PC mais rápido. Ela não calcula nada; o que ela define é o que dá para ligar e com qual geração (PCIe 4.0 ou 5.0, DDR4 ou DDR5).',
  },
  chipset: {
    titulo: 'Chipset',
    oQueE: 'Um chip de apoio na placa-mãe que cuida do que não está ligado direto ao processador: portas SATA, USB extras, rede, som e alguns slots M.2 e PCIe a mais. Ele conversa com o processador por uma única ligação (DMI, nas placas Intel), que todos esses dispositivos dividem.',
    analogia: 'Uma central de bairro: todo mundo do bairro chega ao centro pela mesma avenida.',
    numerosReais: 'Intel DMI 4.0 ×8: cerca de 15,8 GB/s. AMD AM5: PCIe 4.0 ×4 até o chipset, cerca de 7,9 GB/s. Uma porta SATA usa no máximo 0,6 GB/s, então a avenida só congestiona se muita coisa ligada ao chipset trabalhar ao mesmo tempo.',
    experimente: [
      'Troque o disco para SSD SATA ou HD: as leituras passam a atravessar o chipset (a linha DMI acende) em vez de ir direto ao processador.',
    ],
    erroComum: 'Ligar o SSD mais rápido num M.2 do chipset. Funciona, mas divide a avenida com o resto; o primeiro M.2, ligado ao processador, é o melhor lugar para o disco do sistema.',
  },
  dimm: {
    titulo: 'Pentes de memória (DDR5)',
    oQueE: 'A RAM do PC, em pentes que se encaixam ao lado do processador. Cada pente fala com o controlador de memória do processador por 64 bits de dados; com dois pentes em slots alternados, o processador lê os dois ao mesmo tempo (dual channel), e a banda dobra. A latência não muda: continua sendo a distância até o pente.',
    analogia: 'Dois balcões de atendimento em vez de um: a fila anda duas vezes mais rápido, mas cada atendimento leva o mesmo tempo.',
    numerosReais: 'DDR5-6000: 6.000 milhões de transferências por segundo × 8 bytes = 48 GB/s por pente; dois pentes, 96 GB/s. Latência: 60 a 80 ns, e isso não melhorou muito em 20 anos. A GDDR6X da RTX 4070 tem 504 GB/s, mas são só 12 GB soldados.',
    experimente: [
      'Na prancha 2, reduza a latência da RAM de 80 para 40 ns na carga "Acesso aleatório" e compare com dobrar o clock.',
      'Veja as partículas laranja da ligação até os pentes: elas aumentam quando a carga sai das caches.',
    ],
    erroComum: 'Usar um pente só de 16 GB em vez de dois de 8 GB. A capacidade é a mesma, mas um pente só tem metade da banda.',
  },
  socket: {
    titulo: 'Processador no soquete',
    oQueE: 'O processador da prancha 2, visto de fora: os mini núcleos acendem verdes quando calculam e laranja quando esperam memória, como lá. Ele recebe energia por um cabo próprio, o de 8 pinos (EPS), porque o consumo dele varia muito e muito rápido. O soquete tem mais de mil contatos: energia, as lanes PCIe, os canais de memória.',
    analogia: 'A cozinha central do restaurante, com entrada de gás própria.',
    numerosReais: 'AM5: 1.718 contatos (LGA 1718). LGA 1700 (Intel 12ª a 14ª geração): 1.700. Consumo: um Ryzen 7 7800X3D fica perto de 90 W em jogos; um Core i9-14900K chega a 253 W. Na simulação, 4 núcleos ocupados vão de 48 W a 3 GHz para 107 W a 5 GHz.',
    experimente: [
      'Na prancha 2, suba o clock de 3 para 5 GHz com 4 núcleos ocupados e volte aqui: o cabo da CPU mais que dobra.',
      'Carga "Acesso aleatório": os núcleos passam quase todo o tempo laranja e o consumo do processador cai.',
    ],
    erroComum: 'Achar que o TDP da caixa é o consumo. É uma referência térmica; processadores modernos passam dele por segundos ou minutos sempre que a refrigeração deixa.',
  },
  cable: {
    titulo: 'Cabos de energia',
    oQueE: 'A fonte manda energia por cabos separados: 24 pinos para a placa-mãe (memória, chipset, NVMe e os 75 W do slot da placa de vídeo), 8 pinos para o processador, PCIe para a placa de vídeo e SATA para os discos. Quase tudo vai em 12 V, e a corrente é watts ÷ 12: 300 W são 25 ampères. O tracejado de cada cabo anda na proporção da corrente.',
    analogia: 'Os canos que saem da caixa d\'água: um para cada andar, com a largura de acordo com o consumo.',
    numerosReais: 'Slot PCIe: até 75 W. Cabo PCIe de 8 pinos: 150 W cada. 12V-2x6 (o conector das RTX 40 e 50): até 600 W. EPS de 8 pinos do processador: cerca de 300 W. Um cabo mal encaixado esquenta: foi o problema dos primeiros 12VHPWR.',
    experimente: [
      'Escolha a GT 1030 na prancha 3: ela não precisa de cabo PCIe, o slot basta. Com a RTX 4090, o cabo PCIe passa de 350 W, mais que dois cabos de 8 pinos aguentariam: por isso ela usa o 12V-2x6.',
    ],
    erroComum: 'Usar adaptadores de SATA ou Molex para alimentar uma placa de vídeo. Esses cabos não foram feitos para essa corrente e podem derreter.',
  },
  energia: {
    titulo: 'Consumo e eficiência',
    oQueE: 'Três números diferentes que costumam ser confundidos: o que as peças consomem (saída da fonte), o que a fonte puxa da tomada (é isso que aparece na conta de luz) e a diferença entre os dois, que vira calor dentro da fonte. A eficiência muda com a carga: a curva da prancha mostra que ela é melhor perto da metade da capacidade.',
    analogia: 'Um carro: a potência que chega às rodas é sempre menor que a do motor; a diferença sai como calor pelo radiador.',
    numerosReais: 'Um PC com RTX 4070 jogando consome cerca de 250 a 350 W nas peças. Quatro horas por dia com 280 W na tomada dão uns 34 kWh por mês; a R$ 0,80 o kWh, cerca de R$ 27. A simulação estima cada peça: processador pelo clock e pela ocupação, placa de vídeo pelos SMs e pela memória, mais 25 W da placa-mãe.',
    experimente: [
      'Na prancha 3, troque a placa por uma GT 1030: o consumo total cai para menos de 80 W e a fonte de 650 W fica abaixo de 20% de carga, onde a eficiência é pior.',
      'Pause a simulação e mude a fonte de 650 para 1.200 W: o consumo das peças não muda, mas a carga cai e a eficiência piora um pouco.',
    ],
    erroComum: 'Achar que uma fonte de 1.000 W gasta 1.000 W. Ela entrega só o que as peças pedem; o número é o limite, não o consumo.',
  },
};
