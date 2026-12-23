/* storage.ts — os tipos de armazenamento que ocupam o nível "SSD" da hierarquia.
   A latência do nível continua vindo de `Config.ssdNs`; trocar o tipo aplica o `ssdNs` desta tabela.
   Escala: os SSDs estão 50× menores que o real; o HD, 150× (senão uma busca levaria minutos na tela).

   Regra do HD (só com storage = 'hdd'): a cabeça de leitura está parada sobre a página que acabou de
   ler. Se a próxima página pedida é a seguinte no disco, ela passa embaixo da cabeça sem busca
   (`hddSeqNs`); qualquer outra página paga a busca inteira (mover o braço + esperar o prato girar). */

export type StorageId = 'nvme' | 'sata' | 'hdd';

export interface StorageType {
  /** nome completo */
  nome: string;
  /** rótulo curto para o bloco da planta */
  curto: string;
  /** latência na simulação (ns, escala reduzida) para uma leitura com busca */
  ssdNs: number;
  /** latência na simulação (ns) quando a página é a seguinte (só o HD distingue) */
  seqNs: number;
  /** latência real de uma leitura de 4 KB (fila 1) */
  realNs: string;
  /** banda sequencial real, MB/s */
  bandaMBs: number;
  /** interface até o processador */
  interface: string;
  /** consumo típico, W */
  watts: { idle: number; ativo: number };
}

export const STORAGE: Record<StorageId, StorageType> = {
  nvme: {
    nome: 'SSD NVMe', curto: 'SSD NVMe', ssdNs: 1000, seqNs: 1000,
    realNs: '~50 µs', bandaMBs: 7000, interface: 'PCIe 4.0 ×4, direto no processador',
    watts: { idle: 2, ativo: 6 },
  },
  sata: {
    nome: 'SSD SATA', curto: 'SSD SATA', ssdNs: 2000, seqNs: 2000,
    realNs: '~90 µs', bandaMBs: 550, interface: 'SATA 6 Gb/s, pelo chipset',
    watts: { idle: 1, ativo: 3 },
  },
  hdd: {
    nome: 'HD (disco rígido 7200 rpm)', curto: 'HD', ssdNs: 40000, seqNs: 2500,
    realNs: '4 a 10 ms com busca', bandaMBs: 200, interface: 'SATA 6 Gb/s, pelo chipset',
    watts: { idle: 5, ativo: 8 },
  },
};

export const STORAGE_IDS = Object.keys(STORAGE) as StorageId[];
