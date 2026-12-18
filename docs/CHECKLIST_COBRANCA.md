# Checklist de cobrança — Titan Loterias

Passo a passo exato para começar a cobrar. Nada aqui foi executado
automaticamente: Stripe live e Supabase de produção são ação manual do dono.
Sem promessa de prêmio em nenhum material; loteria é jogo de azar.

## 1. Stripe — modo LIVE (interruptor no topo do dashboard)

Conta: a do Titan Loterias. Confira tudo **em live**, não em test
(os preços de teste encontrados foram R$ 29,90/mês e R$ 79,90/mês —
diferentes da página; em live precisam ser os abaixo).

- [ ] **Produtos** (Products): premium `prod_UE7roMlQFnRldw`,
      professional `prod_UE7sbRkUnU7ISi`, lifetime `prod_UE81WPrPw7pexN`
      (IDs de `supabase/functions/_shared/billing.ts`; ou defina os secrets
      `STRIPE_PRODUCT_*`/`STRIPE_PRICE_*` com os IDs reais).
- [ ] **Preços ativos em BRL**: premium anual
      `price_1TFl8yCzGT9FnNQpAJCMX3vY` = **R$ 69,90/ano recorrente**;
      lifetime `price_1TFflFCzGT9FnNQpKT7INteS` = **R$ 99,90 único**.
      Se o valor divergir, crie preço novo no valor certo e atualize o
      secret `STRIPE_PRICE_PREMIUM_ANNUAL`/`STRIPE_PRICE_LIFETIME`
      (preço do Stripe não se edita). A página promete esses valores.
- [ ] **Métodos de pagamento** (Settings → Payments): cartão ligado;
      **Pix ligado** (o checkout do vitalício pede `card`+`pix`; a
      assinatura anual é só cartão — Pix recorrente não é suportado
      neste checkout, não anuncie Pix no anual).
- [ ] **Webhook** (Developers → Webhooks → Add endpoint):
      `https://<projeto>.supabase.co/functions/v1/stripe-webhook`
      com os **8 eventos**: `checkout.session.completed`,
      `checkout.session.async_payment_succeeded`,
      `customer.subscription.created`, `customer.subscription.updated`,
      `customer.subscription.deleted`, `invoice.payment_failed`,
      `charge.refunded`, `charge.dispute.created`.
      Copie o **signing secret** desse endpoint para o secret
      `STRIPE_WEBHOOK_SECRET` no Supabase.
- [ ] **Portal de cobrança** (Settings → Billing → Customer portal):
      ativado, cancelamento e troca de cartão permitidos, retorno ao
      domínio do app.
- [ ] **Empresa**: dados fiscais completos, conta bancária de repasse
      verificada, descriptor reconhecível na fatura (ex.: TITANLOTERIAS).
- [ ] **E-mails** (Settings → Emails): recibo de pagamento e aviso de
      falha de cobrança ligados.

## 2. Supabase — secrets e deploy (ordem do runbook)

- [ ] Backup antes de tudo (`docs/DEPLOY-RUNBOOK.md` passo 1).
- [ ] Secrets (valores live, nunca no chat/repo):
      `STRIPE_SECRET_KEY` (chave **live** da mesma conta),
      `STRIPE_WEBHOOK_SECRET` (do endpoint acima),
      `APP_ORIGIN` e `ALLOWED_ORIGINS` com o domínio final.
- [ ] Migrations pendentes validadas em homologação e aplicadas,
      incluindo `20261218140000_billing_ready_para_cobrar.sql`
      (service_role grava plano + tabela `billing_alerts`),
      `webhook_events` e a proteção do vínculo `stripe_customer_id`.
      Não rode `db push` em produção sem revisar o plano completo.
- [ ] Deploy das 4 functions de billing **juntas**:
      `create-checkout`, `stripe-webhook`, `check-subscription`,
      `customer-portal`.
- [ ] Reconciliar vínculos legados (pagos sem `stripe_customer_id`,
      customer duplicado) — consultas no runbook.
- [ ] Rotina de olhar alertas: `SELECT * FROM public.billing_alerts
      WHERE resolved_at IS NULL ORDER BY created_at DESC;`

## 3. Teste ponta a ponta (antes de anunciar)

Com duas contas comuns distintas, em homologação (test mode completo)
ou compra live controlada de baixo valor:

- [ ] Compra anual: checkout → plano premium liberado sem intervenção.
- [ ] Compra vitalícia no cartão **e no Pix**: plano lifetime liberado
      (Pix libera no evento assíncrono; a tela de sucesso orienta aguardar).
- [ ] Falha de pagamento: `past_due` mantém acesso (período de graça);
      `unpaid`/cancelada rebaixa para free.
- [ ] Cancelamento pelo portal: acesso até o fim do período, depois free.
- [ ] **Reembolso do vitalício**: acesso revogado automaticamente.
- [ ] Evento sem vínculo aparece em `billing_alerts` (não fica silencioso).
- [ ] Usuário comum tentando alterar `profiles.plan` direto: bloqueado.

## 4. Decisões comerciais registradas

- Vitalício R$ 99,90: limitar lote fundador (vagas/data) para não
  canibalizar o anual de R$ 69,90.
- Repositório voltar para privado; rotacionar segredos expostos.
- Fonte de resultados licenciada + reserva antes de escalar tráfego.
