#!/usr/bin/env python3
"""
Baixa as bandeiras de todos os países (ou de uma lista específica) usando o FlagCDN.

Uso:
    python baixar_bandeiras.py                 # baixa TODAS as bandeiras (SVG, melhor qualidade)
    python baixar_bandeiras.py --formato png --largura w2560   # PNG em alta resolução
    python baixar_bandeiras.py --paises br us jp de             # baixa só alguns países (código ISO)

Fonte (única, tudo do FlagCDN):
    - Lista de países + códigos ISO: https://flagcdn.com/en/codes.json
    - Imagens das bandeiras: https://flagcdn.com
"""

import argparse
import os
import sys
import time
import urllib.request
import json

FLAGCDN_CODES_URL = "https://flagcdn.com/en/codes.json"
FLAGCDN_SVG = "https://flagcdn.com/{code}.svg"
FLAGCDN_PNG = "https://flagcdn.com/{largura}/{code}.png"


def obter_lista_paises():
    """Retorna lista de tuplas (codigo_iso2_minusculo, nome_do_pais), usando o próprio FlagCDN."""
    print("Buscando lista de códigos em flagcdn.com ...")
    req = urllib.request.Request(FLAGCDN_CODES_URL, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        dados = json.loads(resp.read().decode("utf-8"))
        # formato: {"br": "Brazil", "us": "United States", ...}

    paises = [(codigo.lower(), nome) for codigo, nome in dados.items()]
    paises.sort(key=lambda x: x[1])
    return paises


def baixar_arquivo(url, destino):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        conteudo = resp.read()
    with open(destino, "wb") as f:
        f.write(conteudo)


def main():
    parser = argparse.ArgumentParser(description="Baixa bandeiras de países via FlagCDN")
    parser.add_argument("--formato", choices=["svg", "png"], default="svg",
                         help="Formato do arquivo (svg = vetorial, sempre nítido; png = raster)")
    parser.add_argument("--largura", default="w2560",
                         help="Largura do PNG (ex: w20, w40, w80, w160, w320, w640, w1280, w2560). Ignorado se --formato svg")
    parser.add_argument("--paises", nargs="*", default=None,
                         help="Códigos ISO2 específicos (ex: br us jp). Se omitido, baixa TODOS")
    parser.add_argument("--saida", default="bandeiras",
                         help="Pasta de destino")
    args = parser.parse_args()

    os.makedirs(args.saida, exist_ok=True)

    if args.paises:
        # usuário passou lista manual — não precisa nem consultar a API de países
        lista = [(c.lower(), c.upper()) for c in args.paises]
    else:
        lista = obter_lista_paises()

    print(f"Total de bandeiras a baixar: {len(lista)}\n")

    sucesso = 0
    falhas = []

    for codigo, nome in lista:
        if args.formato == "svg":
            url = FLAGCDN_SVG.format(code=codigo)
            destino = os.path.join(args.saida, f"{codigo}.svg")
        else:
            url = FLAGCDN_PNG.format(largura=args.largura, code=codigo)
            destino = os.path.join(args.saida, f"{codigo}.png")

        try:
            baixar_arquivo(url, destino)
            sucesso += 1
            print(f"[OK] {nome} ({codigo}) -> {destino}")
        except Exception as e:
            falhas.append((codigo, nome, str(e)))
            print(f"[FALHOU] {nome} ({codigo}): {e}")

        time.sleep(0.05)  # gentileza com o servidor

    print(f"\nConcluído: {sucesso} baixadas, {len(falhas)} falharam.")
    if falhas:
        print("Falhas:")
        for codigo, nome, erro in falhas:
            print(f"  - {nome} ({codigo}): {erro}")


if __name__ == "__main__":
    main()