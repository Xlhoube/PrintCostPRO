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
      {
        id: 'demo-ink-latex',
        nome: 'Tinta HP Látex (Cartucho 775ml)',
        preco: 125,
        ml: 775,
      },
      {
        id: 'demo-ink-sublimation',
        nome: 'Tinta Sublimação (Garrafa 1000ml)',
        preco: 65,
        ml: 1000,
      },
      {
        id: 'demo-ink-aqueous',
        nome: 'Tinta Base Água / Pigmento (Cartucho 700ml)',
        preco: 145,
        ml: 700,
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
      category: 'print',
      hourlyCost: 18,
      speedM2PerHour: 12,
      setupMinutes: 10,
      defaultInkId: 'demo-ink-eco',
      defaultInkMlPerM2: 12,
      defaultRollMarginMm: 15,
      printModes: [
        { id: 'ecosol-4pass', name: '4 Pass (Rápido)', speedM2PerHour: 18, inkMlPerM2: 10 },
        { id: 'ecosol-8pass', name: '8 Pass (Normal)', speedM2PerHour: 12, inkMlPerM2: 12 },
        { id: 'ecosol-12pass', name: '12 Pass (Qualidade)', speedM2PerHour: 7, inkMlPerM2: 15 },
      ],
    },
    {
      id: 'demo-machine-uv',
      nome: 'Mesa Plana UV LED',
      category: 'print',
      hourlyCost: 32,
      speedM2PerHour: 16,
      setupMinutes: 15,
      defaultInkId: 'demo-ink-uv',
      defaultInkMlPerM2: 10,
      defaultRollMarginMm: 10,
      printModes: [
        { id: 'uv-prod', name: 'Produção', speedM2PerHour: 20, inkMlPerM2: 9 },
        { id: 'uv-qual', name: 'Qualidade', speedM2PerHour: 12, inkMlPerM2: 13 },
      ],
    },
    {
      id: 'demo-machine-latex',
      nome: 'Impressora Látex 1.60m',
      category: 'print',
      hourlyCost: 22,
      speedM2PerHour: 15,
      setupMinutes: 10,
      defaultInkMlPerM2: 11,
      defaultRollMarginMm: 15,
      printModes: [
        { id: 'latex-draft', name: 'Draft', speedM2PerHour: 22, inkMlPerM2: 9 },
        { id: 'latex-normal', name: 'Normal', speedM2PerHour: 15, inkMlPerM2: 11 },
        { id: 'latex-fine', name: 'Fine', speedM2PerHour: 9, inkMlPerM2: 14 },
      ],
    },
    {
      id: 'demo-machine-plotter',
      nome: 'Plotter de Corte (Vinil / Contorno)',
      category: 'cut',
      hourlyCost: 14,
      speedM2PerHour: 18,
      setupMinutes: 8,
      defaultRollMarginMm: 15,
      printModes: [
        { id: 'plotter-fast', name: 'Corte Rápido (Simples)', speedM2PerHour: 26 },
        { id: 'plotter-norm', name: 'Corte Contorno (Normal)', speedM2PerHour: 18 },
        { id: 'plotter-detail', name: 'Corte Detalhado (Letras)', speedM2PerHour: 10 },
      ],
    },
    {
      id: 'demo-machine-cnc',
      nome: 'Mesa Plana Corte / CNC',
      category: 'cut',
      hourlyCost: 35,
      speedM2PerHour: 22,
      setupMinutes: 12,
      defaultRollMarginMm: 10,
      printModes: [
        { id: 'cnc-kiss', name: 'Vinil / Cartão (Oscilante)', speedM2PerHour: 35 },
        { id: 'cnc-pvc', name: 'PVC / K-Line (Faca)', speedM2PerHour: 22 },
        { id: 'cnc-milling', name: 'Fresagem (Dibond / Acrílico)', speedM2PerHour: 10 },
      ],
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
