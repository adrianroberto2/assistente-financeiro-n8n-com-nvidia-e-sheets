# Assistente Financeiro Pessoal — Telegram + NVIDIA + Google Sheets

Bot de Telegram que registra e consulta finanças pessoais em linguagem natural.

```
Você: Gastei 35 reais no almoço
Bot:  💸 Despesa registrada: R$ 35,00 — almoço.

Você: Quanto eu gastei esse mês?
Bot:  Você gastou R$ 430,00 este mês.
      • alimentação: R$ 210,00
      • transporte: R$ 130,00
      • lazer: R$ 90,00
```

## A decisão de projeto que sustenta tudo

**A IA nunca faz conta.** A única função dela é transformar português corrido num JSON
estruturado. Toda soma, saldo e total é calculada em JavaScript, no node `Calcular Totais`.

Isso não é preciosismo. Modelo de linguagem erra aritmética de um jeito silencioso e
convincente — ele te devolve um saldo errado com a mesma confiança de um certo. Separando
interpretação de cálculo, o pior caso vira "entendeu errado a frase", que você percebe na
hora, em vez de "somou errado", que você só descobre meses depois.

Pela mesma razão, **nada é gravado com valor ausente ou zero**. Se faltar informação,
a transação vira pendência e o bot pergunta antes de escrever qualquer linha.

## Como funciona

```
Receber Mensagem (Telegram Trigger)
   └─ Preparar Contexto (Code)        monta o prompt + lê pendência
        └─ NVIDIA - Interpretar (HTTP Request)
             └─ Interpretar Resposta (Code)   faz o parse e decide a rota
                  └─ Rota (Switch)
                       ├─ registrar → Salvar Transacao (Sheets) ─┐
                       ├─ consultar → Ler Transacoes (Sheets)    │
                       │                └─ Calcular Totais (Code)┤
                       └─ responder ───────────────────────────┴→ Responder no Telegram
```

Nove nodes. Os três caminhos convergem num único node de envio.

### Intenções reconhecidas

`registrar_despesa` · `registrar_receita` · `consultar_saldo` · `consultar_gastos`
`consultar_receitas` · `consultar_categoria` · `listar_ultimas_transacoes` · `conversa`

### Mensagens incompletas

```
Você: Gastei 50
Bot:  Com o que você gastou?
Você: Cinema
Bot:  💸 Despesa registrada: R$ 50,00 — cinema.
```

A transação parcial fica em `$getWorkflowStaticData('global').pendentes[chatId]` e entra
como contexto no prompt da mensagem seguinte.

> Memória estática do n8n **só persiste em execução de produção**. Esse fluxo de duas etapas
> não funciona em teste manual — precisa do workflow ativo.

## Instalação

### 1. Bot do Telegram

@BotFather → `/newbot` → copie o token. No n8n, crie uma credencial **Telegram API** com ele.

Pegue seu chat ID com o @userinfobot.

### 2. NVIDIA

Pegue a API key em [build.nvidia.com](https://build.nvidia.com). No node
`NVIDIA - Interpretar`, crie uma credencial **Bearer Auth** e cole **só a chave**, sem o
prefixo `Bearer` — o n8n monta o header sozinho.

### 3. Planilha

Importe `planilha/Transacoes-modelo.xlsx` no Google Sheets. Ele já vem com a aba
`Transações` e o cabeçalho correto:

```
ID | Data | Tipo | Descrição | Categoria | Valor | Forma de pagamento
```

Os nomes precisam bater **exatamente** — o n8n compara letra por letra, e espaço sobrando
no fim de um cabeçalho quebra a gravação de um jeito silencioso.

Apague a linha 2 (exemplo) antes de usar.

### 4. Workflow

Importe `workflow/assistente-financeiro.json` no n8n, ligue as três credenciais e aponte os
dois nodes de Sheets para a sua planilha.

Alternativa: `src/assistente-financeiro.ts` é o código-fonte em n8n Workflow SDK que gerou
esse workflow. Ajuste `PLANILHA_ID` e `ABA_GID` no topo e gere de novo.

### 5. Segurança

No Telegram Trigger, preencha **Restrict to Chat IDs** com o seu chat ID. Sem isso,
qualquer pessoa que descobrir o seu bot registra e consulta as suas finanças.

## Escolha do modelo

O modelo está fixado no corpo da requisição do node `NVIDIA - Interpretar`, e **sobrescreve**
a constante `MODELO` do node `Preparar Contexto`.

Em uso: `meta/llama-3.1-8b-instruct` — responde em ~1,5s e acerta a extração com folga,
porque o prompt traz cinco exemplos de entrada/saída.

`meta/llama-3.3-70b-instruct` foi testado e **não responde** nessa conta: estourou timeout
de 60s e de 120s. Modelo grande não é melhor aqui — a tarefa é extração estruturada, não
raciocínio.

## Problemas conhecidos

Ver [TROUBLESHOOTING.md](TROUBLESHOOTING.md). Dois erros custaram horas de diagnóstico e
estão documentados lá com sintoma, causa e conserto.

## Privacidade

O JSON do workflow contém o **ID da sua planilha**, o **seu chat ID** e o **endereço do seu
n8n**. Não contém segredos — o n8n guarda tokens e chaves fora do workflow, nas credenciais.

Este repositório é **público**, então o export do workflow precisa passar pelo
`scripts/sanitizar-export.py` antes de ser commitado. O passo a passo está em
[workflow/COMO-EXPORTAR.md](workflow/COMO-EXPORTAR.md).

O código-fonte em `src/` já vem com placeholders — troque `PLANILHA_ID` e `ABA_GID`
pelos seus valores antes de gerar o workflow.

## Licença

Uso pessoal.
