/* cpu3d.ts — as partes de um processador, para o inspetor 3D.
   O modelo mostra o chip como ele é por fora (espalhador de calor, substrato, contatos)
   e por dentro (o die aberto, com os núcleos, a L3 e o controlador de memória).
   Mesma estrutura de ram3d.ts: id, nome, o que é, para que serve, número real. */

export interface CpuPart {
  id: string;
  nome: string;
  oQueE: string;
  paraQueServe: string;
  numeroReal: string;
  cor: string;
}

export const CPU_PARTS: CpuPart[] = [
  {
    id: 'ihs',
    nome: 'Espalhador de calor (IHS)',
    oQueE: 'A tampa metálica prateada que você vê quando olha um processador. Ela não faz conta nenhuma: é uma placa de cobre niquelado colada por cima do chip de silício, que fica escondido embaixo. O cooler encosta nela, não no silício.',
    paraQueServe: 'Espalhar o calor. O silício é pequeno e esquenta em pontos concretos; a tampa distribui esse calor por uma área maior e protege o die, que é frágil e rachraria com a pressão do cooler. Entre a tampa e o silício há solda ou pasta térmica.',
    numeroReal: 'Um processador de desktop dissipa de 65 a 250 W numa área de 2 cm². Um ferro de passar tem densidade de calor menor. A tampa tem cerca de 2 mm de cobre.',
    cor: '#94a3b8',
  },
  {
    id: 'die',
    nome: 'Die (o chip de silício)',
    oQueE: 'O retângulo escuro embaixo da tampa é o processador de verdade: uma lasca de silício com bilhões de transistores gravados em camadas, por litografia. Tudo que a simulação mostra dentro do chip (núcleos, L1, L2, L3) está aqui, em poucos centímetros quadrados.',
    paraQueServe: 'É onde a computação acontece. Cada transistor é uma chave liga/desliga; combinados, formam as portas lógicas que somam, comparam e movem dados. O tamanho do die decide o custo: quanto maior, menos chips saem de cada bolacha de silício e maior a chance de um defeito estragar o chip.',
    numeroReal: 'Área: 80 a 300 mm² num desktop. Transistores: 10 a 100 bilhões. Nós de fabricação atuais: 3 a 7 nm (o nome é comercial; o transistor real é maior que isso). Uma bolacha de 300 mm rende de 100 a 600 dies.',
    cor: '#1b2430',
  },
  {
    id: 'cores',
    nome: 'Núcleos',
    oQueE: 'Os blocos repetidos e iguais no die são os núcleos. Cada um é um processador completo: busca instruções, decodifica, executa na ALU, acessa memória e escreve o resultado. Dentro de cada bloco estão a L1 de dados, a L1 de instruções, a L2 privada e os registradores.',
    paraQueServe: 'Executar instruções de verdade, em paralelo uns com os outros. Dois núcleos são duas coisas acontecendo ao mesmo tempo, ao contrário de duas threads de software num núcleo só, que se revezam. Eles são desenhados uma vez e copiados no layout, e é por isso que parecem idênticos.',
    numeroReal: 'Um núcleo ocupa de 3 a 10 mm², uns 5% do die cada. Desktops: 6 a 24 núcleos; servidores passam de 100. Processadores híbridos misturam núcleos grandes (desempenho) e pequenos (eficiência), visivelmente diferentes no die.',
    cor: '#1d9e75',
  },
  {
    id: 'l3',
    nome: 'Cache L3 e o anel',
    oQueE: 'A faixa regular no meio do die, entre os núcleos, é a L3: fileiras de células SRAM, seis transistores por bit. A linha que corre ao lado é a interconexão, um anel ou uma malha que liga todos os núcleos à L3 e ao controlador de memória.',
    paraQueServe: 'Guardar dados perto de todos os núcleos e deixar que eles conversem. Um dado que o núcleo 0 trouxe da RAM fica aqui e o núcleo 1 aproveita sem repetir a viagem. O anel também carrega o tráfego de coerência, que mantém os núcleos vendo a mesma versão de cada dado.',
    numeroReal: 'A cache ocupa de 30% a 50% da área do die, mais que os núcleos. Tamanho: 16 a 128 MB. Uma célula SRAM ocupa cerca de 0,02 µm². Latência: 30 a 50 ciclos, boa parte gasta atravessando o anel.',
    cor: '#7f77dd',
  },
  {
    id: 'imc',
    nome: 'Controlador de memória e E/S',
    oQueE: 'A faixa na borda do die, cheia de estruturas irregulares, é a parte que fala com o mundo: o controlador de memória (IMC), que conversa com os pentes de RAM, e as linhas PCIe, que ligam a placa de vídeo e o SSD.',
    paraQueServe: 'Traduzir os pedidos do núcleo em comandos elétricos para fora do chip. Quando a simulação mostra uma partícula indo até a RAM, é por aqui que ela sai. O controlador ficar dentro do processador (e não na placa-mãe, como era até 2008) cortou dezenas de nanossegundos da latência.',
    numeroReal: 'Dois canais de memória num desktop (128 bits no total), oito num servidor. PCIe 5.0: 16 a 24 linhas, cerca de 4 GB/s cada. Esta região é grande e não encolhe bem com a miniaturização, porque precisa lidar com sinais analógicos.',
    cor: '#ef9f27',
  },
  {
    id: 'substrate',
    nome: 'Substrato',
    oQueE: 'A placa verde ou marrom onde o die está montado. É uma placa de circuito em miniatura, com dezenas de camadas de cobre finíssimas, que leva cada sinal do die até os contatos de baixo.',
    paraQueServe: 'Fazer a ponte entre dois mundos de escala muito diferente. As conexões do die têm micrômetros; os contatos com a placa-mãe têm quase um milímetro. O substrato abre esse leque aos poucos, camada por camada, e ainda entrega energia limpa: os pontinhos ao redor do die são capacitores para segurar a tensão.',
    numeroReal: 'De 10 a 20 camadas num pacote de desktop. O die se conecta a ele por milhares de microesferas de solda (flip-chip), com 50 a 100 µm de diâmetro cada.',
    cor: '#378add',
  },
  {
    id: 'pads',
    nome: 'Contatos (LGA)',
    oQueE: 'A grade de pontos dourados embaixo do processador. No padrão LGA, usado pela Intel e pela AMD desde o AM5, são superfícies planas, e os pinos ficam no soquete da placa-mãe. No padrão PGA, mais antigo, os pinos ficavam no processador.',
    paraQueServe: 'Ligar o processador à placa-mãe. A maioria dos contatos não leva dados: é energia e terra. Um processador puxa mais de 100 A de corrente em picos, e um único contato não aguentaria isso, então centenas deles dividem a carga.',
    numeroReal: 'LGA1700 (Intel): 1700 contatos. AM5 (AMD): 1718. Desses, mais da metade é alimentação e terra; só algumas centenas carregam memória, PCIe e sinais de controle.',
    cor: '#d8a62a',
  },
];
