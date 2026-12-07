import type {
  BusinessSettings,
  ClientRecord,
  CompanyProfile,
  LogisticsCatalog,
  MachineProfile,
  MaterialsCatalog,
} from '@/types';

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
        largura: 1.6,
        comprimento: 50,
      },
    ],
    chapas: [
      {
        id: 'demo-sheet-pvc5',
        nome: 'PVC Expandido Forex 5mm (3.05 x 2.05m)',
        preco: 48,
        largura: 3.05,
        comprimento: 2.05,
        espessuraMm: 5,
      },
      {
        id: 'demo-sheet-dibond3',
        nome: 'Alumínio Compósito Dibond 3mm (3.05 x 1.50m)',
        preco: 89,
        largura: 3.05,
        comprimento: 1.5,
        espessuraMm: 3,
      },
      {
        id: 'demo-sheet-acrylic3',
        nome: 'Acrílico Cristal 3mm (3.05 x 2.05m)',
        preco: 115,
        largura: 3.05,
        comprimento: 2.05,
        espessuraMm: 3,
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
    acabamentos: [
      {
        id: 'demo-fin-grommets',
        nome: 'Ilhoses Metálicos (a cada 50cm)',
        mode: 'per_spacing_perimeter',
        preco: 0.35,
        spacingCm: 50,
      },
      {
        id: 'demo-fin-hem',
        nome: 'Bainha / Soldadura Perimetral',
        mode: 'per_linear_meter',
        preco: 2.5,
      },
      {
        id: 'demo-fin-cut',
        nome: 'Corte Contorno / Plotter',
        mode: 'per_linear_meter',
        preco: 1.8,
      },
      {
        id: 'demo-fin-install',
        nome: 'Aplicação / Montagem no Local',
        mode: 'per_m2',
        preco: 18,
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
        nome: 'Bainha Reforçada (Pack 50 un.)',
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

export function createDefaultMachines(): MachineProfile[] {
  return [
    {
      id: 'demo-machine-ecosol',
      nome: 'Impressora Eco-Solvente 1.60m',
      hourlyCost: 18,
      speedM2PerHour: 12,
      setupMinutes: 10,
      defaultInkMlPerM2: 12,
    },
    {
      id: 'demo-machine-uv',
      nome: 'Mesa Plana UV LED',
      hourlyCost: 32,
      speedM2PerHour: 16,
      setupMinutes: 15,
      defaultInkMlPerM2: 10,
    },
    {
      id: 'demo-machine-latex',
      nome: 'Impressora Látex 1.60m',
      hourlyCost: 22,
      speedM2PerHour: 15,
      setupMinutes: 10,
      defaultInkMlPerM2: 11,
    },
  ];
}

export function createDefaultBusinessSettings(): BusinessSettings {
  return {
    overheadPercent: 0,
    minimumOrderPrice: 0,
    defaultLaborRate: 30,
    defaultTaxRate: 23,
  };
}

export function createDefaultClients(): ClientRecord[] {
  return [];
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
