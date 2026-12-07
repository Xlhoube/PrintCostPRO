# PrintCost Pro

Software profissional de orçamentação e gestão de custos para impressão digital, comunicação visual e grande formato.

## Funcionalidades Principais (v1.0.0)

- **Motor de Cálculo com Separação Fixo vs. Unitário**: Controle se mão de obra, transporte, embalagem e extras incidem por trabalho (`per_job`) ou por unidade (`per_unit`).
- **Nesting & Desperdício Real de Rolo**: Otimização automática de orientação (`0°` vs. `90°`), margens laterais, espaçamento entre peças, metros lineares consumidos, percentagem de desperdício, alerta de largura excedida e diagrama SVG em tempo real.
- **Orçamentos Multi-Artigo**: Crie orçamentos completos com vários itens, numeração automática, validade e estados (`Rascunho`, `Enviado`, `Aprovado`, `Em Produção`, `Concluído`, `Recusado`).
- **Orçamentos White-Label & Relatório Interno**: Separação rigorosa entre *Notas para o Cliente* e *Notas Internas*, perfil de empresa configurável (NIF, IBAN, morada, logotipo comprimido localmente) e impressão A4 offline sem dependências externas.
- **Multi-idioma, Multi-unidade e Multi-moeda**: Português (`PT`), Inglês (`EN`), Francês (`FR`) e Espanhol (`ES`), com persistência local, exportação CSV compatível com Excel (UTF-8 BOM e proteção contra injeção de fórmulas) e backup/migração JSON v0.0.41 → v1.

## Arquitetura

- `src/types/` — Tipos TypeScript estritos (`strict: true`).
- `src/engine/` — Motor de cálculo puro (`numbers.ts`, `nesting.ts`, `calculator.ts`).
- `src/i18n/` — Traduções completas (`pt`, `en`, `fr`, `es`), unidades e moedas.
- `src/data/` — Catálogo inicial de demonstração para onboarding imediato.
- `src/utils/` — Exportação CSV, relatórios HTML/PDF A4 self-contained, compressão de logotipo e migração de backups.
- `src/components/` & `src/hooks/` — Interface React 19 + Tailwind CSS v4.
- `src/__tests__/` — Suítes de testes unitários com Vitest.

## Scripts

```bash
npm install
npm run dev        # Servidor de desenvolvimento (porta 3000)
npm run typecheck  # Verificação estrita de tipos TypeScript
npm test           # Execução dos testes unitários (Vitest)
npm run build      # Typecheck + build de produção
npm run preview    # Pré-visualização da build de produção
```
