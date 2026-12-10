# Sincronização de calendário (iCal) com o Airbnb

## Por quê

A cliente usava o Hospedin, que sincronizava a agenda com Airbnb e Booking. Ao trocar pelo sistema próprio (Directus + site), ela não pode perder isso: sem sincronização, uma reserva feita no WhatsApp não bloqueia o Airbnb, e uma reserva do Airbnb não aparece no site — risco de overbooking. É a funcionalidade que mais justifica a mensalidade.

## Objetivo

As agendas do Directus e do Airbnb mostram as mesmas datas ocupadas, para cada uma das ~60 hospedagens, cada uma com anúncio próprio no Airbnb, e a janela de overbooking causada pelo atraso de sincronização fica fechada ou visível.

## Não-objetivos

- **Booking nesta fase.** O iCal do Booking não diferencia reserva de bloqueio, e não sabemos se ele reexporta as datas que importa (eco). Sem acesso a um anúncio para testar, fica para uma fase seguinte (teste de eco e, se necessário, leitura dos e-mails de confirmação). Enquanto isso, as reservas do Booking continuam manuais no Directus, como hoje.
- Integração por API oficial (channel manager): exige parceria com o Airbnb.
- Sincronizar preço, nome ou contato do hóspede (iCal não carrega isso).
- Aviso por e-mail ou WhatsApp. Nesta fase o aviso é a notificação do próprio Directus.
- Migrar dados do Hospedin.

## Anti-objetivos (falha mesmo funcionando)

- Sobrescrever ou apagar o que a cliente digitou numa reserva importada.
- Cancelar reservas porque o Airbnb ficou fora do ar ou parou de listar eventos antigos.
- Gravar overbooking em silêncio.
- Impedir a cliente de trabalhar porque o Airbnb está fora do ar.
- Expor no site público links, alertas ou dados de reserva.

## Abordagens consideradas

- **A. Tudo dentro do Directus (escolhida).** Endpoint de exportação + hook agendado de importação, no padrão das extensões `availability` e `reservation-rules`. Sem servidor, deploy ou credencial extra.
- **B. Serviço separado (cron) gravando via API do Directus.** Mais uma peça para hospedar e monitorar e um token para guardar, sem ganho real nesta escala.
- **Serviço pago de sincronização.** Não coloca as reservas dentro do Directus. Descartado.

## Design

### Modelo de dados (em `backend/scripts/setup-directus.mjs`)

Hospedagem (`stays`), novo grupo "Sincronização com o Airbnb":

- `ical_airbnb_url`: link "Exportar calendário" do anúncio no Airbnb (colado pela cliente). Validado: só `https` em domínio `airbnb.*`.
- `ical_export_url`: só leitura, o link desta hospedagem para colar no Airbnb (exibido para cópia).
- `airbnb_calendar_url`: só leitura, link do calendário de anfitrião do anúncio, montado a partir do número do anúncio contido em `ical_airbnb_url`.
- `ical_last_read_at`: só leitura, última vez que o Airbnb leu nosso link.
- `ical_synced_at`: só leitura, última importação bem-sucedida.
- `ical_sync_status`: só leitura, texto com o último problema (link inválido, Airbnb fora do ar, conflito). Vazio quando tudo certo.

Reserva (`reservations`):

- `source`: Origem — `direct` (padrão: site/WhatsApp/manual) ou `airbnb`. Só leitura. Pensado para receber `booking` depois.
- `external_uid`: UID do evento no Airbnb, oculto. Identifica o mesmo evento entre sincronizações.
- `airbnb_status`: só leitura, só para reservas diretas de hospedagens com Airbnb ligado: "⚠ Airbnb ainda não sabe" ou "✓ Airbnb atualizado".
- Botão "Bloquear no Airbnb agora" (interface de links do Directus) que abre o `airbnb_calendar_url` da hospedagem.

**Permissão pública.** Hoje o público lê `stays` com `fields: ['*']`. Os campos novos de `stays` não podem ficar públicos (o link do Airbnb dá acesso ao calendário dela; o status pode citar hóspedes). A permissão pública de `stays` passa a listar os campos que o site usa, sem os de sincronização.

### Exportação (Directus → Airbnb)

Extensão endpoint `ical`: `GET /ical/:stayId` devolve `text/calendar` com:

- Reservas confirmadas da hospedagem com saída a partir de hoje, de qualquer origem.
- Os dias da semana bloqueados (`blocked_weekdays`) expandidos como eventos de uma noite para os próximos 12 meses. Senão, o Airbnb vende os dias de faxina.
- Eventos de dia inteiro (`DTSTART;VALUE=DATE` / `DTEND;VALUE=DATE`), com `DTEND` = dia de saída, como já é a semântica do sistema.
- `SUMMARY` genérico ("Indisponível"), sem nome nem telefone do hóspede: o link é público.

Público sem autenticação, como o `availability`, que já expõe as mesmas datas.

Cada leitura grava `ical_last_read_at` na hospedagem e marca como "✓ Airbnb atualizado" as reservas diretas que estavam no arquivo entregue. Como o link só é cadastrado no Airbnb, toda leitura é considerada do Airbnb.

### Importação (Airbnb → Directus)

Extensão hook com `schedule` a cada 15 minutos, percorrendo as hospedagens uma por vez. Para cada hospedagem com `ical_airbnb_url` preenchido:

1. Baixa o `.ics` (tempo limite de ~10 s). Se falhar, registra em `ical_sync_status` e **não altera nada**.
2. Interpreta os eventos de dia inteiro (UID, início, fim, SUMMARY, DESCRIPTION). Ignora eventos que já terminaram.
3. Para cada evento com `SUMMARY` "Reserved" (reserva real):
   - **UID novo:** cria a reserva confirmada, com `source` `airbnb`, `guest_name` "Airbnb" e `notes` com a descrição do evento (link da reserva e 4 últimos dígitos do telefone).
   - **UID existente:** atualiza só `check_in`, `check_out` e, se estava cancelada, volta para confirmada. Nenhum outro campo é tocado.
4. Eventos com outro `SUMMARY` ("Airbnb (Not available)"): são bloqueios — eco das datas que exportamos ou bloqueio manual no Airbnb. Não são importados. Por isso, a cliente bloqueia datas pelo Directus, que é a agenda principal; o bloqueio manual no Airbnb (botão "Bloquear no Airbnb agora") serve só para antecipar o que o Directus já tem.
5. **Reserva importada cujo UID sumiu do Airbnb e a saída é hoje ou depois:** passa para Cancelada (nunca apagada). Reservas passadas não são tocadas, porque o Airbnb para de listar eventos antigos.

**Primeira sincronização de uma hospedagem.** Antes da sincronização, a cliente já cadastrava à mão no Directus as reservas do Airbnb. Sem tratamento, cada uma viraria um conflito falso. Só na primeira importação de cada hospedagem (`ical_synced_at` vazio), um evento "Reserved" com as mesmas datas exatas de uma reserva direta existente **adota** essa reserva (vira `source` `airbnb` com o `external_uid`), sem tocar nos outros campos. Datas diferentes seguem a regra normal de conflito.

**Conflito (overbooking).** A gravação passa pela regra de conflito do `reservation-rules`. Se uma reserva real do Airbnb colide com uma reserva existente: não grava, registra em `ical_sync_status` com as datas e a reserva com que colidiu, e envia uma notificação do Directus para os usuários da função Owner. Notifica uma vez por evento em conflito, não a cada 15 minutos.

### Conferência na hora de salvar (fecha a janela Airbnb → Directus)

No `reservation-rules`, ao criar uma reserva direta confirmada, ou ao mudar as datas ou a hospedagem de uma, se a hospedagem tem `ical_airbnb_url`: baixa o `.ics` do Airbnb na hora (tempo limite ~5 s). Se um evento "Reserved" colide, recusa com "Estas datas já foram reservadas no Airbnb (dd/mm a dd/mm)". Se o Airbnb não responder, **salva assim mesmo** e registra o aviso em `ical_sync_status`. Não roda para reservas importadas nem canceladas.

### Janela Directus → Airbnb

Não dá para forçar o Airbnb a ler nosso link. Toda reserva direta (ou mudança de datas) de hospedagem com Airbnb ligado nasce com "⚠ Airbnb ainda não sabe" e o botão "Bloquear no Airbnb agora". Vira "✓ Airbnb atualizado" na próxima leitura do Airbnb. Para entradas próximas, a cliente bloqueia pelo botão; para as distantes, espera o ✓. Risco restante: um hóspede do Airbnb reservando nos segundos entre ela salvar e bloquear.

### Datas e fuso

"Hoje" é calculado no fuso `America/Sao_Paulo` (o container roda em UTC; perto da meia-noite o dia seria outro).

## Decisões deixadas para quem implementar

- Parser de iCal próprio (o formato do Airbnb é simples: eventos de dia inteiro, com quebra de linha dobrada) ou dependência. Preferência: parser próprio pequeno, com teste.
- Desfazer as dobras de linha do iCal e tratar `DTSTART` sem `VALUE=DATE` (cortar para a data).
- Texto exato de `ical_sync_status` e das notificações; exibição do link de exportação.
- Como guardar se um conflito já foi notificado.
- Lista exata de campos públicos de `stays` (os que `frontend/src/lib/directus.ts` usa).

## Testes

Teste com `node --test`, sem dependência, cobrindo o parser (eventos de amostra do Airbnb) e a regra que decide entre criar, atualizar, adotar, cancelar, ignorar bloqueio e conflito.

## Configuração pela cliente (uma vez por hospedagem)

1. Copiar `ical_export_url` do Directus para "Importar calendário" do anúncio no Airbnb.
2. Copiar o link de "Exportar calendário" do anúncio no Airbnb para `ical_airbnb_url`.

## Combinar com a cliente

- Reservas do Booking continuam manuais no Directus.
- Bloqueios de datas são feitos no Directus, não no Airbnb.
- O que fazer ao receber uma notificação de conflito.

## A confirmar com um anúncio real

- `SUMMARY` "Reserved" para reservas e "Airbnb (Not available)" para bloqueios; conteúdo de `DESCRIPTION`.
- Formato do link de exportação (de onde sai o número do anúncio) e do link do calendário de anfitrião.
- Se o ajuste divergir, muda só o parser e a montagem do link.
- Se a função Owner recebe e lê notificações do Directus sem permissão extra.
