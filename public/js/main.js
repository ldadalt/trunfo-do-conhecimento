import { listarCategorias, getCategoria, carregarCategoria } from "./data.js";
import { Game, GRIDS, getGridDef } from "./game.js";
import { seedFromString, mulberry32 } from "./prng.js";
import {
  getApelido, setApelido, getLocalRanking, addLocalRanking, getBestLocal,
  getConquistas, unlockConquista, setUltimoDesafioDiario,
} from "./storage.js";
import { formatarTempo, gerarCardResultado, compartilharResultado } from "./share.js";
import {
  isFirebaseConfigured, submitScore, fetchTopScores, submitDailyScore, fetchDailyTopScores,
  onAuthChange, loginComGoogle, loginComEmail, enviarCodigoTelefone, confirmarCodigoTelefone, logout,
} from "./firebase.js";

const ACHIEVEMENTS = [
  { id: "primeira_partida", nome: "Primeiros Passos", desc: "Complete sua primeira partida", emoji: "🎉" },
  { id: "sem_erros", nome: "Memória de Elefante", desc: "Complete uma partida sem nenhum erro", emoji: "🐘" },
  { id: "combo_5", nome: "Em Chamas", desc: "Consiga um combo de 5 acertos seguidos", emoji: "🔥" },
  { id: "recorde_pessoal", nome: "Superação", desc: "Bata seu recorde pessoal em um tema", emoji: "🏅" },
  { id: "desafio_diario", nome: "Compromisso Diário", desc: "Complete o Desafio Diário", emoji: "📅" },
];

const FICHA_LABELS = {
  numero_atomico: "Nº atômico",
  ponto_fusao: "Ponto de fusão",
  categoria: "Categoria",
  sistema: "Sistema",
  funcao: "Função",
  distancia_do_sol: "Distância do Sol",
  temperatura_media: "Temperatura média",
  tipo: "Tipo",
  capital: "Capital",
  continente: "Continente",
  sub_regiao: "Sub-região",
  artista: "Artista",
  ano: "Ano",
  movimento_estilo: "Movimento/Estilo",
  colecao_museu: "Coleção/Museu",
};

function rotuloFicha(chave) {
  return FICHA_LABELS[chave] || chave.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

const FICHA_ICONES = {
  capital: { icone: "📍", cor: "#3b82f6" },
  continente: { icone: "🗺️", cor: "#22c55e" },
  sub_regiao: { icone: "🧭", cor: "#f97316" },
  numero_atomico: { icone: "⚛️", cor: "#3b82f6" },
  ponto_fusao: { icone: "🔥", cor: "#ef4444" },
  categoria: { icone: "🏷️", cor: "#f97316" },
  sistema: { icone: "🩺", cor: "#3b82f6" },
  funcao: { icone: "⚙️", cor: "#22c55e" },
  distancia_do_sol: { icone: "📏", cor: "#3b82f6" },
  temperatura_media: { icone: "🌡️", cor: "#ef4444" },
  tipo: { icone: "🏷️", cor: "#f97316" },
  artista: { icone: "🖌️", cor: "#3b82f6" },
  ano: { icone: "📅", cor: "#f97316" },
  movimento_estilo: { icone: "🎭", cor: "#22c55e" },
  colecao_museu: { icone: "🏛️", cor: "#a855f7" },
};

function iconeFicha(chave) {
  return FICHA_ICONES[chave] || { icone: "•", cor: "#6b7280" };
}

const state = {
  temaSelecionado: null,
  gridSelecionado: "4x4",
  temaRanking: null,
  gridRanking: "4x4",
  rankingAba: "local",
  diario: false,
  dailyDate: null,
  temaNome: "",
  game: null,
  timerId: null,
  aguardando: false,
  focoTimeoutId: null,
};

function trocarTela(id) {
  document.querySelectorAll(".tela").forEach((el) => el.classList.add("oculta"));
  document.getElementById(id).classList.remove("oculta");
}

function montarSeletorCategorias(container, selecionado, onSelecionar) {
  container.innerHTML = "";
  listarCategorias().forEach((cat) => {
    const div = document.createElement("div");
    div.className = "cartao-categoria" + (cat.id === selecionado ? " selecionada" : "");
    div.dataset.tema = cat.id;
    div.innerHTML = `<span class="icone">${cat.icone}</span>${cat.nome}`;
    div.addEventListener("click", () => onSelecionar(cat.id));
    container.appendChild(div);
  });
}

function montarSeletorTamanhos(container, selecionado, onSelecionar) {
  container.innerHTML = "";
  GRIDS.forEach((g) => {
    const btn = document.createElement("button");
    btn.className = "chip" + (g.id === selecionado ? " selecionada" : "");
    btn.textContent = `${g.id} (${(g.rows * g.cols) / 2} pares)`;
    btn.addEventListener("click", () => onSelecionar(g.id));
    container.appendChild(btn);
  });
}

function renderConfigScreen() {
  if (!state.temaSelecionado) state.temaSelecionado = listarCategorias()[0].id;
  document.getElementById("input-apelido").value = getApelido();

  montarSeletorCategorias(document.getElementById("lista-categorias"), state.temaSelecionado, (id) => {
    state.temaSelecionado = id;
    renderConfigScreen();
  });
  montarSeletorTamanhos(document.getElementById("lista-tamanhos"), state.gridSelecionado, (id) => {
    state.gridSelecionado = id;
    renderConfigScreen();
  });
}

async function iniciarPartidaNormal() {
  const apelidoInput = document.getElementById("input-apelido").value.trim();
  const apelido = apelidoInput || "Jogador";
  setApelido(apelido);

  const dados = await carregarCategoria(state.temaSelecionado);
  const gridDef = getGridDef(state.gridSelecionado);
  state.diario = false;
  state.temaNome = dados.nome;
  montarEIniciarJogo(dados, gridDef, Math.random);
}

async function iniciarDesafioDiario() {
  const date = new Date().toISOString().slice(0, 10);
  const rng = mulberry32(seedFromString(date));
  const categorias = listarCategorias();
  const tema = categorias[Math.floor(rng() * categorias.length)];
  const gridDef = GRIDS[Math.floor(rng() * GRIDS.length)];

  const dados = await carregarCategoria(tema.id);
  state.diario = true;
  state.dailyDate = date;
  state.temaSelecionado = tema.id;
  state.gridSelecionado = gridDef.id;
  state.temaNome = dados.nome;
  if (!getApelido()) setApelido("Jogador");
  montarEIniciarJogo(dados, gridDef, rng);
}

function montarEIniciarJogo(dados, gridDef, rng) {
  clearTimeout(state.focoTimeoutId);
  state.aguardando = false;
  state.game = new Game(dados.pares, gridDef, { rng });
  renderGrade(gridDef);
  clearTimeout(fichaToastTimeoutId);
  document.getElementById("ficha-toast").classList.add("oculta");
  trocarTela("tela-jogo");
  iniciarTimer();
}

function renderGrade(gridDef) {
  const grade = document.getElementById("grade-cartas");
  const cat = getCategoria(state.temaSelecionado);
  grade.style.gridTemplateColumns = `repeat(${gridDef.cols}, 1fr)`;
  grade.style.setProperty("--cor-tema", cat?.cor || "var(--accent)");
  grade.style.setProperty("--cor-tema-escura", cat?.corEscura || "var(--accent)");
  grade.innerHTML = "";
  state.game.cartas.forEach((carta) => {
    const el = document.createElement("div");
    el.className = "carta";
    el.dataset.idx = carta.idx;
    el.innerHTML = `
      <div class="carta-inner">
        <div class="carta-face carta-face-verso">
          <div class="verso-moldura">
            <div class="verso-emblema">${cat?.icone || "🧠"}</div>
            <div class="verso-marca">${(cat?.nome || "").toUpperCase()}</div>
          </div>
        </div>
        <div class="carta-face carta-face-frente">
          <div class="carta-header">${cat?.icone || ""}</div>
          <div class="carta-corpo"></div>
        </div>
      </div>`;
    el.addEventListener("click", () => onClicarCarta(carta.idx));
    grade.appendChild(el);
  });
}

function atualizarGrade() {
  const grade = document.getElementById("grade-cartas");
  state.game.cartas.forEach((carta) => {
    const el = grade.querySelector(`[data-idx="${carta.idx}"]`);
    if (!el) return;
    el.classList.toggle("virada", carta.flipped || carta.matched);
    el.classList.toggle("acertou", carta.matched);

    const corpo = el.querySelector(".carta-corpo");
    const visivel = carta.flipped || carta.matched;
    if (!visivel) {
      corpo.innerHTML = "";
      corpo.classList.remove("texto-longo");
      return;
    }
    if (carta.conteudo === "imagem") {
      corpo.innerHTML = "";
      corpo.classList.remove("texto-longo");
      corpo.classList.add("carta-corpo-imagem");

      const moldura = document.createElement("div");
      moldura.className = "imagem-moldura";
      const img = document.createElement("img");
      img.src = `data/${carta.valor}`;
      img.alt = "";
      moldura.appendChild(img);
      corpo.appendChild(moldura);

      if (carta.legenda) {
        const banner = document.createElement("div");
        banner.className = "banner-nome";
        banner.textContent = carta.legenda;
        corpo.appendChild(banner);
      }
    } else {
      const curto = carta.valor.length <= 26;
      corpo.innerHTML = "";
      corpo.classList.remove("carta-corpo-imagem");
      corpo.classList.toggle("texto-longo", !curto);

      const titulo = document.createElement("div");
      titulo.className = "carta-titulo";
      titulo.textContent = carta.valor;
      corpo.appendChild(titulo);

      if (curto && carta.fichaTecnica) {
        const entradas = Object.entries(carta.fichaTecnica).filter(([, v]) => v && v !== "-");

        if (entradas.length > 0) {
          const [chaveSub, valorSub] = entradas[0];
          const subtitulo = document.createElement("div");
          subtitulo.className = "carta-subtitulo";
          subtitulo.textContent = String(valorSub);
          corpo.appendChild(subtitulo);

          const resto = entradas.slice(1);
          if (resto.length > 0) {
            const stats = document.createElement("div");
            stats.className = "carta-stats";
            resto.forEach(([chave, valor]) => {
              const { icone, cor } = iconeFicha(chave);
              const linha = document.createElement("div");
              linha.className = "stat-linha";
              linha.style.setProperty("--stat-bg", `color-mix(in srgb, ${cor} 16%, white)`);
              linha.innerHTML = `<span class="stat-selo" style="background:${cor}">${icone}</span><span class="stat-texto"><b>${rotuloFicha(chave)}:</b> ${String(valor)}</span>`;
              stats.appendChild(linha);
            });
            corpo.appendChild(stats);
          }
        }
      }
    }
  });
}

const DURACAO_FLIP_MS = 750;
const DURACAO_FOCO_MS = 1000;

function onClicarCarta(idx) {
  if (state.aguardando) return;
  const resultado = state.game.virar(idx);
  if (!resultado) return;
  atualizarGrade();

  if (resultado.estado === "virada") return;

  state.aguardando = true;
  const grade = document.getElementById("grade-cartas");
  const idxs = resultado.estado === "erro" ? [state.game.viradas[0]?.idx, idx] : resultado.cartas.map((c) => c.idx);
  const elementos = idxs.map((i) => grade.querySelector(`[data-idx="${i}"]`)).filter(Boolean);

  if (resultado.estado === "acerto") {
    mostrarFichaToast(resultado.cartas);
  }

  // Passo 1: espera a segunda carta terminar de virar antes de reagir.
  state.focoTimeoutId = setTimeout(() => {
    elementos.forEach((el) => el.classList.add("foco"));
    if (resultado.estado === "erro") {
      elementos.forEach((el) => el.classList.add("errada"));
    }

    // Passo 2: mantém as duas em foco pelo tempo de leitura.
    state.focoTimeoutId = setTimeout(() => {
      elementos.forEach((el) => el.classList.remove("foco", "errada"));

      const finalizar = () => {
        state.aguardando = false;
        if (resultado.estado === "erro") {
          state.game.desvirarErradas();
          atualizarGrade();
        } else if (resultado.venceu) {
          finalizarPartida();
        }
      };

      // Passo 3: se for erro, espera o zoom-out terminar antes de virar de volta.
      if (resultado.estado === "erro") {
        state.focoTimeoutId = setTimeout(finalizar, DURACAO_FLIP_MS);
      } else {
        finalizar();
      }
    }, DURACAO_FOCO_MS);
  }, DURACAO_FLIP_MS);
}

let fichaToastTimeoutId = null;

function mostrarFichaToast(cartas) {
  const fichaTecnica = cartas[0].fichaTecnica;
  if (!fichaTecnica) return;
  const titulo = (cartas.find((c) => c.conteudo === "texto") || cartas[0]).valor;

  document.getElementById("ficha-toast-titulo").textContent = titulo;
  const campos = document.getElementById("ficha-toast-campos");
  campos.innerHTML = "";
  Object.entries(fichaTecnica).forEach(([chave, valor]) => {
    if (!valor) return;
    const span = document.createElement("span");
    span.className = "ficha-campo";
    span.innerHTML = `<b>${rotuloFicha(chave)}:</b> `;
    span.append(String(valor));
    campos.appendChild(span);
  });

  const toast = document.getElementById("ficha-toast");
  toast.classList.remove("oculta");
  toast.classList.remove("ficha-toast-anim");
  void toast.offsetWidth;
  toast.classList.add("ficha-toast-anim");

  clearTimeout(fichaToastTimeoutId);
  fichaToastTimeoutId = setTimeout(() => {
    toast.classList.add("oculta");
  }, 2600);
}

function iniciarTimer() {
  clearInterval(state.timerId);
  document.getElementById("jogo-tempo").textContent = "0:00";
  document.getElementById("jogo-erros").textContent = "0";
  document.getElementById("jogo-combo").textContent = "0";
  state.timerId = setInterval(() => {
    if (!state.game) return;
    document.getElementById("jogo-tempo").textContent = formatarTempo(state.game.tempoDecorridoMs());
    document.getElementById("jogo-erros").textContent = state.game.erros;
    document.getElementById("jogo-combo").textContent = state.game.combo;
  }, 250);
}

async function finalizarPartida() {
  clearInterval(state.timerId);
  const resultado = state.game.resultado();
  const apelido = getApelido() || "Jogador";
  const tema = state.temaSelecionado;
  const grid = state.gridSelecionado;

  const melhorAnterior = getBestLocal(tema, grid);
  addLocalRanking(tema, grid, { apelido, ...resultado, data: new Date().toISOString() });

  const novasConquistas = [];
  if (unlockConquista("primeira_partida")) novasConquistas.push("primeira_partida");
  if (resultado.erros === 0 && unlockConquista("sem_erros")) novasConquistas.push("sem_erros");
  if (state.game.maxCombo >= 5 && unlockConquista("combo_5")) novasConquistas.push("combo_5");
  if ((!melhorAnterior || resultado.score > melhorAnterior.score) && unlockConquista("recorde_pessoal")) novasConquistas.push("recorde_pessoal");

  if (isFirebaseConfigured()) {
    submitScore({ tema, grid, apelido, ...resultado }).catch((e) => console.warn(e));
  }

  if (state.diario) {
    if (unlockConquista("desafio_diario")) novasConquistas.push("desafio_diario");
    setUltimoDesafioDiario({ date: state.dailyDate, ...resultado });
    if (isFirebaseConfigured()) {
      submitDailyScore({ date: state.dailyDate, tema, grid, apelido, ...resultado }).catch((e) => console.warn(e));
    }
  }

  renderResultado(resultado, melhorAnterior);
  trocarTela("tela-resultado");
}

function renderResultado(resultado, melhorAnterior) {
  document.getElementById("resultado-score").textContent = resultado.score;
  document.getElementById("resultado-tempo").textContent = formatarTempo(resultado.tempoMs);
  document.getElementById("resultado-erros").textContent = resultado.erros;
  document.getElementById("resultado-badge-diario").classList.toggle("oculta", !state.diario);

  const avisoRecorde = document.getElementById("resultado-recorde");
  if (!melhorAnterior || resultado.score > melhorAnterior.score) {
    avisoRecorde.textContent = "🏅 Novo recorde pessoal neste tema!";
  } else {
    avisoRecorde.textContent = `Seu recorde neste tema: ${melhorAnterior.score} pts`;
  }
}

async function compartilhar() {
  const resultado = state.game.resultado();
  const dataUrl = gerarCardResultado({
    tema: state.temaNome,
    gridId: state.gridSelecionado,
    tempoMs: resultado.tempoMs,
    erros: resultado.erros,
    score: resultado.score,
    diario: state.diario,
  });
  await compartilharResultado(dataUrl, `Fiz ${resultado.score} pts no Trunfo do Conhecimento (${state.temaNome})! 🧠`);
}

function renderRankingSeletores() {
  if (!state.temaRanking) state.temaRanking = listarCategorias()[0].id;
  montarSeletorCategorias(document.getElementById("ranking-categorias"), state.temaRanking, (id) => {
    state.temaRanking = id;
    renderRankingSeletores();
  });
  montarSeletorTamanhos(document.getElementById("ranking-tamanhos"), state.gridRanking, (id) => {
    state.gridRanking = id;
    renderRankingSeletores();
  });
  renderListaRanking();
}

async function renderListaRanking() {
  const lista = document.getElementById("ranking-lista");
  lista.innerHTML = "<li>Carregando...</li>";

  let entradas = [];
  if (state.rankingAba === "local") {
    entradas = getLocalRanking(state.temaRanking, state.gridRanking);
  } else {
    if (!isFirebaseConfigured()) {
      lista.innerHTML = "<li>Ranking global ainda não configurado (Firebase pendente).</li>";
      return;
    }
    entradas = await fetchTopScores(state.temaRanking, state.gridRanking, 10);
  }

  if (entradas.length === 0) {
    lista.innerHTML = "<li>Nenhum resultado ainda. Jogue para aparecer aqui!</li>";
    return;
  }

  lista.innerHTML = "";
  entradas.forEach((e, i) => {
    const li = document.createElement("li");
    li.innerHTML = `<span><span class="pos">#${i + 1}</span>${e.apelido}</span><span>${e.score} pts · ${formatarTempo(e.tempoMs)} · ${e.erros} erros</span>`;
    lista.appendChild(li);
  });
}

function renderConquistas() {
  const desbloqueadas = getConquistas();
  const container = document.getElementById("lista-conquistas");
  container.innerHTML = "";
  ACHIEVEMENTS.forEach((a) => {
    const unlocked = desbloqueadas.includes(a.id);
    const div = document.createElement("div");
    div.className = "conquista" + (unlocked ? " desbloqueada" : "");
    div.innerHTML = `<span class="emoji">${a.emoji}</span><div><b>${a.nome}</b><br><small>${a.desc}</small></div>`;
    container.appendChild(div);
  });
}

function descreverConta(user) {
  if (!user || user.isAnonymous) return "Jogando como convidado";
  if (user.providerData.some((p) => p.providerId === "google.com")) return `Google: ${user.displayName || user.email}`;
  if (user.providerData.some((p) => p.providerId === "password")) return `E-mail: ${user.email}`;
  if (user.providerData.some((p) => p.providerId === "phone")) return `Telefone: ${user.phoneNumber}`;
  return "Conectado";
}

function atualizarStatusConta(user) {
  const logado = Boolean(user) && !user.isAnonymous;
  const status = descreverConta(user);

  document.getElementById("menu-status-conta").textContent = logado ? "Minha conta" : "Entrar / Conta";
  document.getElementById("login-info-conta").textContent = status;
  document.getElementById("login-logado").classList.toggle("oculta", !logado);
  document.getElementById("login-opcoes").classList.toggle("oculta", logado);

  if (logado && user.displayName && !getApelido()) {
    setApelido(user.displayName.slice(0, 20));
  }
}

function mensagemLogin(texto) {
  document.getElementById("login-mensagem").textContent = texto;
}

async function fazerLoginGoogle() {
  mensagemLogin("Abrindo login do Google...");
  try {
    await loginComGoogle();
    mensagemLogin("Conectado com sucesso!");
  } catch (err) {
    console.warn(err);
    mensagemLogin("Não foi possível entrar com Google: " + (err.message || err));
  }
}

async function fazerLoginEmail(criarConta) {
  const email = document.getElementById("login-email").value.trim();
  const senha = document.getElementById("login-senha").value;
  if (!email || senha.length < 6) {
    mensagemLogin("Informe um e-mail válido e senha com pelo menos 6 caracteres.");
    return;
  }
  mensagemLogin(criarConta ? "Criando conta..." : "Entrando...");
  try {
    await loginComEmail(email, senha, criarConta);
    mensagemLogin("Conectado com sucesso!");
  } catch (err) {
    console.warn(err);
    mensagemLogin("Falha no login por e-mail: " + (err.message || err));
  }
}

async function fazerEnviarCodigoTelefone() {
  const numero = document.getElementById("login-telefone").value.trim();
  if (!numero.startsWith("+")) {
    mensagemLogin("Digite o telefone com código do país, ex: +5511999999999");
    return;
  }
  mensagemLogin("Enviando código por SMS...");
  try {
    await enviarCodigoTelefone(numero);
    document.getElementById("login-telefone-passo2").classList.remove("oculta");
    mensagemLogin("Código enviado! Confira o SMS.");
  } catch (err) {
    console.warn(err);
    mensagemLogin("Falha ao enviar código: " + (err.message || err));
  }
}

async function fazerConfirmarCodigoTelefone() {
  const codigo = document.getElementById("login-codigo").value.trim();
  if (!codigo) {
    mensagemLogin("Digite o código recebido por SMS.");
    return;
  }
  mensagemLogin("Confirmando código...");
  try {
    await confirmarCodigoTelefone(codigo);
    mensagemLogin("Conectado com sucesso!");
    document.getElementById("login-telefone-passo2").classList.add("oculta");
  } catch (err) {
    console.warn(err);
    mensagemLogin("Código inválido: " + (err.message || err));
  }
}

async function fazerLogout() {
  await logout();
  mensagemLogin("Você saiu da conta. Continua jogando como convidado.");
}

function handleAcao(acao) {
  switch (acao) {
    case "ir-jogar":
      renderConfigScreen();
      trocarTela("tela-config");
      break;
    case "ir-diario":
      iniciarDesafioDiario();
      break;
    case "ir-ranking":
      renderRankingSeletores();
      trocarTela("tela-ranking");
      break;
    case "ir-conquistas":
      renderConquistas();
      trocarTela("tela-conquistas");
      break;
    case "voltar-menu":
      clearInterval(state.timerId);
      clearTimeout(state.focoTimeoutId);
      state.aguardando = false;
      trocarTela("tela-menu");
      break;
    case "iniciar-partida":
      iniciarPartidaNormal();
      break;
    case "sair-jogo":
      clearInterval(state.timerId);
      clearTimeout(state.focoTimeoutId);
      state.aguardando = false;
      trocarTela("tela-menu");
      break;
    case "compartilhar-resultado":
      compartilhar();
      break;
    case "jogar-novamente":
      state.diario ? iniciarDesafioDiario() : iniciarPartidaNormal();
      break;
    case "aba-ranking-local":
      state.rankingAba = "local";
      document.getElementById("aba-local").classList.add("ativa");
      document.getElementById("aba-global").classList.remove("ativa");
      renderListaRanking();
      break;
    case "aba-ranking-global":
      state.rankingAba = "global";
      document.getElementById("aba-global").classList.add("ativa");
      document.getElementById("aba-local").classList.remove("ativa");
      renderListaRanking();
      break;
    case "ir-login":
      mensagemLogin("");
      trocarTela("tela-login");
      break;
    case "login-google":
      fazerLoginGoogle();
      break;
    case "login-email-entrar":
      fazerLoginEmail(false);
      break;
    case "login-email-criar":
      fazerLoginEmail(true);
      break;
    case "login-telefone-enviar":
      fazerEnviarCodigoTelefone();
      break;
    case "login-telefone-confirmar":
      fazerConfirmarCodigoTelefone();
      break;
    case "sair-conta":
      fazerLogout();
      break;
  }
}

document.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-acao]");
  if (!btn) return;
  handleAcao(btn.dataset.acao);
});

trocarTela("tela-menu");
onAuthChange(atualizarStatusConta);
