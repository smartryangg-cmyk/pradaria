// Desenha um código QR em SVG, feito aqui mesmo no aparelho (sem serviço de fora).
import qrcode from '../vendor/qrcode.mjs';

export function desenharQR(texto, rotulo = 'Código QR', classe = 'qr') {
  const q = qrcode(0, 'M');
  q.addData(texto); q.make();
  const n = q.getModuleCount(), m = 2;
  let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + m} ${y + m}h1v1h-1z`;
  return `<svg class="${classe}" viewBox="0 0 ${n + m * 2} ${n + m * 2}" shape-rendering="crispEdges" role="img" aria-label="${rotulo}"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#1d1a16"/></svg>`;
}
