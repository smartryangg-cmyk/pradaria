// Ganchos do Node para rodar a sala (sala-worker/src/index.js) fora do Cloudflare: 'cloudflare:workers' vira uma classe simples.
// Usado por testes/teste-sala-trapaca.mjs (module.register).
export async function resolve(spec, ctx, next) {
  if (spec === 'cloudflare:workers') {
    return { url: 'data:text/javascript,' + encodeURIComponent('export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }'), shortCircuit: true };
  }
  return next(spec, ctx);
}
