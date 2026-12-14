# Reverter a troca para a Z-API

Objetivo: deixar o app exatamente como estava antes do pedido da Z-API, com o envio automático pelo WhatsApp Business oficial, sem nada pendente de configuração.

## Passos

1. Conferir o histórico de mensagens e confirmar que nenhum registro usa os estados novos (pendente, aguardando conexão, a confirmar, não enviada). Se houver algum, ajustá-lo para "falhou" antes de seguir.
2. Restaurar o código do envio de WhatsApp para a versão anterior:
   - volta o envio pelo WhatsApp Business oficial, com o aviso de moeda e os avisos de modelo;
   - sai a seção "Conectar dispositivo" das Configurações;
   - saem os arquivos criados para a Z-API e seus testes.
3. Desfazer a alteração do banco de dados: remover as 10 colunas, as duas regras e os três índices adicionados, e restaurar a regra original de estados de envio. Nenhuma mensagem do histórico é apagada. Este passo pede sua confirmação na hora, por remover colunas.
4. Apagar o segredo `ZAPI_WEBHOOK_SECRET`.
5. Corrigir as anotações internas do projeto para voltarem a descrever o envio oficial, registrando que Z-API e serviços com cadastro ou mensalidade foram recusados.
6. Rodar os testes e abrir o painel para confirmar que a tela de mensagens voltou ao que era e que nada foi enviado.

## O que não muda

- Agendamento, destinatário (11) 95819-5475 e relatório da IA.
- O bloqueio de moeda da Meta continua existindo para envios fora das 24 horas de conversa; a reversão não o resolve.

## Detalhes técnicos

- Código: `git restore --source=ed5e39f` em `src/lib/whatsapp.server.ts`, `whatsapp.functions.ts`, `whatsapp-schedule.ts`, `src/components/whatsapp-schedules.tsx`, `dashboard-settings.tsx`, `src/routes/api/public/whatsapp/tick.ts`, `AGENTS.md`; remover `zapi.server.ts`, `whatsapp-occurrence.ts` e testes, `whatsapp-engine.test.ts`, `whatsapp-device.tsx` e a rota `api/public/whatsapp/zapi/$key.ts`.
- Banco: nova migração revertendo `0010_whatsapp_occurrences_zapi` (DROP das colunas `provider`, `kind`, `scheduled_for`, `body`, `report`, `attempts`, `next_attempt_at`, `expires_at`, `locked_at`, `provider_queue_id`, dos índices e de `whatsapp_messages_kind_check`; recriar `whatsapp_messages_status_check` original). Os tipos gerados são atualizados pela ferramenta.
- O agendamento de um em um minuto não foi alterado e não precisa de ajuste.

## Ideia opcional (não incluída)

- Botão "Abrir no WhatsApp" com o relatório pronto, gratuito e sem cadastro, para os dias em que o envio automático for bloqueado.
