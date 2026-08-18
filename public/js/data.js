export const CATEGORIAS = [
  { id: "elementos_quimicos", nome: "Elementos Químicos", arquivo: "data/elementos_quimicos.json", icone: "🧪", cor: "#14b8a6", corEscura: "#0f766e" },
  { id: "corpo_humano", nome: "Corpo Humano", arquivo: "data/corpo_humano.json", icone: "🫀", cor: "#ef4444", corEscura: "#b91c1c" },
  { id: "astronomia", nome: "Astronomia e Espaço", arquivo: "data/astronomia.json", icone: "🪐", cor: "#6366f1", corEscura: "#4338ca" },
  { id: "obras_arte", nome: "Obras de Arte Clássicas", arquivo: "data/obras_arte.json", icone: "🎨", cor: "#d97706", corEscura: "#92400e" },
  { id: "paises_bandeiras", nome: "Países e Bandeiras", arquivo: "data/paises_bandeiras.json", icone: "🌍", cor: "#22c55e", corEscura: "#15803d" },
];

const cache = {};

export function listarCategorias() {
  return CATEGORIAS;
}

export function getCategoria(id) {
  return CATEGORIAS.find((c) => c.id === id);
}

export async function carregarCategoria(id) {
  if (cache[id]) return cache[id];
  const cat = getCategoria(id);
  if (!cat) throw new Error(`Categoria desconhecida: ${id}`);
  const resp = await fetch(cat.arquivo);
  if (!resp.ok) throw new Error(`Falha ao carregar ${cat.arquivo}`);
  const dados = await resp.json();
  cache[id] = dados;
  return dados;
}
