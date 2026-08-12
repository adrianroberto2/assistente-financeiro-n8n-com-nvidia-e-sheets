#!/usr/bin/env python3
"""
Troca identificadores pessoais do export do n8n por placeholders.

O export do workflow nao contem segredos — token do Telegram e API key ficam
nas credenciais do n8n, fora do arquivo. Mas contem o ID da sua planilha, o seu
chat ID do Telegram e o endereco da sua instancia. Num repositorio publico,
isso nao precisa estar la.

Uso:
    py scripts/sanitizar-export.py workflow/assistente-financeiro.json

Escreve o resultado por cima do proprio arquivo e mostra o que trocou.
"""

import io
import json
import re
import sys

PLACEHOLDER_PLANILHA = "SEU_ID_DE_PLANILHA_AQUI"
PLACEHOLDER_CHAT = "SEU_CHAT_ID_AQUI"
PLACEHOLDER_HOST = "seu-n8n.exemplo.com"

# ID de planilha do Google: 40+ caracteres de letras, numeros, hifen e underline
RE_PLANILHA = re.compile(r"\b[A-Za-z0-9_-]{40,}\b")
# chat ID do Telegram: 9 a 12 digitos seguidos
RE_CHAT = re.compile(r"\b\d{9,12}\b")
# qualquer host que nao seja de servico publico conhecido
RE_HOST = re.compile(r"https?://[A-Za-z0-9.-]*easypanel[A-Za-z0-9.-]*")

PRESERVAR = ("integrate.api.nvidia.com", "docs.google.com", "api.telegram.org")


def sanitizar(texto: str) -> tuple[str, dict]:
    contagem = {"planilha": 0, "chat": 0, "host": 0}

    def troca_host(m):
        contagem["host"] += 1
        return "https://" + PLACEHOLDER_HOST

    def troca_planilha(m):
        if any(p in m.group(0) for p in PRESERVAR):
            return m.group(0)
        contagem["planilha"] += 1
        return PLACEHOLDER_PLANILHA

    def troca_chat(m):
        contagem["chat"] += 1
        return PLACEHOLDER_CHAT

    texto = RE_HOST.sub(troca_host, texto)
    texto = RE_PLANILHA.sub(troca_planilha, texto)
    texto = RE_CHAT.sub(troca_chat, texto)
    return texto, contagem


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)

    caminho = sys.argv[1]
    bruto = io.open(caminho, encoding="utf-8").read()

    try:
        json.loads(bruto)
    except json.JSONDecodeError as e:
        print(f"ERRO: {caminho} nao e um JSON valido ({e})")
        sys.exit(1)

    limpo, contagem = sanitizar(bruto)

    try:
        json.loads(limpo)
    except json.JSONDecodeError as e:
        print(f"ERRO: a substituicao quebrou o JSON ({e}). Nada foi gravado.")
        sys.exit(1)

    io.open(caminho, "w", encoding="utf-8").write(limpo)

    print(f"{caminho} sanitizado:")
    print(f"  IDs de planilha  -> {contagem['planilha']}")
    print(f"  chat IDs         -> {contagem['chat']}")
    print(f"  enderecos do n8n -> {contagem['host']}")
    print()
    print("Confira o resultado antes de commitar. Quem for usar o workflow precisa")
    print("trocar os placeholders pelos proprios valores depois de importar.")


if __name__ == "__main__":
    main()
