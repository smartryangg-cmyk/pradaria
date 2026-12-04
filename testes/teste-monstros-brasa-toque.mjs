// Monstros do Mundo de Brasa, tablet e celular deitado (toque de verdade): os cascudos e o fagulhão
// aparecem, machucam e o dedo segurado bate com a espada.
// É a mesma conta de teste-monstros-brasa.mjs, separada para cada arquivo rodar em menos de 3 min.
// Uso: (cd public && python3 -m http.server 8765) e  node testes/teste-monstros-brasa-toque.mjs
process.env.PARTES = 'toque';
await import('./teste-monstros-brasa.mjs');
