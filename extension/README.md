# ContaLegal — extensão do Chrome

Calculadora de débitos judiciais para advogados, como extensão do Chrome (Manifest V3). Usa o mesmo motor do app Streamlit (`calculolegal/engine`), portado para TypeScript e conferido contra ele centavo a centavo (`test/referencia-python.json`).

O que calcula:

- **Débito judicial:** correção monetária (IPCA, IPCA-E, IPCA-15, INPC, IGP-M, IGP-DI, SELIC, TR, Tabela Prática TJSP), juros simples, multa do art. 523 do CPC, honorários e despesas, com memória de cálculo.
- **CDA de Mato Grosso:** IGP-DI até 04/2021, IPCA + 1% a.m. de 05/2021 a 02/2024 e SELIC a partir de 03/2024.

Fica de fora, de propósito: leitura de PDF (no app ela envia o texto para uma API externa) e Taxa Legal da Lei 14.905/2024 (ainda não existe no motor Python).

## Privacidade e rede

O cálculo roda inteiro no navegador. A única saída de rede possível é para `api.bcb.gov.br`, e só depois que o usuário clica em "Atualizar índices" e autoriza a permissão opcional. Sem isso, a extensão usa os índices embutidos no pacote (`src/data/indices.json`). Detalhes em [PRIVACY.md](PRIVACY.md).

## Comandos

```bash
npm ci
npm run check      # typecheck + testes + pacote
npm run build:dev  # dist/ com sourcemaps, para "Carregar sem compactação"
npm run package    # release/contalegal-extensao-<versão>.zip
npm run indices    # atualiza src/data/indices.json pelo BCB (precisa de rede)
```

Para testar: `npm run build:dev`, abra `chrome://extensions`, ative o modo do desenvolvedor, clique em "Carregar sem compactação" e escolha `extension/dist`.

## Segurança

- Permissões: só `storage`; `https://api.bcb.gov.br/*` é opcional e pedida no clique.
- CSP: `script-src 'self'`, `object-src`/`base-uri`/`form-action` `'none'`, `connect-src` só para o BCB.
- A tela monta o DOM com `textContent`, sem `innerHTML`.
- Respostas do BCB e dados salvos são validados antes de entrar no cálculo.
- `scripts/verify.mjs` barra o pacote se encontrar `eval`, `innerHTML`, scripts inline, URLs fora do BCB, `fetch` fora da tela ou arquivos de desenvolvimento.
- O workflow `.github/workflows/extensao-indices.yml` atualiza os índices todo dia 15 e abre um PR; nada entra sem revisão.

## Índices embutidos

O snapshot atual foi montado a partir do cache do app e está incompleto (cada índice cobre só o período que o app já tinha usado). Rode `npm run indices` com acesso à internet, ou dispare o workflow manualmente no GitHub, antes de publicar.
