# Como exportar o workflow

O arquivo `assistente-financeiro.json` deve ficar nesta pasta.

## Este repositório é público

Então o export precisa ser **sanitizado antes de commitar**. São dois comandos.

### 1. Exportar

No n8n: abra o workflow → menu **⋮** no canto superior direito → **Download**.
Salve aqui, como `assistente-financeiro.json`.

### 2. Sanitizar

```bash
py scripts/sanitizar-export.py workflow/assistente-financeiro.json
```

O script troca por placeholders: ID da planilha, chat ID do Telegram e endereço da sua
instância do n8n. Ele valida o JSON antes e depois — se a substituição quebrar o arquivo,
não grava nada.

Confira o resultado antes de seguir.

### 3. Commitar

```bash
git add workflow/assistente-financeiro.json
git commit -m "Exporta o workflow do n8n (sanitizado)"
git push
```

---

## O que o export contém

Nodes, conexões, expressões e o código dos Code nodes.

**Não contém segredos.** Token do Telegram e API key da NVIDIA ficam nas credenciais do
n8n, que não saem no export. O que aparece são apenas *nomes* e *IDs internos* de
credencial, inúteis fora da sua instância.

Contém, isso sim, três identificadores pessoais — e é por isso que existe o passo 2:

| O quê | Onde |
|---|---|
| ID da planilha do Google | nodes `Salvar Transacao` e `Ler Transacoes` |
| Chat ID do Telegram | campo *Restrict to Chat IDs* do trigger |
| Endereço da instância n8n | URLs de webhook |

---

## Quem for usar este workflow

Depois de importar no n8n, você precisa:

1. Criar as três credenciais: Telegram API, Google Sheets OAuth2 e Bearer Auth (NVIDIA)
2. Trocar `SEU_ID_DE_PLANILHA_AQUI` pela sua planilha, nos dois nodes de Sheets
3. Trocar `SEU_CHAT_ID_AQUI` pelo seu chat ID, no Telegram Trigger

O passo 3 não é opcional: sem ele, qualquer pessoa que descobrir o seu bot mexe nas suas
finanças.

---

## Mantendo atualizado

Refaça exportar → sanitizar → commitar sempre que mudar o fluxo. É o backup que permite
reimportar tudo do zero se a instância do n8n se perder.
