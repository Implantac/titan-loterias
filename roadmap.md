# Roadmap — Evolução comercial Titan

## Revisão ponta a ponta — 15/12/2026
- [ ] Auditar rotas, telas, estados de erro e uso em celular
- [ ] Auditar motores estatísticos, preços, seeds e testes
- [ ] Auditar acesso, pagamentos, dados e funções do backend
- [ ] Executar testes, checagens e fluxos reais no navegador
- [ ] Corrigir falhas claras validadas e registrar pendências externas

- [x] Fase 1 — Auditoria (docs/TITAN_AUDIT.md) + remoção de rótulos enganosos
- [x] Fase 2 — Core: LotteryDefinition única, Data Health Check (P0), seeds nos geradores
- [ ] Fase 3 — Produto: (feito: atalhos, jogos recentes e plano no cockpit)  Gerador, Estatísticas, Fechamentos, Histórico, Jogos salvos
- [ ] Fase 4 — IA: validar e corrigir (feito: Gerador com seed fixa e soma empírica; perfil estatístico Lotofácil — frequência, atraso, repetição, 5×5, pares, soma, paridade)
- [ ] Fase 5 — Monetização: planos, checkout, webhook, entitlement no backend
- [ ] Fase 6 — UX/UI: Modo Simples / Profissional, linguagem humana
- [ ] Fase 7 — QA: unit, integração, E2E
- [ ] Fase 8 — Performance
- [ ] Fase 9 — Landing comercial
- [ ] Fase 10 — Release (RELEASE_READINESS.md)
- [x] Cópia antiga `read-create-play-main/` mantida (usuário pediu para não apagar)
- [x] Remover textos "neural" visíveis restantes + aviso permanente no rodapé
- [x] Landing: números inventados e depoimentos não verificados removidos
- [x] Comando: Edge reproduzível (seed fixa) e avaliado só em concursos não usados na geração
