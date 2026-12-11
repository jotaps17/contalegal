# Kit da Chrome Web Store — ContaLegal

## Finalidade única

Calcular a atualização de débitos judiciais (correção monetária, juros, multa, honorários) e de CDAs de Mato Grosso, com memória de cálculo.

## Justificativa das permissões

### storage
Guarda localmente os índices econômicos baixados do Banco Central, para que a calculadora funcione sem baixar tudo de novo a cada uso. Nenhum dado de cálculo ou de cliente é salvo.

### Host opcional: https://api.bcb.gov.br/*
Pedida só quando o usuário clica em "Atualizar índices". Serve para baixar as séries oficiais (IPCA, SELIC, INPC etc.) da API pública do Banco Central. A requisição envia só o código da série e o intervalo de datas.

### Código remoto
Não usa. Todo o código está no pacote.

## Divulgação de dados (aba Privacidade)

- Coleta de dados do usuário: nenhuma.
- Declarações: não vende dados, não usa para fins não relacionados à finalidade única, não usa para crédito.
- URL da política: https://j2data.com.br/contalegal/privacidade (publicar antes do envio).

## Ficha

- Nome: ContaLegal — Cálculos Judiciais
- Categoria: Produtividade (Ferramentas)
- Idioma: português (Brasil)
- Descrição curta: a de `public/_locales/pt_BR/messages.json`.
- Descrição longa: o que calcula (lista do README), que roda localmente, que a memória de cálculo pode ser copiada ou impressa, e o aviso de que o resultado deve ser conferido pelo profissional.

## Pendências antes de enviar

- [ ] Completar `src/data/indices.json` (`npm run indices` ou o workflow).
- [ ] Revisar com advogado as regras herdadas do app (ver PR).
- [ ] Conta de desenvolvedor, razão social/CNPJ e encarregado no PRIVACY.md.
- [ ] Política publicada no site.
- [ ] Ícones definitivos da J2 (os atuais são provisórios), capturas 1280×800 e bloco promocional 440×280.
- [ ] Teste manual no Chrome com casos reais.
