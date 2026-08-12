# Problemas conhecidos

Dois erros que custaram horas. Ambos se disfarçam de problema de rede ou de credencial.

---

## 1. Telegram entrega, n8n devolve 500, e nenhuma execução aparece

### Sintoma

O bot não responde. Na lista de execuções, **nada** — nem sucesso, nem erro. Mas o teste
manual no editor funciona perfeitamente.

Em `https://api.telegram.org/bot<TOKEN>/getWebhookInfo`:

```json
"last_error_message": "Wrong response from the webhook: 500 Internal Server Error"
```

Batendo direto no endpoint do webhook:

```json
{"code":0,"message":"Cannot read properties of undefined (reading 'execute')"}
```

### Causa

O processo de **webhook** desta instância não resolve o node
`n8n-nodes-base.httpRequest` na **typeVersion 4.5**. Ele devolve o tipo como `undefined`
e o n8n morre ao chamar `.execute`, **antes de criar a execução** — por isso a lista fica vazia.

A instalação roda em *queue mode*, com containers separados para editor, webhook e worker.
O editor conhece a 4.5; o webhook não. Daí o descompasso entre teste manual e produção.

### Conserto

Use `typeVersion: 4.2` no HTTP Request. Vale para **qualquer** workflow desta instância.

### Como diagnosticar de novo

Não adianta olhar rede, Redis ou credencial — tudo isso passa. O caminho que funciona:

1. Crie um workflow mínimo com **Webhook comum** (sem Telegram) → Set, publique, e mande um POST.
   Se responder 200, a infraestrutura está boa e o problema é de node.
2. Vá adicionando os tipos de node do workflow real até o 500 voltar. Bissecção resolve em
   poucas rodadas.

Descartados no caminho, todos com evidência: token revogado, webhook desregistrado, conflito
com outro bot, chave de criptografia divergente entre containers, Redis inacessível.

---

## 2. A chamada à NVIDIA fica pendurada até o timeout

### Sintoma

`The connection was aborted, perhaps the server is offline`, e a execução dura **exatamente**
o valor do timeout — 30s, 120s, o que estiver configurado.

### Causa

Latência do modelo, não problema de conexão. `meta/llama-3.3-70b-instruct` chegou a responder
em 76s uma vez e depois parou de responder de vez.

### Conserto

Modelo pequeno. `meta/llama-3.1-8b-instruct` responde em ~1,5s.

### Regra prática

**Chave inválida falha rápido** — a NVIDIA devolve 401 em ~0,4s. Se a requisição *pendurou*,
o problema nunca é credencial. Duração igual ao timeout, no relógio, significa latência.

---

## 3. Trocar a planilha pela interface quebra o mapeamento

### Sintoma

Depois de selecionar outra planilha no node do Sheets:

- `Sheet with ID gid=0 not found`
- alguma coluna gravando `[undefined]`
- uma coluna some da lista *Values to Send*

### Causa

O n8n relê o cabeçalho e **regera os nomes dos campos sozinho**. Ele gerou
`{{ $json.formadepagamento }}` — sem o underline — para a coluna `Forma de pagamento`,
e simplesmente perdeu a coluna `Categoria`.

E o gid da aba não é 0. Cada aba tem o seu; aparece na URL depois de `#gid=`.

### Conserto

Depois de trocar a planilha, **confira as 7 colunas uma a uma**. O nome certo do campo é
`forma_pagamento`, com underline. Faltando alguma coluna, use os **⋮** ao lado de
*Values to Send* → *Refresh field list*.

---

## Diagnóstico geral

O n8n do editor e o de produção podem divergir. Antes de culpar a infraestrutura:

| Onde falha | O que isso indica |
|---|---|
| Manual passa, produção falha | versão de node, ou processo de webhook desatualizado |
| Os dois falham igual | configuração do workflow |
| Falha sem gerar execução | quebrou **antes** do início — trigger ou instanciação de node |
| Duração igual ao timeout | latência do serviço externo, não erro de conexão |
