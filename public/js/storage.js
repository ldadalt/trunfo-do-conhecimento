const NICK_KEY = "jm_apelido";
const RANK_PREFIX = "jm_ranking_";
const ACH_KEY = "jm_conquistas";

export function getApelido() {
  return localStorage.getItem(NICK_KEY) || "";
}

export function setApelido(nome) {
  localStorage.setItem(NICK_KEY, nome);
}

function getRankingKey(tema, grid) {
  return `${RANK_PREFIX}${tema}_${grid}`;
}

export function getLocalRanking(tema, grid) {
  const raw = localStorage.getItem(getRankingKey(tema, grid));
  return raw ? JSON.parse(raw) : [];
}

export function addLocalRanking(tema, grid, entry) {
  const key = getRankingKey(tema, grid);
  const list = getLocalRanking(tema, grid);
  list.push(entry);
  list.sort((a, b) => b.score - a.score);
  const top = list.slice(0, 10);
  localStorage.setItem(key, JSON.stringify(top));
  return top;
}

export function getBestLocal(tema, grid) {
  const list = getLocalRanking(tema, grid);
  return list[0] || null;
}

export function getConquistas() {
  const raw = localStorage.getItem(ACH_KEY);
  return raw ? JSON.parse(raw) : [];
}

export function unlockConquista(id) {
  const list = getConquistas();
  if (!list.includes(id)) {
    list.push(id);
    localStorage.setItem(ACH_KEY, JSON.stringify(list));
    return true;
  }
  return false;
}

export function getUltimoDesafioDiario() {
  const raw = localStorage.getItem("jm_desafio_diario_ultimo");
  return raw ? JSON.parse(raw) : null;
}

export function setUltimoDesafioDiario(entry) {
  localStorage.setItem("jm_desafio_diario_ultimo", JSON.stringify(entry));
}
