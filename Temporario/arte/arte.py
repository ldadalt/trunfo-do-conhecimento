#!/usr/bin/env python3
"""
Baixa obras de arte famosas (imagem em alta resolução + metadados) usando
Wikidata (dados estruturados) + Wikimedia Commons (arquivo de imagem).

Como funciona:
    1. Lê a lista de obras em obras_famosas.json (titulo + artista)
    2. Busca cada título no Wikidata e confere se o criador bate com o artista esperado
    3. Extrai do Wikidata: ano da obra, movimento/estilo, museu/coleção, nome do arquivo no Commons
    4. Baixa a imagem em alta resolução direto do Commons
    5. Salva um .json de metadados ao lado de cada imagem, + um obras.csv consolidado

IMPORTANTE: obras protegidas por direitos autorais (ex: a maioria de Picasso, Dalí,
Magritte, Hopper) normalmente NÃO têm imagem livre no Wikidata — o script vai
reportá-las como falha automaticamente. Isso é esperado e é o comportamento
correto para um projeto comercial: só baixa o que é seguro usar.

Uso:
    python baixar_obras_arte.py
    python baixar_obras_arte.py --largura 1600
    python baixar_obras_arte.py --lista minhas_obras.json --saida minhas_imagens
"""

import argparse
import csv
import json
import os
import time
import unicodedata
import urllib.parse
import urllib.request

WIKIDATA_API = "https://www.wikidata.org/w/api.php"
COMMONS_FILEPATH = "https://commons.wikimedia.org/wiki/Special:FilePath/{arquivo}?width={largura}"

# Formato exigido pela política da Wikimedia: <nome>/<versão> (<contato real: email, URL ou usuário wiki>)
# Troque o e-mail abaixo pelo seu — sem contato válido, a Wikimedia pode tratar o script
# como "mal comportado" e aplicar limites mais agressivos.
HEADERS = {"User-Agent": "ColecaoObrasArteJogo/1.0 (SEU_EMAIL_AQUI@exemplo.com)"}

# Propriedades do Wikidata usadas
P_IMAGEM = "P18"
P_CRIADOR = "P170"
P_DATA_CRIACAO = "P571"   # inception
P_MOVIMENTO = "P135"
P_COLECAO = "P195"


def normalizar(texto):
    """Remove acentos e baixa a caixa, pra comparar nomes com mais tolerância."""
    if not texto:
        return ""
    nfkd = unicodedata.normalize("NFKD", texto)
    sem_acento = "".join(c for c in nfkd if not unicodedata.combining(c))
    return sem_acento.lower().strip()


INTERVALO_MINIMO_ENTRE_CHAMADAS = 1.0  # segundos — a Wikimedia pede no mínimo isso entre requests
_ultima_chamada = [0.0]


def chamada_api(params, tentativas=6):
    """Chama a API do Wikidata respeitando rate limit e reenviando em caso de 429."""
    params = dict(params)
    params["format"] = "json"
    url = WIKIDATA_API + "?" + urllib.parse.urlencode(params)

    for tentativa in range(1, tentativas + 1):
        # espera o intervalo mínimo desde a última chamada, pra qualquer endpoint
        agora = time.time()
        espera = INTERVALO_MINIMO_ENTRE_CHAMADAS - (agora - _ultima_chamada[0])
        if espera > 0:
            time.sleep(espera)

        req = urllib.request.Request(url, headers=HEADERS)
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                _ultima_chamada[0] = time.time()
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            _ultima_chamada[0] = time.time()
            if e.code == 429 or e.code >= 500:
                retry_after = e.headers.get("Retry-After") if e.headers else None
                try:
                    espera_extra = float(retry_after) if retry_after else None
                except ValueError:
                    espera_extra = None
                if espera_extra is None:
                    espera_extra = min(60, max(5, 2 ** tentativa))  # mínimo 5s, conforme recomendação da Wikimedia
                print(f"\n  [aviso] {e.code} recebido, esperando {espera_extra:.0f}s antes de tentar de novo (tentativa {tentativa}/{tentativas})...")
                time.sleep(espera_extra)
                continue
            raise
    raise RuntimeError(f"Falhou após {tentativas} tentativas (rate limit persistente): {url}")


def buscar_candidatos(titulo):
    """Busca itens no Wikidata cujo nome combina com o título da obra."""
    dados = chamada_api({
        "action": "wbsearchentities",
        "search": titulo,
        "language": "en",
        "type": "item",
        "limit": 6,
    })
    return [item["id"] for item in dados.get("search", [])]


def obter_entidades(qids):
    """Busca várias entidades de uma vez (até 50 ids por chamada), economizando requests."""
    qids = [q for q in qids if q]
    if not qids:
        return {}
    resultado = {}
    tamanho_lote = 50
    for i in range(0, len(qids), tamanho_lote):
        lote = qids[i:i + tamanho_lote]
        dados = chamada_api({
            "action": "wbgetentities",
            "ids": "|".join(lote),
            "props": "claims|labels",
            "languages": "en",
        })
        resultado.update(dados.get("entities", {}))
    return resultado


def obter_entidade(qid):
    return obter_entidades([qid]).get(qid)


def pegar_valor_simples(claims, propriedade):
    """Pega o primeiro valor 'simples' (string/quantidade) de uma propriedade."""
    if propriedade not in claims:
        return None
    try:
        return claims[propriedade][0]["mainsnak"]["datavalue"]["value"]
    except (KeyError, IndexError):
        return None


def pegar_qid_referenciado(claims, propriedade):
    """Pega o QID referenciado por uma propriedade (ex: criador, coleção, movimento)."""
    valor = pegar_valor_simples(claims, propriedade)
    if isinstance(valor, dict):
        return valor.get("id")
    return None


def obter_rotulos(qids, cache_rotulos):
    """Busca o nome legível (label) de vários QIDs de uma vez, com cache."""
    faltando = [q for q in set(qids) if q and q not in cache_rotulos]
    if faltando:
        entidades = obter_entidades(faltando)
        for qid in faltando:
            entidade = entidades.get(qid)
            rotulo = None
            if entidade:
                rotulo = entidade.get("labels", {}).get("en", {}).get("value")
            cache_rotulos[qid] = rotulo
    return {q: cache_rotulos.get(q) for q in qids}


def obter_rotulo(qid, cache_rotulos):
    return obter_rotulos([qid], cache_rotulos).get(qid)


def encontrar_obra(titulo, artista, cache_rotulos):
    """Encontra o QID mais provável para a obra, conferindo o artista."""
    candidatos = buscar_candidatos(titulo)
    if not candidatos:
        return None, None

    entidades = obter_entidades(candidatos)  # 1 chamada em lote pra todos os candidatos
    artista_norm = normalizar(artista)

    # Só interessam candidatos que já têm imagem livre
    candidatos_com_imagem = [
        (qid, entidades[qid]) for qid in candidatos
        if qid in entidades and P_IMAGEM in entidades[qid].get("claims", {})
    ]
    if not candidatos_com_imagem:
        return None, None

    # Busca os rótulos de todos os criadores de uma vez só (1 chamada em lote)
    criador_qids = [
        pegar_qid_referenciado(ent.get("claims", {}), P_CRIADOR)
        for _, ent in candidatos_com_imagem
    ]
    rotulos_criadores = obter_rotulos(criador_qids, cache_rotulos)

    for (qid, entidade), criador_qid in zip(candidatos_com_imagem, criador_qids):
        criador_nome = rotulos_criadores.get(criador_qid)
        if criador_nome and artista_norm and artista_norm in normalizar(criador_nome):
            return qid, entidade

    # Se não confirmou o artista, usa o primeiro candidato com imagem como palpite
    return candidatos_com_imagem[0]


def extrair_metadados(entidade, cache_rotulos):
    claims = entidade.get("claims", {})

    arquivo_imagem = pegar_valor_simples(claims, P_IMAGEM)

    data_criacao = pegar_valor_simples(claims, P_DATA_CRIACAO)
    ano = None
    if isinstance(data_criacao, dict) and data_criacao.get("time"):
        # formato Wikidata: "+1889-06-01T00:00:00Z"
        ano = data_criacao["time"][1:5]

    movimento_qid = pegar_qid_referenciado(claims, P_MOVIMENTO)
    colecao_qid = pegar_qid_referenciado(claims, P_COLECAO)
    rotulos = obter_rotulos([movimento_qid, colecao_qid], cache_rotulos)
    movimento = rotulos.get(movimento_qid)
    colecao = rotulos.get(colecao_qid)

    return {
        "arquivo_imagem": arquivo_imagem,
        "ano": ano,
        "movimento": movimento,
        "colecao_museu": colecao,
    }


def baixar_imagem(arquivo_imagem, destino, largura, tentativas=6):
    nome_codificado = urllib.parse.quote(arquivo_imagem.replace(" ", "_"))
    url = COMMONS_FILEPATH.format(arquivo=nome_codificado, largura=largura)

    for tentativa in range(1, tentativas + 1):
        agora = time.time()
        espera = INTERVALO_MINIMO_ENTRE_CHAMADAS - (agora - _ultima_chamada[0])
        if espera > 0:
            time.sleep(espera)

        req = urllib.request.Request(url, headers=HEADERS)
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                _ultima_chamada[0] = time.time()
                conteudo = resp.read()
            with open(destino, "wb") as f:
                f.write(conteudo)
            return
        except urllib.error.HTTPError as e:
            _ultima_chamada[0] = time.time()
            if e.code == 429 or e.code >= 500:
                retry_after = e.headers.get("Retry-After") if e.headers else None
                try:
                    espera_extra = float(retry_after) if retry_after else None
                except ValueError:
                    espera_extra = None
                if espera_extra is None:
                    espera_extra = min(60, max(5, 2 ** tentativa))
                print(f"\n  [aviso] {e.code} no download, esperando {espera_extra:.0f}s (tentativa {tentativa}/{tentativas})...")
                time.sleep(espera_extra)
                continue
            raise
    raise RuntimeError(f"Falhou após {tentativas} tentativas ao baixar imagem: {url}")


def slug(texto):
    texto = normalizar(texto)
    texto = "".join(c if c.isalnum() else "_" for c in texto)
    while "__" in texto:
        texto = texto.replace("__", "_")
    return texto.strip("_")


def main():
    parser = argparse.ArgumentParser(description="Baixa obras de arte famosas com metadados (Wikidata + Commons)")
    parser.add_argument("--lista", default="obras_famosas.json", help="Arquivo JSON com a lista de obras (titulo + artista)")
    parser.add_argument("--saida", default="obras", help="Pasta de destino")
    parser.add_argument("--largura", type=int, default=1600, help="Largura da imagem em pixels")
    args = parser.parse_args()

    with open(args.lista, "r", encoding="utf-8") as f:
        obras = json.load(f)

    os.makedirs(args.saida, exist_ok=True)
    cache_rotulos = {}

    sucesso = 0
    falhas = []
    linhas_csv = []

    for i, obra in enumerate(obras, start=1):
        titulo = obra["titulo"]
        artista = obra["artista"]
        print(f"[{i}/{len(obras)}] {titulo} ({artista}) ...", end=" ")

        try:
            qid, entidade = encontrar_obra(titulo, artista, cache_rotulos)
            if not entidade:
                print("SEM IMAGEM LIVRE (provável copyright) — pulado")
                falhas.append((titulo, artista, "sem imagem livre no Wikidata"))
                continue

            meta = extrair_metadados(entidade, cache_rotulos)
            if not meta["arquivo_imagem"]:
                print("SEM IMAGEM LIVRE — pulado")
                falhas.append((titulo, artista, "sem imagem livre no Wikidata"))
                continue

            nome_base = slug(f"{titulo}_{artista}")
            extensao = os.path.splitext(meta["arquivo_imagem"])[1] or ".jpg"
            caminho_imagem = os.path.join(args.saida, f"{nome_base}{extensao}")
            caminho_json = os.path.join(args.saida, f"{nome_base}.json")

            baixar_imagem(meta["arquivo_imagem"], caminho_imagem, args.largura)

            registro = {
                "titulo": titulo,
                "artista": artista,
                "ano": meta["ano"],
                "movimento_estilo": meta["movimento"],
                "colecao_museu": meta["colecao_museu"],
                "wikidata_qid": qid,
                "arquivo_imagem": os.path.basename(caminho_imagem),
            }
            with open(caminho_json, "w", encoding="utf-8") as f:
                json.dump(registro, f, ensure_ascii=False, indent=2)

            linhas_csv.append(registro)
            sucesso += 1
            print(f"OK -> {caminho_imagem}")

        except Exception as e:
            falhas.append((titulo, artista, str(e)))
            print(f"FALHOU: {e}")

    # Consolida tudo num CSV único
    if linhas_csv:
        caminho_csv = os.path.join(args.saida, "obras.csv")
        with open(caminho_csv, "w", newline="", encoding="utf-8") as f:
            campos = ["titulo", "artista", "ano", "movimento_estilo", "colecao_museu", "wikidata_qid", "arquivo_imagem"]
            writer = csv.DictWriter(f, fieldnames=campos)
            writer.writeheader()
            writer.writerows(linhas_csv)

    print(f"\nConcluído: {sucesso} baixadas, {len(falhas)} falharam/puladas.")
    if falhas:
        print("\nFalharam ou não têm imagem livre (revisar manualmente se quiser):")
        for titulo, artista, motivo in falhas:
            print(f"  - {titulo} ({artista}): {motivo}")


if __name__ == "__main__":
    main()