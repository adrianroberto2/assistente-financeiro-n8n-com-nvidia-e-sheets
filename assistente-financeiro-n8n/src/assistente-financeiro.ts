import { workflow, node, trigger, sticky, newCredential, switchCase, expr } from '@n8n/workflow-sdk';

// Troque estes dois valores pelos da SUA planilha antes de gerar o workflow.
//
// PLANILHA_ID: está na URL do Google Sheets, entre /d/ e /edit
//   docs.google.com/spreadsheets/d/AQUI_ESTA_O_ID/edit
//
// ABA_GID: está no fim da URL quando a aba Transações está aberta, depois de #gid=
//   ...#gid=123456789   ->   const ABA_GID = 123456789;
const PLANILHA_ID = 'COLE_AQUI_O_ID_DA_SUA_PLANILHA';
const ABA_GID = 0;

const receberMensagem = trigger({
  type: 'n8n-nodes-base.telegramTrigger',
  version: 1.5,
  config: {
    name: 'Receber Mensagem',
    position: [-220, 0],
    parameters: {
      updates: ['message'],
      additionalFields: {}
    },
    credentials: { telegramApi: newCredential('Assistente Financeiro Bot') }
  },
  output: [{ message: { message_id: 1, text: 'Gastei 35 reais no almoco', chat: { id: 123456789, type: 'private' } } }]
});

const prepararContexto = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Preparar Contexto',
    position: [0, 0],
    parameters: {
      mode: 'runOnceForAllItems',
      language: 'javaScript',
      jsCode: `// ===================== CONFIGURACAO =====================
const MEU_CHAT_ID = "";                        // seu chat ID (peca ao @userinfobot). Vazio = aceita qualquer pessoa.
const MODELO = "meta/llama-3.3-70b-instruct";  // modelo da NVIDIA
const FUSO = "America/Sao_Paulo";
// ========================================================

const systemPrompt = [
  "Voce e o motor de interpretacao de um assistente financeiro pessoal.",
  "Sua UNICA funcao e transformar a mensagem do usuario em um objeto JSON estruturado.",
  "",
  "REGRAS ABSOLUTAS",
  "1. Responda SOMENTE com um objeto JSON valido. Sem texto antes ou depois, sem markdown.",
  "2. NUNCA invente valores. Se o valor nao estiver explicito na mensagem, use null.",
  "3. NUNCA faca calculos (somas, saldos, totais, medias). Isso e feito fora de voce.",
  "4. Se transacao_pendente vier preenchida, ela e um registro que ficou incompleto.",
  "   Trate a nova mensagem como a resposta que faltava e COMPLETE a pendencia,",
  "   reaproveitando os campos que ja sao conhecidos.",
  "5. Datas sempre em YYYY-MM-DD. Sem data explicita use data_de_hoje.",
  "   ontem = data_de_hoje menos 1 dia.",
  "",
  "FORMATO DA SAIDA (exatamente estas chaves)",
  "{ intencao: string, tipo: despesa|receita|null, valor: number|null,",
  "  descricao: string|null, categoria: string|null, forma_pagamento: string|null,",
  "  data: YYYY-MM-DD, periodo: mes_atual|mes_passado|hoje|tudo|null, resposta: string }",
  "",
  "INTENCOES PERMITIDAS",
  "registrar_despesa, registrar_receita, consultar_saldo, consultar_gastos,",
  "consultar_receitas, consultar_categoria, listar_ultimas_transacoes, conversa",
  "",
  "CATEGORIAS (escolha a mais proxima; se nenhuma servir use outros)",
  "alimentacao, transporte, moradia, saude, educacao, lazer, roupa, mercado,",
  "assinaturas, contas, pets, presentes, trabalho, salario, freelance, vendas, outros",
  "",
  "FORMA DE PAGAMENTO",
  "pix, debito, credito, dinheiro, boleto, transferencia.",
  "Se o usuario nao disser, use pix. NUNCA pergunte por forma de pagamento.",
  "",
  "OBRIGATORIO PARA REGISTRAR: valor (numero maior que zero) E descricao.",
  "Se faltar valor: mantenha a intencao registrar_*, valor null, resposta = Quanto foi?",
  "Se faltar descricao: mantenha a intencao registrar_*, descricao null, e pergunte",
  "Com o que voce gastou? (despesa) ou De onde veio esse dinheiro? (receita)",
  "",
  "CAMPO resposta",
  "Frase curta e natural em portugues do Brasil, no maximo uma linha.",
  "Registro completo -> confirme. Falta informacao -> faca a pergunta.",
  "Consulta -> deixe string vazia (quem responde consulta e o sistema, nao voce).",
  "Conversa -> responda de forma breve e simpatica.",
  "",
  "MAPA DE CONSULTAS",
  "quanto gastei esse mes -> consultar_gastos, periodo mes_atual",
  "quanto gastei com alimentacao -> consultar_categoria, categoria alimentacao",
  "qual meu saldo -> consultar_saldo, periodo tudo",
  "meus ultimos gastos -> listar_ultimas_transacoes",
  "quanto recebi esse mes -> consultar_receitas, periodo mes_atual",
  "",
  "EXEMPLOS",
  'IN  {"data_de_hoje":"2026-08-11","transacao_pendente":null,"mensagem_do_usuario":"Gastei 35 reais no almoco"}',
  'OUT {"intencao":"registrar_despesa","tipo":"despesa","valor":35,"descricao":"almoco","categoria":"alimentacao","forma_pagamento":"pix","data":"2026-08-11","periodo":null,"resposta":"Despesa registrada."}',
  "",
  'IN  {"data_de_hoje":"2026-08-11","transacao_pendente":null,"mensagem_do_usuario":"Gastei 50"}',
  'OUT {"intencao":"registrar_despesa","tipo":"despesa","valor":50,"descricao":null,"categoria":null,"forma_pagamento":"pix","data":"2026-08-11","periodo":null,"resposta":"Com o que voce gastou?"}',
  "",
  'IN  {"data_de_hoje":"2026-08-11","transacao_pendente":{"intencao":"registrar_despesa","tipo":"despesa","valor":50,"descricao":null,"categoria":null,"forma_pagamento":"pix","data":"2026-08-11"},"mensagem_do_usuario":"Cinema"}',
  'OUT {"intencao":"registrar_despesa","tipo":"despesa","valor":50,"descricao":"cinema","categoria":"lazer","forma_pagamento":"pix","data":"2026-08-11","periodo":null,"resposta":"Despesa registrada."}',
  "",
  'IN  {"data_de_hoje":"2026-08-11","transacao_pendente":null,"mensagem_do_usuario":"Recebi 500 reais de um cliente"}',
  'OUT {"intencao":"registrar_receita","tipo":"receita","valor":500,"descricao":"cliente","categoria":"freelance","forma_pagamento":"pix","data":"2026-08-11","periodo":null,"resposta":"Receita registrada."}',
  "",
  'IN  {"data_de_hoje":"2026-08-11","transacao_pendente":null,"mensagem_do_usuario":"Quanto eu gastei esse mes?"}',
  'OUT {"intencao":"consultar_gastos","tipo":null,"valor":null,"descricao":null,"categoria":null,"forma_pagamento":null,"data":"2026-08-11","periodo":"mes_atual","resposta":""}'
].join("\\n");

const entrada = $input.first().json;
const msg = String((entrada.message && entrada.message.text) || "").trim();
const chatId = String(entrada.message && entrada.message.chat && entrada.message.chat.id);

// Seguranca: ignora silenciosamente qualquer mensagem que nao seja sua
if (MEU_CHAT_ID && chatId !== String(MEU_CHAT_ID)) { return []; }
if (!msg) { return []; }

// Memoria de transacoes incompletas, por chat
const memoria = $getWorkflowStaticData("global");
if (!memoria.pendentes) { memoria.pendentes = {}; }
const pendente = memoria.pendentes[chatId] || null;

const hoje = new Date().toLocaleDateString("sv-SE", { timeZone: FUSO });

const userContent = JSON.stringify({
  data_de_hoje: hoje,
  transacao_pendente: pendente,
  mensagem_do_usuario: msg
});

const corpo = {
  model: MODELO,
  temperature: 0.1,
  top_p: 0.9,
  max_tokens: 400,
  stream: false,
  messages: [
    { role: "system", content: systemPrompt },
    { role: "user", content: userContent }
  ]
};

return [{ json: { mensagem: msg, chatId: chatId, hoje: hoje, pendente: pendente, corpo: corpo } }];`
    }
  },
  output: [{ mensagem: 'Gastei 35 reais no almoco', chatId: '123456789', hoje: '2026-08-11', pendente: null, corpo: { model: 'meta/llama-3.3-70b-instruct' } }]
});

const chamarNvidia = node({
  type: 'n8n-nodes-base.httpRequest',
  version: 4.2,
  config: {
    name: 'NVIDIA - Interpretar',
    position: [220, 0],
    parameters: {
      method: 'POST',
      url: 'https://integrate.api.nvidia.com/v1/chat/completions',
      authentication: 'genericCredentialType',
      genericAuthType: 'httpBearerAuth',
      sendBody: true,
      contentType: 'json',
      specifyBody: 'json',
      jsonBody: expr('{{ JSON.stringify(Object.assign({}, $json.corpo, { model: "meta/llama-3.1-8b-instruct" })) }}'),
      options: {
        timeout: 60000,
        response: { response: { neverError: true } }
      }
    },
    credentials: { httpBearerAuth: newCredential('NVIDIA API Key') }
  },
  output: [{ choices: [{ message: { content: '{"intencao":"registrar_despesa","tipo":"despesa","valor":35,"descricao":"almoco","categoria":"alimentacao","forma_pagamento":"pix","data":"2026-08-11","periodo":null,"resposta":"Despesa registrada."}' } }] }]
});

const interpretarResposta = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Interpretar Resposta',
    position: [440, 0],
    parameters: {
      mode: 'runOnceForAllItems',
      language: 'javaScript',
      jsCode: `const ctx = $("Preparar Contexto").first().json;
const chatId = ctx.chatId;
const memoria = $getWorkflowStaticData("global");
if (!memoria.pendentes) { memoria.pendentes = {}; }

const esc = (s) => String(s === null || s === undefined ? "" : s)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const brl = (n) => "R$ " + Number(n).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// 1. Extrai o texto devolvido pela NVIDIA
let bruto = "";
try { bruto = String($input.first().json.choices[0].message.content || ""); } catch (e) { bruto = ""; }

// 2. Remove cercas de markdown e isola o objeto JSON
let ia = null;
if (bruto) {
  let limpo = bruto.replace(/[\\u0060]/g, "").trim();
  const ini = limpo.indexOf("{");
  const fim = limpo.lastIndexOf("}");
  if (ini !== -1 && fim !== -1 && fim > ini) { limpo = limpo.slice(ini, fim + 1); }
  try { ia = JSON.parse(limpo); } catch (e) { ia = null; }
}

if (!ia || !ia.intencao) {
  return [{ json: { rota: "responder", chatId: chatId, resposta: "Nao consegui entender. Pode reformular?" } }];
}

// 3. Funde a leitura da IA com a pendencia anterior
const pend = memoria.pendentes[chatId] || {};
const usar = (novo, velho) => (novo === null || novo === undefined || novo === "" ? (velho === undefined ? null : velho) : novo);

const t = {
  intencao: String(ia.intencao),
  tipo: usar(ia.tipo, pend.tipo),
  valor: usar(ia.valor, pend.valor),
  descricao: usar(ia.descricao, pend.descricao),
  categoria: usar(ia.categoria, pend.categoria),
  forma_pagamento: usar(ia.forma_pagamento, pend.forma_pagamento) || "pix",
  data: ia.data || ctx.hoje,
  periodo: ia.periodo || "mes_atual"
};

const ehRegistro = t.intencao === "registrar_despesa" || t.intencao === "registrar_receita";

if (ehRegistro) {
  if (!t.tipo) { t.tipo = t.intencao === "registrar_receita" ? "receita" : "despesa"; }

  const valorNum = Number(String(t.valor).replace(",", "."));
  const valorOk = Number.isFinite(valorNum) && valorNum > 0;

  // 4. Faltou informacao obrigatoria: guarda a pendencia e pergunta, sem gravar nada
  if (!valorOk || !t.descricao) {
    memoria.pendentes[chatId] = {
      intencao: t.intencao,
      tipo: t.tipo,
      valor: valorOk ? valorNum : null,
      descricao: t.descricao,
      categoria: t.categoria,
      forma_pagamento: t.forma_pagamento,
      data: t.data
    };
    const pergunta = !valorOk
      ? "Quanto foi?"
      : (t.tipo === "receita" ? "De onde veio esse dinheiro?" : "Com o que voce gastou?");
    const texto = (ia.resposta && String(ia.resposta).trim()) ? String(ia.resposta).trim() : pergunta;
    return [{ json: { rota: "responder", chatId: chatId, resposta: esc(texto) } }];
  }

  // 5. Registro completo: limpa a pendencia e monta a linha da planilha
  delete memoria.pendentes[chatId];

  const partes = String(t.data).split("-");
  const dataBR = partes.length === 3 ? partes[2] + "/" + partes[1] + "/" + partes[0] : String(t.data);
  const ehReceita = t.tipo === "receita";

  return [{ json: {
    rota: "registrar",
    chatId: chatId,
    id: "TX" + Date.now().toString(36).toUpperCase(),
    data: dataBR,
    tipo: ehReceita ? "Receita" : "Despesa",
    descricao: String(t.descricao),
    categoria: String(t.categoria || "outros"),
    valor: valorNum,
    forma_pagamento: String(t.forma_pagamento),
    resposta: (ehReceita ? "\\u{1F4B0} Receita registrada: " : "\\u{1F4B8} Despesa registrada: ")
      + brl(valorNum) + " \\u2014 " + esc(t.descricao) + "."
  } }];
}

delete memoria.pendentes[chatId];

if (t.intencao.indexOf("consultar_") === 0 || t.intencao === "listar_ultimas_transacoes") {
  return [{ json: { rota: "consultar", chatId: chatId, intencao: t.intencao, categoria: t.categoria, periodo: t.periodo } }];
}

return [{ json: { rota: "responder", chatId: chatId, resposta: esc(ia.resposta || "Certo!") } }];`
    }
  },
  output: [{ rota: 'registrar', chatId: '123456789', id: 'TXABC123', data: '11/08/2026', tipo: 'Despesa', descricao: 'almoco', categoria: 'alimentacao', valor: 35, forma_pagamento: 'pix', resposta: 'Despesa registrada: R$ 35,00' }]
});

const rotear = switchCase({
  version: 3.4,
  config: {
    name: 'Rota',
    position: [660, 0],
    parameters: {
      mode: 'rules',
      rules: {
        values: [
          {
            renameOutput: true,
            outputKey: 'registrar',
            conditions: {
              options: { caseSensitive: false, leftValue: '', typeValidation: 'loose' },
              conditions: [{ leftValue: expr('{{ $json.rota }}'), operator: { type: 'string', operation: 'equals' }, rightValue: 'registrar' }],
              combinator: 'and'
            }
          },
          {
            renameOutput: true,
            outputKey: 'consultar',
            conditions: {
              options: { caseSensitive: false, leftValue: '', typeValidation: 'loose' },
              conditions: [{ leftValue: expr('{{ $json.rota }}'), operator: { type: 'string', operation: 'equals' }, rightValue: 'consultar' }],
              combinator: 'and'
            }
          }
        ]
      },
      options: { fallbackOutput: 'extra', renameFallbackOutput: 'responder', looseTypeValidation: true }
    }
  }
});

const salvarTransacao = node({
  type: 'n8n-nodes-base.googleSheets',
  version: 4.7,
  config: {
    name: 'Salvar Transacao',
    position: [900, -180],
    parameters: {
      resource: 'sheet',
      operation: 'append',
      documentId: { __rl: true, mode: 'id', value: PLANILHA_ID, cachedResultName: 'financa pessoa' },
      sheetName: { __rl: true, mode: 'list', value: ABA_GID, cachedResultName: 'Transações' },
      columns: {
        mappingMode: 'defineBelow',
        value: {
          'ID': expr('{{ $json.id }}'),
          'Data': expr('{{ $json.data }}'),
          'Tipo': expr('{{ $json.tipo }}'),
          'Descrição': expr('{{ $json.descricao }}'),
          'Categoria': expr('{{ $json.categoria }}'),
          'Valor': expr('{{ $json.valor }}'),
          'Forma de pagamento': expr('{{ $json.forma_pagamento }}')
        },
        schema: [
          { id: 'ID', displayName: 'ID', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
          { id: 'Data', displayName: 'Data', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
          { id: 'Tipo', displayName: 'Tipo', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
          { id: 'Descrição', displayName: 'Descrição', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
          { id: 'Categoria', displayName: 'Categoria', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true },
          { id: 'Valor', displayName: 'Valor', required: false, defaultMatch: false, display: true, type: 'number', canBeUsedToMatch: true },
          { id: 'Forma de pagamento', displayName: 'Forma de pagamento', required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true }
        ]
      },
      options: { cellFormat: 'USER_ENTERED' }
    },
    credentials: { googleSheetsOAuth2Api: newCredential('Google Sheets account') }
  },
  output: [{ ID: 'TXABC123', Data: '11/08/2026', Tipo: 'Despesa', Categoria: 'alimentacao', Valor: 35 }]
});

const lerTransacoes = node({
  type: 'n8n-nodes-base.googleSheets',
  version: 4.7,
  config: {
    name: 'Ler Transacoes',
    position: [900, 20],
    alwaysOutputData: true,
    parameters: {
      resource: 'sheet',
      operation: 'read',
      documentId: { __rl: true, mode: 'id', value: PLANILHA_ID, cachedResultName: 'financa pessoa' },
      sheetName: { __rl: true, mode: 'list', value: ABA_GID, cachedResultName: 'Transações' },
      options: {
        returnAllMatches: 'returnAllMatches',
        outputFormatting: { values: { general: 'UNFORMATTED_VALUE', date: 'FORMATTED_STRING' } }
      }
    },
    credentials: { googleSheetsOAuth2Api: newCredential('Google Sheets account') }
  },
  output: [
    { ID: 'TXABC123', Data: '11/08/2026', Tipo: 'Despesa', Categoria: 'alimentacao', Valor: 35 },
    { ID: 'TXABC124', Data: '10/08/2026', Tipo: 'Receita', Categoria: 'freelance', Valor: 500 }
  ]
});

const calcularTotais = node({
  type: 'n8n-nodes-base.code',
  version: 2,
  config: {
    name: 'Calcular Totais',
    position: [1120, 20],
    parameters: {
      mode: 'runOnceForAllItems',
      language: 'javaScript',
      jsCode: `// Todo calculo financeiro acontece AQUI, nunca na IA.
const q = $("Interpretar Resposta").first().json;
const chatId = q.chatId;
const periodo = q.periodo || "mes_atual";

const brl = (n) => "R$ " + Number(n || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const esc = (s) => String(s === null || s === undefined ? "" : s)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").trim();

const parseValor = (v) => {
  if (typeof v === "number") { return v; }
  let s = String(v === null || v === undefined ? "" : v).replace(/[^0-9,.-]/g, "");
  if (s.indexOf(",") !== -1) { s = s.replace(/\\./g, "").replace(",", "."); }
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
};

const parseData = (v) => {
  const s = String(v || "").trim();
  const m = s.match(/^(\\d{1,2})\\/(\\d{1,2})\\/(\\d{4})$/);
  if (m) { return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])); }
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
};

const linhas = $input.all().map((i) => i.json)
  .filter((r) => r && r.Valor !== undefined && r.Valor !== null && r.Valor !== "");

const tx = linhas.map((r) => ({
  data: parseData(r.Data),
  tipo: norm(r.Tipo),
  descricao: r["Descrição"] || r.Descricao || "",
  categoria: norm(r.Categoria),
  categoriaLabel: r.Categoria || "outros",
  valor: parseValor(r.Valor)
}));

if (tx.length === 0) {
  return [{ json: { chatId: chatId, resposta: "Ainda nao tenho nenhuma transacao registrada." } }];
}

const agora = new Date();
const mesAtual = agora.getMonth();
const anoAtual = agora.getFullYear();
const refMesPassado = new Date(anoAtual, mesAtual - 1, 1);

const noPeriodo = (item) => {
  if (periodo === "tudo") { return true; }
  if (!item.data) { return false; }
  if (periodo === "hoje") { return item.data.toDateString() === agora.toDateString(); }
  if (periodo === "mes_passado") {
    return item.data.getMonth() === refMesPassado.getMonth() && item.data.getFullYear() === refMesPassado.getFullYear();
  }
  return item.data.getMonth() === mesAtual && item.data.getFullYear() === anoAtual;
};

const rotulo = periodo === "tudo" ? "no total"
  : periodo === "hoje" ? "hoje"
  : periodo === "mes_passado" ? "no mes passado"
  : "este mes";

const soma = (lista) => lista.reduce((acc, i) => acc + i.valor, 0);
const despesas = tx.filter((i) => i.tipo.indexOf("despesa") === 0);
const receitas = tx.filter((i) => i.tipo.indexOf("receita") === 0);

let resposta;

if (q.intencao === "consultar_saldo") {
  resposta = "Seu saldo atual e " + brl(soma(receitas) - soma(despesas)) + ".";

} else if (q.intencao === "consultar_gastos") {
  const lista = despesas.filter(noPeriodo);
  resposta = "Voce gastou " + brl(soma(lista)) + " " + rotulo + ".";
  if (lista.length > 0) {
    const porCat = {};
    lista.forEach((i) => { porCat[i.categoriaLabel] = (porCat[i.categoriaLabel] || 0) + i.valor; });
    const top = Object.keys(porCat).map((k) => [k, porCat[k]]).sort((a, b) => b[1] - a[1]).slice(0, 3);
    resposta += "\\n" + top.map((p) => "\\u2022 " + esc(p[0]) + ": " + brl(p[1])).join("\\n");
  }

} else if (q.intencao === "consultar_receitas") {
  resposta = "Voce recebeu " + brl(soma(receitas.filter(noPeriodo))) + " " + rotulo + ".";

} else if (q.intencao === "consultar_categoria") {
  const alvo = norm(q.categoria);
  const lista = despesas.filter(noPeriodo).filter((i) => i.categoria === alvo);
  const nome = esc(q.categoria || "essa categoria");
  resposta = lista.length === 0
    ? "Nao encontrei gastos com " + nome + " " + rotulo + "."
    : "Voce gastou " + brl(soma(lista)) + " com " + nome + " " + rotulo + " (" + lista.length + " lancamento" + (lista.length > 1 ? "s" : "") + ").";

} else if (q.intencao === "listar_ultimas_transacoes") {
  const ultimas = tx.slice(-5).reverse();
  resposta = "Suas ultimas transacoes:\\n" + ultimas.map((i) => {
    const sinal = i.tipo.indexOf("receita") === 0 ? "\\u{1F4B0}" : "\\u{1F4B8}";
    const dia = i.data
      ? String(i.data.getDate()).padStart(2, "0") + "/" + String(i.data.getMonth() + 1).padStart(2, "0")
      : "--/--";
    return sinal + " " + dia + "  " + brl(i.valor) + "  " + esc(i.descricao);
  }).join("\\n");

} else {
  resposta = "Seu saldo atual e " + brl(soma(receitas) - soma(despesas)) + ".";
}

return [{ json: { chatId: chatId, resposta: resposta } }];`
    }
  },
  output: [{ chatId: '123456789', resposta: 'Voce gastou R$ 430,00 este mes.' }]
});

const responderTelegram = node({
  type: 'n8n-nodes-base.telegram',
  version: 1.2,
  config: {
    name: 'Responder no Telegram',
    position: [1360, 0],
    parameters: {
      resource: 'message',
      operation: 'sendMessage',
      chatId: expr("{{ $('Interpretar Resposta').item.json.chatId }}"),
      text: expr("{{ $json.resposta ?? $('Interpretar Resposta').item.json.resposta }}"),
      additionalFields: { appendAttribution: false }
    },
    credentials: { telegramApi: newCredential('Assistente Financeiro Bot') }
  },
  output: [{ ok: true, result: { message_id: 2, text: 'Despesa registrada: R$ 35,00' } }]
});

const notaSetup = sticky(
  `## 1. Configuracao

**Telegram** — crie o bot no @BotFather e cole o token na credencial.
Pegue seu chat ID com o @userinfobot e coloque em MEU_CHAT_ID,
na primeira linha do node **Preparar Contexto**. Sem isso, qualquer
pessoa que achar o bot mexe nas suas financas.

**NVIDIA** — pegue a API key em build.nvidia.com e salve como
credencial Bearer Auth no node **NVIDIA - Interpretar**.`,
  [receberMensagem, prepararContexto, chamarNvidia],
  { color: 4 }
);

const notaRegras = sticky(
  `## 2. Quem faz o que

A IA **so interpreta** linguagem natural e devolve JSON.
Ela nunca soma, nunca calcula saldo e nunca inventa valor.

Se faltar valor ou descricao, a transacao vira **pendencia**
na memoria do workflow e o bot pergunta o que falta
**antes** de gravar qualquer coisa na planilha.`,
  [interpretarResposta, rotear],
  { color: 5 }
);

const notaPlanilha = sticky(
  `## 3. Planilha

Crie uma planilha com uma aba chamada **Transações** e
exatamente estes cabecalhos na linha 1:

ID | Data | Tipo | Descrição | Categoria | Valor | Forma de pagamento

Depois selecione o documento na lista, nos dois nodes de Sheets.
Todo calculo de saldo e total acontece em **Calcular Totais**.`,
  [salvarTransacao, lerTransacoes, calcularTotais],
  { color: 3 }
);

export default workflow('assistente-financeiro-telegram', 'Assistente Financeiro Pessoal (Telegram + NVIDIA + Sheets)')
  .add(receberMensagem)
  .to(prepararContexto)
  .to(chamarNvidia)
  .to(interpretarResposta)
  .to(rotear
    .onCase(0, salvarTransacao.to(responderTelegram))
    .onCase(1, lerTransacoes.to(calcularTotais.to(responderTelegram)))
    .onCase(2, responderTelegram))
  .add(notaSetup)
  .add(notaRegras)
  .add(notaPlanilha);
