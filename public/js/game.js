export const GRIDS = [
  { id: "4x4", rows: 4, cols: 4 },
  { id: "4x5", rows: 4, cols: 5 },
  { id: "5x4", rows: 5, cols: 4 },
  { id: "6x5", rows: 6, cols: 5 },
  { id: "6x6", rows: 6, cols: 6 },
];

export function getGridDef(id) {
  return GRIDS.find((g) => g.id === id);
}

// Pesos ajustáveis conforme dados reais de retenção pós-lançamento (ver GDD seção 9).
export function calcularScore({ tempoMs, erros, maxCombo }) {
  const segundos = tempoMs / 1000;
  const bruto = 10000 - segundos * 10 - erros * 50 + maxCombo * 20;
  return Math.max(0, Math.round(bruto));
}

export class Game {
  constructor(itens, gridDef, { rng } = {}) {
    this.gridDef = gridDef;
    this.rng = rng || Math.random;
    const totalPares = (gridDef.rows * gridDef.cols) / 2;
    this.pares = this._escolherPares(itens, totalPares);
    this.cartas = this._montarBaralho(this.pares);
    this.viradas = [];
    this.bloqueado = false;
    this.erros = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.paresEncontrados = 0;
    this.inicio = null;
    this.fim = null;
  }

  _embaralhar(array) {
    const a = array.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  _escolherPares(itens, total) {
    return this._embaralhar(itens).slice(0, total);
  }

  _montarBaralho(pares) {
    const cartas = [];
    pares.forEach((par) => {
      const tipoA = par.carta_a.tipo || "texto";
      const tipoB = par.carta_b.tipo || "texto";
      cartas.push({
        parId: par.id, tipo: "a", valor: par.carta_a.valor, conteudo: tipoA,
        legenda: tipoA === "imagem" && tipoB === "texto" ? par.carta_b.valor : null,
        fichaTecnica: par.ficha_tecnica, matched: false, flipped: false,
      });
      cartas.push({
        parId: par.id, tipo: "b", valor: par.carta_b.valor, conteudo: tipoB,
        legenda: tipoB === "imagem" && tipoA === "texto" ? par.carta_a.valor : null,
        fichaTecnica: par.ficha_tecnica, matched: false, flipped: false,
      });
    });
    return this._embaralhar(cartas).map((c, idx) => ({ ...c, idx }));
  }

  virar(idx) {
    if (this.bloqueado) return null;
    const carta = this.cartas[idx];
    if (!carta || carta.matched || carta.flipped) return null;
    if (!this.inicio) this.inicio = Date.now();

    carta.flipped = true;
    this.viradas.push(carta);

    if (this.viradas.length < 2) return { estado: "virada", carta };

    const [c1, c2] = this.viradas;
    if (c1.parId === c2.parId) {
      c1.matched = true;
      c2.matched = true;
      this.paresEncontrados++;
      this.combo++;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      this.viradas = [];
      const venceu = this.paresEncontrados === this.pares.length;
      if (venceu) this.fim = Date.now();
      return { estado: "acerto", venceu, cartas: [c1, c2] };
    }

    this.erros++;
    this.combo = 0;
    this.bloqueado = true;
    return { estado: "erro", carta: c2 };
  }

  desvirarErradas() {
    this.viradas.forEach((c) => (c.flipped = false));
    this.viradas = [];
    this.bloqueado = false;
  }

  tempoDecorridoMs() {
    if (!this.inicio) return 0;
    return (this.fim || Date.now()) - this.inicio;
  }

  resultado() {
    const tempoMs = this.tempoDecorridoMs();
    const score = calcularScore({ tempoMs, erros: this.erros, maxCombo: this.maxCombo });
    return { tempoMs, erros: this.erros, maxCombo: this.maxCombo, score };
  }
}
