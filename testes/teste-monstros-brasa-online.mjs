// Monstros do Mundo de Brasa, parte online (2 jogadores): a Ana atravessa o portal de verdade, derruba um fagulhão
// e a sala dá a vara de brasa e a experiência; o Beto lá em cima não ganha nada inventando um fagulhão.
// É a mesma conta de teste-monstros-brasa.mjs, separada para cada arquivo rodar em menos de 3 min.
// Uso: a sala e o site locais (npm run dev:sala e npm run dev) e  node testes/teste-monstros-brasa-online.mjs
process.env.PARTES = 'online';
await import('./teste-monstros-brasa.mjs');
