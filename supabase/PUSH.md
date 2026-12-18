# Notificações push — instalação (uma vez só)

Depois destes passos, o aviso de 1 hora e de 30 minutos chega no celular
**mesmo com o app fechado**, inclusive no iPhone.

Você vai precisar de: o painel do Supabase, o painel da Vercel e um computador
com Node.js (https://nodejs.org) para rodar os comandos.

## 1. Gerar as chaves de push

No terminal do computador:

```
npx web-push generate-vapid-keys
```

Ele mostra duas chaves: **Public Key** e **Private Key**. Guarde as duas.
A privada é secreta: não cole em chat, e-mail nem no código.

## 2. Criar a tabela no banco

No Supabase: **SQL Editor > New query**. Cole o conteúdo de
`supabase/migrations/003_push_notifications.sql` e clique em **Run**.

## 3. Publicar a função

No terminal, dentro da pasta do projeto (troque `SEU-REF` pelo código do projeto,
que aparece na URL do painel: `https://supabase.com/dashboard/project/SEU-REF`):

```
npx supabase login
npx supabase link --project-ref SEU-REF
npx supabase secrets set VAPID_PUBLIC_KEY="CHAVE_PUBLICA" VAPID_PRIVATE_KEY="CHAVE_PRIVADA" VAPID_SUBJECT="mailto:SEU-EMAIL" CRON_SECRET="UMA-SENHA-LONGA-QUALQUER"
npx supabase functions deploy send-reminders --no-verify-jwt
```

`CRON_SECRET` é uma senha que você inventa (30 letras e números). Anote: ela
será usada no passo 5.

## 4. Chave pública no app (Vercel)

Na Vercel: projeto > **Settings > Environment Variables**. Crie:

- Nome: `VITE_VAPID_PUBLIC_KEY`
- Valor: a **Public Key** do passo 1

Depois vá em **Deployments** e faça **Redeploy** do último deploy.

## 5. Agendar a função a cada minuto

No Supabase: **SQL Editor > New query**. Cole, trocando `SEU-REF` e `A-MESMA-SENHA`:

```sql
select cron.schedule(
  'send-reminders',
  '* * * * *',
  $$ select net.http_post(
       url := 'https://SEU-REF.supabase.co/functions/v1/send-reminders',
       headers := jsonb_build_object('x-cron-secret', 'A-MESMA-SENHA'),
       body := '{}'::jsonb
     ) $$
);
```

## 6. No iPhone da Mariana

1. Abrir o app no **Safari**. O iOS precisa ser **16.4 ou mais novo**.
2. Tocar em **Compartilhar > Adicionar à Tela de Início**. Se já havia um ícone antigo, apagar e adicionar de novo.
3. Abrir o app **pelo ícone da Tela de Início** (não pelo Safari).
4. Ir em **Mais > Configurações > Ativar** e permitir as notificações.
5. Em **Ajustes do iPhone > Notificações**, conferir que o app está permitido.

## 7. Testar

1. Criar uma consulta para daqui a ~40 minutos.
2. Fechar o app por completo.
3. Em até 1 minuto depois de faltar 1 hora (ou, no caso, 30 minutos), o aviso chega.

Para testar na hora, chame a função uma vez (troque os valores):

```
curl -X POST https://SEU-REF.supabase.co/functions/v1/send-reminders -H "x-cron-secret: A-MESMA-SENHA"
```

A resposta mostra `checked`, `due` e `sent`. Se `sent` for 0 com `due` maior que 0, o
celular não está registrado: repita o passo 6.

## Como funciona

- Ao permitir as notificações, o celular se registra na tabela `push_subscriptions`.
- A cada minuto, o agendador chama `send-reminders`. Ela busca consultas
  agendadas que entram na janela de 1 hora (60 a 30 min antes) ou de 30 minutos
  (30 min até a hora marcada), envia o push e marca a consulta como avisada.
- O horário das consultas é interpretado como horário de Salvador (UTC-3).
- Celulares que não existem mais (app desinstalado) são removidos automaticamente.
