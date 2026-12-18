# Prontidão comercial — Titan Loterias

Mapa das travas para cobrar com segurança, levantado na faxina técnica de
18/12/2026. Nenhum item abaixo foi executado nesta faxina: deploy, troca de
segredos e mudanças de preço são decisões do dono, com acesso autorizado ao
ambiente. Comunicação permanente: nenhum método aumenta a probabilidade de
premiação; as engines são estatísticas determinísticas, sem modelo treinado.

## 1. Deploy pendente no ambiente
- **Estado:** segundo `docs/DEPLOY-RUNBOOK.md`, 5 migrations históricas e 13
  Edge Functions ainda não foram confirmadas/aplicadas no Supabase, e há uma
  migration de novembro (cache de IA) ainda não validada em homologação.
- **Risco:** cobrar por recursos que o ambiente não tem; checkout/webhook
  apontando para funções antigas; base desatualizada silenciosa.
- **Próximo passo:** seguir o runbook na ordem — backup, extensões
  (pg_cron/pg_net), listar diferenças com o CLI, validar em homologação,
  aplicar, publicar functions e segredos, conferir cron e o health check
  `lottery_data_freshness()`.

## 2. Fonte de resultados não oficial
- **Estado:** `sync-lottery-draws` lê uma API comunitária não oficial da
  Caixa, sem SLA (documentado no README).
- **Risco:** a fonte cair, mudar formato ou bloquear acesso derruba a
  sincronização — e o produto vende análise sobre histórico atualizado.
- **Próximo passo:** contratar fonte licenciada, manter a atual como reserva
  (segundo provedor), validar payload antes de gravar e alertar quando
  `days_stale > 3`.

## 3. Plano vitalício pode canibalizar a assinatura
- **Estado:** vitalício fundador R$ 99,90 contra anual R$ 69,90.
- **Risco:** quem pagaria todo ano paga uma vez; obrigação de suporte e
  infraestrutura por prazo indefinido por receita única pequena.
- **Próximo passo:** limitar o vitalício (lote fundador com teto de vagas e
  data), ou reposicionar como "acesso por X anos"; registrar em contrato o
  que "vitalício" cobre.

## 4. Signup-guard suspenso
- **Estado:** a Edge Function `signup-guard` é um stub que sempre permite
  (`{"allowed":true,"suspended":true}`); o limitador por IP foi suspenso.
- **Risco:** cadastro em massa/abuso, custo de e-mail e de banco, contas
  descartáveis para contornar limites do plano gratuito.
- **Próximo passo:** reativar limitação por IP/e-mail ou captcha no cadastro
  antes de abrir tráfego pago; monitorar taxa de cadastro.

## 5. Fallback de chave pública no build
- **Estado:** `vite.config.ts`/`supabase-env.ts` trazem fallback de URL e
  chave publishable do backend para o build publicado não quebrar sem `.env`
  (regra registrada no AGENTS.md). Chave publishable é pública por desenho e
  a proteção real é o RLS.
- **Risco:** baixo para a chave em si; o risco é confundir pública com
  secreta e um dia colar uma service-role no mesmo lugar, ou o fallback
  apontar para o projeto errado num ambiente novo.
- **Próximo passo:** manter, mas revisar a cada novo ambiente; nunca colocar
  `SUPABASE_SERVICE_ROLE_KEY` ou segredos Stripe em variável `VITE_` nem em
  fallback; confirmar RLS ativo em toda tabela nova.

## 6. Repositório público
- **Estado:** o código está acessível publicamente.
- **Risco:** quem quiser copiar o produto não precisa pagar; segredos
  históricos, se existirem, ficam expostos.
- **Próximo passo:** voltar o repositório para privado e rotacionar qualquer
  segredo que já tenha passado pelo histórico.

## 7. Warnings de lint restantes (decisão, não faxina)
Após a faxina de 18/12/2026 restam warnings que exigem decisão de
arquitetura/produto, documentados e não forçados:
- `no-explicit-any` (~201): tipar as fronteiras críticas primeiro (payloads
  externos, webhook, dados de concurso); o resto é dívida aceitável.
- `react-hooks/exhaustive-deps` (14): cada um pode mudar comportamento de
  efeito; revisar um a um com teste manual da tela.
- `react-refresh/only-export-components` (16): separar constantes/hooks dos
  arquivos de componente quando forem mexidos.
- `no-console` (6): logs de diagnóstico em teste/manual, intencionais.
- `no-unused-vars` (1): `actionTypes` em `use-toast.ts` é usado via `typeof`
  em tipo — falso positivo do lint, manter.

## Checklist mínimo antes do primeiro cliente pagante
1. Repositório privado.
2. Runbook executado e verificado (migrations, functions, webhook, cron).
3. Fonte de dados licenciada + reserva, com alerta de atraso.
4. Compra ponta a ponta em homologação: checkout, acesso premium via
   webhook, cancelamento e reembolso.
5. Backup com restauração testada.
6. Termos e aviso de jogo de azar visíveis no cadastro, nos planos e no
   gerador — sem promessa de prêmio em nenhum material.

## Atualização 18/12/2026 — código pronto para cobrar (branch pronto-para-cobrar)
Corrigido no código, com testes: trigger de plano libera `service_role`
(webhook grava plano; usuário comum segue bloqueado); webhook trata
`charge.refunded` e `charge.dispute.created` e a varredura do vitalício
exclui cobrança reembolsada/disputada; `past_due` mantém acesso (graça),
`unpaid`/`canceled` rebaixam; evento sem vínculo grava alerta consultável
em `billing_alerts` + log estruturado; checkout do vitalício aceita
cartão+Pix (anual só cartão). Passo a passo manual em
`docs/CHECKLIST_COBRANCA.md`. Continuam manuais: preços/webhook/Pix no
Stripe live, secrets, deploy das migrations/functions e teste ponta a ponta.
