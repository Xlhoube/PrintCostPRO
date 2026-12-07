import type { CompanyProfile, LogisticsCatalog, MaterialsCatalog } from '@/types';

export function createDefaultMaterials(): MaterialsCatalog {
  return {
    vinil: [
      {
        id: 'demo-vinil-mono',
        nome: 'Vinil Monomérico 100µm (1.37 x 50m)',
        preco: 145,
        largura: 1.37,
        comprimento: 50,
      },
      {
        id: 'demo-vinil-poly',
        nome: 'Vinil Polimérico Air-Free (1.52 x 50m)',
        preco: 295,
        largura: 1.52,
        comprimento: 50,
      },
      {
        id: 'demo-lona-510',
        nome: 'Lona Frontlit 510g (1.60 x 50m)',
        preco: 185,
        largura: 1.60,
        comprimento: 50,
      },
    ],
    laminacao: [
      {
        id: 'demo-lam-mate',
        nome: 'Laminação Mate UV (1.37 x 50m)',
        preco: 135,
        largura: 1.37,
        comprimento: 50,
      },
      {
        id: 'demo-lam-brilho',
        nome: 'Laminação Brilho UV (1.52 x 50m)',
        preco: 155,
        largura: 1.52,
        comprimento: 50,
      },
    ],
    tinta: [
      {
        id: 'demo-ink-eco',
        nome: 'Tinta Eco-Solvente (Cartucho 440ml)',
        preco: 78,
        ml: 440,
      },
      {
        id: 'demo-ink-uv',
        nome: 'Tinta UV LED (Garrafa 1000ml)',
        preco: 115,
        ml: 1000,
      },
    ],
    extras: [
      {
        id: 'demo-extra-ilhoses',
        nome: 'Ilhoses Metálicos (Cx 500 un.)',
        preco: 25,
        qtd: 500,
      },
      {
        id: 'demo-extra-keder',
        nome: 'Aplicação / Bainha Reforçada (Pack 50 un.)',
        preco: 45,
        qtd: 50,
      },
    ],
  };
}

export function createDefaultLogistics(): LogisticsCatalog {
  return {
    shipping: [
      {
        id: 'demo-ship-pickup',
        nome: 'Levantamento em Loja (Sem custo)',
        preco: 0,
      },
      {
        id: 'demo-ship-ctt',
        nome: 'Transportadora Expresso 24h',
        preco: 9.5,
      },
    ],
    packaging: [
      {
        id: 'demo-pkg-tube',
        nome: 'Tubo Cartão Rígido 120cm (Pack 20 un.)',
        preco: 36,
        qtd: 20,
      },
      {
        id: 'demo-pkg-box',
        nome: 'Caixa Cartão Plano (Pack 25 un.)',
        preco: 22.5,
        qtd: 25,
      },
    ],
  };
}

export function createDefaultCompanyProfile(): CompanyProfile {
  return {
    name: '',
    taxId: '',
    address: '',
    email: '',
    phone: '',
    iban: '',
    defaultTerms: '',
    logoDataUrl: '',
  };
}
