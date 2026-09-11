# Protótipo — Planta da CPU

Abra `index.html` direto no navegador (duplo clique). Não precisa de servidor nem de build.

- `engine.js` — motor de simulação (JavaScript puro, sem DOM). Testável em Node:
  `node -e "const {Simulator}=require('./engine.js'); const s=new Simulator({workload:'aleatorio'}); s.run(60000); console.log(s.metrics())"`
- `content.js` — textos didáticos de cada peça e as lições guiadas.
- `index.html` — planta em Canvas, controles, métricas e painel de aprendizado.

O que testar primeiro: deixe rodar, clique na RAM, depois vá em "Lições" e faça a lição 2 (Cache e localidade).
Regras do modelo, roadmap e critérios de aceitação estão em `../BRIEF.md`.
