export function formatarTempo(ms) {
  const totalSeg = Math.floor(ms / 1000);
  const min = Math.floor(totalSeg / 60);
  const seg = totalSeg % 60;
  return `${min}:${seg.toString().padStart(2, "0")}`;
}

export function gerarCardResultado({ tema, gridId, tempoMs, erros, score, diario }) {
  const canvas = document.createElement("canvas");
  canvas.width = 800;
  canvas.height = 450;
  const ctx = canvas.getContext("2d");

  const grad = ctx.createLinearGradient(0, 0, 800, 450);
  grad.addColorStop(0, "#4f46e5");
  grad.addColorStop(1, "#7c3aed");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 800, 450);

  ctx.fillStyle = "rgba(255,255,255,0.12)";
  ctx.beginPath();
  ctx.arc(700, 90, 140, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 40px Arial, sans-serif";
  ctx.fillText(diario ? "Desafio Diário 🧠" : "Jogo da Memória 🧠", 40, 70);

  ctx.font = "26px Arial, sans-serif";
  ctx.fillText(`Tema: ${tema}`, 40, 140);
  ctx.fillText(`Grade: ${gridId}`, 40, 180);
  ctx.fillText(`Tempo: ${formatarTempo(tempoMs)}`, 40, 220);
  ctx.fillText(`Erros: ${erros}`, 40, 260);

  ctx.font = "bold 64px Arial, sans-serif";
  ctx.fillText(`${score} pts`, 40, 370);

  return canvas.toDataURL("image/png");
}

export async function compartilharResultado(dataUrl, texto) {
  try {
    const resp = await fetch(dataUrl);
    const blob = await resp.blob();
    const file = new File([blob], "resultado-jogo-memoria.png", { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], text: texto, title: "Jogo da Memória" });
      return true;
    }
  } catch (err) {
    console.warn("Compartilhamento nativo indisponível:", err);
  }

  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = "resultado-jogo-memoria.png";
  a.click();
  return false;
}
