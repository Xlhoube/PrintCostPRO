import { describe, expect, it } from 'vitest';
import {
  buildSupplierCsvTemplate,
  detectCsvDelimiter,
  parseCsvRows,
  parseSupplierCatalogCsv,
} from '@/utils/catalogImport';

describe('Supplier CSV Catalog Importer', () => {
  it('detects semicolon, comma, and tab delimiters and strips UTF-8 BOM', () => {
    expect(detectCsvDelimiter('nome;largura;comprimento;preco')).toBe(';');
    expect(detectCsvDelimiter('name,width,length,price')).toBe(',');
    expect(detectCsvDelimiter('name\twidth\tlength\tprice')).toBe('\t');

    const rows = parseCsvRows('\uFEFFnome;preco\r\n"Vinil ""Cast""";195,50\r\n');
    expect(rows).toEqual([
      ['nome', 'preco'],
      ['Vinil "Cast"', '195,50'],
    ]);
  });

  it('imports rolls, rigid sheets, laminations, inks, finishings, and extras accurately while skipping invalid rows', () => {
    const vinilCsv = [
      'nome;largura;comprimento;preco;desconto',
      'Vinil Polimérico Orajet;1,37;50;245,80 €;10',
      'Linha Inválida Sem Preço;1.37;50;-5;0',
      'Linha Largura Zero;0;50;100;0',
    ].join('\n');
    const vinilRes = parseSupplierCatalogCsv(vinilCsv, 'vinil');
    expect(vinilRes.items).toHaveLength(1);
    expect(vinilRes.skipped).toBe(2);
    expect(vinilRes.items[0]).toMatchObject({
      nome: 'Vinil Polimérico Orajet',
      largura: 1.37,
      comprimento: 50,
      preco: 245.8,
      discount: 10,
    });

    const chapasCsv = [
      'name,width,length,thickness_mm,price',
      'Dibond Silver,3.05,1.50,3,115.00',
      'Forex 5mm,2.44,1.22,5,44.25',
    ].join('\n');
    const chapasRes = parseSupplierCatalogCsv(chapasCsv, 'chapas');
    expect(chapasRes.items).toHaveLength(2);
    expect(chapasRes.items[0].espessuraMm).toBe(3);

    const lamRes = parseSupplierCatalogCsv(
      'nome;largura;comprimento;preco\nLaminação UV Mate;1.37;50;160',
      'laminacao'
    );
    expect(lamRes.items).toHaveLength(1);

    const inkRes = parseSupplierCatalogCsv(
      'nome;ml;preco\nTinta Cyan 1L;1000;79.90\nInválida;0;50',
      'tinta'
    );
    expect(inkRes.items).toHaveLength(1);
    expect(inkRes.skipped).toBe(1);
    expect(inkRes.items[0].ml).toBe(1000);

    const finRes = parseSupplierCatalogCsv(
      'nome;modo;espacamento_cm;preco\nIlhoses Inox;per_spacing_perimeter;40;0.35\nBainha Simples;per_linear_meter;;1.50',
      'acabamentos'
    );
    expect(finRes.items).toHaveLength(2);
    expect(finRes.items[0]).toMatchObject({ mode: 'per_spacing_perimeter', spacingCm: 40 });
    expect(finRes.items[1]).toMatchObject({ mode: 'per_linear_meter' });

    const extRes = parseSupplierCatalogCsv(
      'nome;qtd;preco\nCaixa Parafusos;100;12.50\nInválido;0;10',
      'extras'
    );
    expect(extRes.items).toHaveLength(1);
    expect(extRes.skipped).toBe(1);
    expect(extRes.items[0].qtd).toBe(100);
  });

  it('builds downloadable semicolon CSV templates for every category that re-parse cleanly', () => {
    const categories = ['vinil', 'chapas', 'laminacao', 'tinta', 'acabamentos', 'extras'] as const;
    for (const cat of categories) {
      const tpl = buildSupplierCsvTemplate(cat);
      expect(tpl.startsWith('\uFEFF')).toBe(true);
      const reparsed = parseSupplierCatalogCsv(tpl, cat);
      expect(reparsed.items.length).toBeGreaterThan(0);
      expect(reparsed.skipped).toBe(0);
    }
  });
});
