# Trunfo do Conhecimento — MVP Web

MVP jogável no navegador do jogo de memória estilo Super Trunfo descrito no GDD. Vanilla HTML/CSS/JS (sem build step), pronto para Firebase Hosting + Firestore. Serve para validar mecânica, schema de conteúdo e retenção antes de investir na versão Godot/Play Store.

## Rodando localmente

```bash
npx serve public -l 5000
```

Depois abra `http://localhost:5000`. Não precisa de Node/build — é só um servidor estático servindo arquivos.

Sem Firebase configurado, o jogo funciona 100% em modo local (ranking salvo no `localStorage`, sem ranking global).

## Configurando o Firebase

Projeto já conectado: `game-memoria-c08e0` (config em [`public/js/firebase.js`](public/js/firebase.js) e `.firebaserc`).

Login é **opcional** — o jogo funciona 100% sem login (modo convidado). A conta (Google / e-mail / telefone) serve só para manter apelido, conquistas e ranking sincronizados entre aparelhos: ao entrar, a conta convidado é "promovida" para a conta real (mesmo `uid`, mesmo histórico).

Pendências no [Console do Firebase](https://console.firebase.google.com/project/game-memoria-c08e0):

1. **Authentication > Sign-in method > Anônimo → ativar.** Sem isso, quem joga sem logar não consegue enviar score pro ranking global (o jogo não quebra, só fica sem esse recurso — vi o aviso `auth/admin-restricted-operation` no console ao testar).
2. **Firestore Database** → criar o banco (modo produção) se ainda não existir, e rodar `firebase deploy --only firestore:rules,firestore:indexes` (regras já estão em `firestore.rules`).
3. **Authentication > Settings > Authorized domains** → confirme que `localhost` está lá (padrão) e, depois do deploy, adicione o domínio do Firebase Hosting (normalmente já entra automático por ser o mesmo projeto).
4. Login por telefone usa reCAPTCHA invisível — funciona em `localhost` e no domínio de produção sem configuração extra.

## Deploy

```bash
npm install -g firebase-tools   # se ainda não tiver
firebase login
firebase deploy --only firestore:rules,firestore:indexes
firebase deploy --only hosting
```

## Estrutura

```
public/
  index.html          # telas: menu, config, jogo, resultado, ranking, conquistas
  css/style.css
  js/
    main.js            # orquestração de telas e eventos
    game.js             # lógica do grid, flip, score
    data.js              # carrega categorias (JSON)
    firebase.js           # Firestore + Auth anônima (degrada bem se não configurado)
    storage.js              # localStorage: ranking local, conquistas, apelido
    share.js                  # gera card de resultado (canvas) para compartilhar
    prng.js                    # RNG determinístico (usado no Desafio Diário)
  data/
    elementos_quimicos.json
    corpo_humano.json
    astronomia.json
firebase.json
firestore.rules
firestore.indexes.json
```

## Conteúdo (fichas técnicas)

Os dados das 3 categorias do MVP (seção 3.1 do GDD) estão em `public/data/*.json`, seguindo o schema da seção 5. **Os valores foram preenchidos com base em conhecimento geral e precisam de checagem contra fontes primárias (NASA, bases científicas abertas etc.) antes de qualquer lançamento real**, conforme a nota de verificação do GDD.

Carta B de Elementos Químicos, Corpo Humano e Astronomia ainda é texto (placeholder) — a arte final entra na Fase 4 do cronograma.

### Categorias extras (adiantadas do roadmap pós-MVP, só para teste)

Duas categorias da seção 3.2 do GDD já foram adicionadas nesta versão de teste, com imagem de verdade na Carta B:

- **Países e Bandeiras** (`data/paises_bandeiras.json` + `data/bandeiras/*.svg`) — 250 países, nome em português + bandeira via [FlagCDN](https://flagcdn.com) (bandeiras não são protegidas por direitos autorais). Capital e continente vêm do dataset aberto [mledoze/countries](https://github.com/mledoze/countries) — capital ainda em inglês/grafia local (ex: "Tokyo"), não traduzida.
- **Obras de Arte Clássicas** (`data/obras_arte.json` + `data/obras/*.jpg`) — 173 obras, via Wikidata + Wikimedia Commons, script em `Temporario/arte/arte.py`. **O script só baixa obras com licença livre no Wikidata/Commons** (a maioria de Picasso, Dalí, Magritte etc. é pulada automaticamente por não ter imagem livre). Ainda assim, 2 obras do Magritte que apareceram como "livres" foram excluídas manualmente por precaução (ele morreu em 1967, ainda protegido na maioria dos países) — **antes de qualquer lançamento público, vale uma checagem manual da lista completa**, já que o Wikimedia Commons pode ocasionalmente classificar errado. Imagens foram redimensionadas (máx. 700px, JPEG) e caíram de 170MB para ~14MB.

Os scripts originais (`arte.py`, `baixar_bandeiras.py`) ficam em `Temporario/`, fora de `public/`, e podem ser rodados de novo a qualquer momento para atualizar/expandir essas categorias.

## O que este MVP cobre do GDD

- Grid configurável (4x4 até 6x6)
- Lógica de associação assimétrica (Carta A ≠ Carta B, mesmo par)
- Timer, contagem de erros, combo, score
- Ranking local (por tema + tamanho de grade) e ranking global via Firestore
- Desafio Diário (grid/tema/layout determinístico pela data, igual para todo mundo)
- Card de resultado compartilhável (gerado em canvas, sem upload a terceiros)
- Conquistas simples

## O que fica para depois (Godot / pós-MVP)

Monetização (AdMob, IAP), loja de temas, submissão às lojas — tudo isso é específico do app nativo mobile e não faz parte deste MVP web (ver seção 7 do GDD sobre o motivo).
