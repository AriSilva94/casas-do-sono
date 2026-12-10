# Sincronização iCal com o Airbnb — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Directus e Airbnb mostram as mesmas datas ocupadas por hospedagem, com conferência no Airbnb ao salvar reserva direta, aviso de "Airbnb ainda não sabe" e notificação de overbooking.

**Architecture:** Duas extensões Directus novas em JS puro, no padrão das existentes: endpoint `ical` (exporta `.ics` por hospedagem e registra leituras do Airbnb) e hook `airbnb-sync` (importação agendada, conferência ao salvar, validação do link). Lógica pura (gerar/ler iCal, decidir ações) em módulos separados testados com `node --test`. Campos e permissões em `backend/scripts/setup-directus.mjs`.

**Tech Stack:** Directus 12.6.1 (extensões `endpoint` e `hook`, `host: ^12.0.0`), Node 24 (`fetch`, `AbortSignal.timeout`, `node:test`), PostgreSQL via knex.

**Spec:** `docs/superpowers/specs/2026-12-10-ical-sync-design.md`

## Pré-requisito

Todo o trabalho acontece na branch `fix/reservation-stay-image`, a pedido do usuário. As alterações anteriores dessa branch (foto da hospedagem copiada na reserva, `stay_image`) já estão em commit próprio antes da Task 1.

## Global Constraints

- Nenhuma dependência nova. Só APIs do Node e do Directus.
- Sem comentários no código (preferência do usuário).
- Datas sempre `YYYY-MM-DD`; "hoje" calculado em `America/Sao_Paulo`.
- `check_out`/`DTEND` é exclusivo: o dia de saída fica livre.
- Só eventos com `SUMMARY` exatamente `Reserved` são reservas do Airbnb; os demais são bloqueios e não são importados.
- A sincronização só altera `check_in`, `check_out`, `status`, `source`, `external_uid` de uma reserva; nunca outros campos.
- Reserva importada nunca é apagada; cancelamento = `status: 'cancelled'`.
- Falha ao baixar o calendário do Airbnb nunca altera reservas e nunca impede a cliente de salvar.
- Link do Airbnb aceito só se `https`, host `airbnb.<tld>` (com ou sem `www.`) e caminho `/calendar/ical/<número>.ics`.
- Link exportado: `SUMMARY:Indisponível`, sem nome, telefone ou valor.
- Textos para a cliente em pt-BR; commits em inglês, conventional commits, sem `Co-Authored-By`.

## Review Focus

1. Airbnb devolve página HTML (login, erro) com status 200 em vez de calendário → tratar como falha, não como "calendário vazio" (senão cancela todas as reservas futuras). Teste na Task 3.
2. `DESCRIPTION` longa do Airbnb com linhas dobradas (CRLF + espaço) e escapes `\n` `\,` → texto inteiro e legível em `notes`. Teste na Task 3.
3. Cliente editou nome/valor de reserva importada e o Airbnb segue igual → próxima sincronização não gera atualização. Teste na Task 4.
4. Limite de datas: evento que termina hoje continua considerado; que terminou ontem é ignorado; reserva importada com saída ontem que sumiu do feed não é cancelada. Teste na Task 4.
5. Hospedagem cujo dia bloqueado da semana é hoje → `.ics` inclui o dia de hoje. Teste na Task 2.

---

### Task 1: Campos, permissões e script de testes

**Files:**
- Modify: `backend/scripts/setup-directus.mjs` (coleções `stays` e `reservations`, bloco de permissão pública em ~405-418)
- Modify: `backend/package.json` (script `test`)

**Interfaces:**
- Produces: campos usados por todas as tasks seguintes.
  - `stays`: `sync_divider` (divider "Sincronização com o Airbnb"), `ical_airbnb_url` (string, input, nota explicando onde copiar no Airbnb), `ical_export_url` (string, readonly), `airbnb_calendar_url` (string, readonly), `ical_last_read_at` (timestamp, readonly), `ical_synced_at` (timestamp, readonly), `ical_sync_status` (text, readonly, multiline).
  - `reservations`: `source` (string, select `direct` "Direta (site, WhatsApp, manual)" / `airbnb` "Airbnb", default `direct`, not null, readonly), `external_uid` (string, hidden), `airbnb_status` (string, readonly, select `pending` "⚠ Airbnb ainda não sabe" / `synced` "✓ Airbnb atualizado"), `airbnb_block_url` (string, hidden), `airbnb_block_link` (alias `presentation-links`, botão "Bloquear no Airbnb agora" com url `{{airbnb_block_url}}`, `hidden` condicionado a `airbnb_status != pending` via `conditions`).
  - `npm test` em `backend/` roda `node --test "directus/extensions/**/*.test.js"`.

- [ ] **Step 1: Adicionar os campos às definições de `stays` (após `reservations` alias) e `reservations` (após `notes`) usando os helpers `field`, `text`, `longText`, `divider`, `choices` existentes.**

- [ ] **Step 2: Restringir a leitura pública de `stays`.** O bloco atual pula a coleção se a permissão já existe. Para `stays`, criar ou atualizar (`PATCH /permissions/:id`) com `fields: ['id', 'status', 'sort', 'name', 'kind', 'capacity', 'image', 'image_alt', 'summary', 'features', 'blocked_weekdays']`. As demais coleções seguem com `['*']`.

- [ ] **Step 3: Preencher `ical_export_url` das hospedagens existentes.** Após criar os campos, para cada `stays` com `ical_export_url` vazio: `PATCH /items/stays/:id` com `` `${publicUrl}/ical/${id}` ``, onde `publicUrl = (process.env.PUBLIC_URL ?? url).replace(/\/$/, '')`.

- [ ] **Step 4: Adicionar `"test": "node --test \"directus/extensions/**/*.test.js\""` a `backend/package.json`.**

- [ ] **Step 5: Rodar o setup no Directus local e verificar**

Run: `cd backend && node scripts/setup-directus.mjs` (com `DIRECTUS_TOKEN`)
Expected: `collection stays: 7 field(s) added`, `collection reservations: 5 field(s) added`, sem erro. Rodar de novo: `0 field(s) added`.

Run: `curl -s "http://localhost:8055/items/stays?fields=ical_airbnb_url" `
Expected: erro 403 ou itens sem o campo. `curl -s "http://localhost:8055/items/stays?fields=name"` continua funcionando, e o site (`frontend`, `npm run dev`) carrega normalmente.

- [ ] **Step 6: Commit**

```bash
git add backend/scripts/setup-directus.mjs backend/package.json
git commit -m "feat: add airbnb sync fields and restrict public stay fields"
```

---

### Task 2: Exportação `.ics` (extensão `ical`)

**Files:**
- Create: `backend/directus/extensions/ical/package.json` (igual ao de `availability`, `name: "ical"`, `type: "endpoint"`)
- Create: `backend/directus/extensions/ical/calendar.js`
- Create: `backend/directus/extensions/ical/calendar.test.js`
- Create: `backend/directus/extensions/ical/index.js`

**Interfaces:**
- Produces:
  - `todayInSaoPaulo(now = new Date()): string` — `YYYY-MM-DD` (via `Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' })`).
  - `buildCalendar({ reservations, blockedWeekdays, today }): string` — `reservations: { id: number, from: string, to: string }[]`, `blockedWeekdays: string[]` (`'0'` domingo … `'6'` sábado), linhas separadas por `\r\n`.
  - `GET /ical/:stay` (aceita `7` ou `7.ics`) → `text/calendar; charset=utf-8`.

- [ ] **Step 1: Escrever os testes**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCalendar, todayInSaoPaulo } from './calendar.js';

test('exports a reservation as an all-day event without guest data', () => {
	const ics = buildCalendar({ reservations: [{ id: 7, from: '2026-12-27', to: '2026-12-29' }], blockedWeekdays: [], today: '2026-12-10' });
	assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
	assert.match(ics, /\r\nEND:VCALENDAR\r\n$/);
	assert.match(ics, /UID:reservation-7@casadosono\r\n/);
	assert.match(ics, /DTSTART;VALUE=DATE:20261227\r\n/);
	assert.match(ics, /DTEND;VALUE=DATE:20261229\r\n/);
	assert.match(ics, /SUMMARY:Indisponível\r\n/);
});

test('expands blocked weekdays for 12 months, including today', () => {
	const ics = buildCalendar({ reservations: [], blockedWeekdays: ['4'], today: '2026-12-10' });
	const starts = [...ics.matchAll(/DTSTART;VALUE=DATE:(\d{8})/g)].map((m) => m[1]);
	assert.equal(starts[0], '20261210');
	assert.match(ics, /DTEND;VALUE=DATE:20261211\r\n/);
	assert.equal(starts.length, 53);
	assert.ok(starts.every((d) => d < '20271210'));
});

test('today is computed in Sao Paulo time', () => {
	assert.equal(todayInSaoPaulo(new Date('2026-12-11T02:00:00Z')), '2026-12-10');
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd backend && npm test`
Expected: FAIL (`Cannot find module './calendar.js'`).

- [ ] **Step 3: Implementar `calendar.js`.** Cabeçalho `VERSION:2.0`, `PRODID:-//casadosono//ical//PT`; um `VEVENT` por reserva e por dia bloqueado de `today` até `today + 364` (UID `weekday-YYYYMMDD@casadosono`, fim = dia seguinte). Aritmética de datas em UTC sobre a string `YYYY-MM-DD`.

- [ ] **Step 4: Rodar e ver passar**

Run: `cd backend && npm test`
Expected: PASS (3 testes).

- [ ] **Step 5: Implementar `index.js`** (`id: 'ical'`). `GET /:file`: extrai o id com `/^(\d+)(\.ics)?$/` (senão 404); lê a hospedagem (`id`, `blocked_weekdays`; 404 se não existe); lê reservas `status = 'confirmed'` com `check_out >= today` (formatar datas como o `day()` de `availability`); responde `buildCalendar(...)`. Depois de responder, grava `stays.ical_last_read_at = new Date()` e `reservations.airbnb_status = 'synced'` onde `id` está entre os exportados e `airbnb_status = 'pending'` (via `database` direto, sem disparar hooks). Erros vão para `next(error)`.

- [ ] **Step 6: Verificar no Directus local**

Reiniciar o container do Directus. Criar uma reserva confirmada para a hospedagem 1.
Run: `curl -i http://localhost:8055/ical/1.ics`
Expected: `200`, `content-type: text/calendar; charset=utf-8`, evento com as datas da reserva, sem nome do hóspede. No Directus, `ical_last_read_at` da hospedagem 1 preenchido. `curl -i http://localhost:8055/ical/abc` → 404.

- [ ] **Step 7: Commit**

```bash
git add backend/directus/extensions/ical
git commit -m "feat: export stay availability as ical feed"
```

---

### Task 3: Leitura do iCal e do link do Airbnb

**Files:**
- Create: `backend/directus/extensions/airbnb-sync/package.json` (`name: "airbnb-sync"`, `type: "hook"`)
- Create: `backend/directus/extensions/airbnb-sync/airbnb.js`
- Create: `backend/directus/extensions/airbnb-sync/airbnb.test.js`

**Interfaces:**
- Produces (todos em `airbnb.js`):
  - `parseCalendar(text: string): { uid: string, start: string, end: string, summary: string, description: string }[]` — lança `Error('Resposta do Airbnb não é um calendário.')` se o texto não contém `BEGIN:VCALENDAR`.
  - `listingId(url: string): string | null`
  - `hostCalendarUrl(id: string): string` → `https://www.airbnb.com.br/multicalendar/${id}`
  - `fetchCalendar(url: string, timeoutMs: number): Promise<{ uid, start, end, summary, description }[]>` — `fetch` com `AbortSignal.timeout`, lança em status não-ok, retorna `parseCalendar(texto)`.
  - `todayInSaoPaulo(now = new Date()): string` — mesma regra da Task 2.

- [ ] **Step 1: Escrever os testes**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listingId, parseCalendar } from './airbnb.js';

const feed = [
	'BEGIN:VCALENDAR', 'VERSION:2.0',
	'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20261227', 'DTEND;VALUE=DATE:20261229', 'UID:abc@airbnb.com', 'SUMMARY:Reserved',
	'DESCRIPTION:Reservation URL: https://www.airbnb.com/hosting/reservations/details/HMX\\nPhone Num',
	' ber (Last 4 Digits): 1234', 'END:VEVENT',
	'BEGIN:VEVENT', 'DTSTART:20270105T140000Z', 'DTEND:20270107T110000Z', 'UID:def@airbnb.com', 'SUMMARY:Airbnb (Not available)', 'END:VEVENT',
	'END:VCALENDAR', '',
].join('\r\n');

test('parses all-day and timed events, unfolding and unescaping', () => {
	assert.deepEqual(parseCalendar(feed), [
		{ uid: 'abc@airbnb.com', start: '2026-12-27', end: '2026-12-29', summary: 'Reserved',
			description: 'Reservation URL: https://www.airbnb.com/hosting/reservations/details/HMX\nPhone Number (Last 4 Digits): 1234' },
		{ uid: 'def@airbnb.com', start: '2027-01-05', end: '2027-01-07', summary: 'Airbnb (Not available)', description: '' },
	]);
});

test('an empty calendar has no events', () => {
	assert.deepEqual(parseCalendar('BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n'), []);
});

test('a non-calendar response is an error, not an empty calendar', () => {
	assert.throws(() => parseCalendar('<html>login</html>'), /não é um calendário/);
});

test('accepts only airbnb ical export links', () => {
	assert.equal(listingId('https://www.airbnb.com.br/calendar/ical/12345.ics?s=abc'), '12345');
	assert.equal(listingId('https://airbnb.com/calendar/ical/9.ics'), '9');
	assert.equal(listingId('http://www.airbnb.com/calendar/ical/9.ics'), null);
	assert.equal(listingId('https://airbnb.com.evil.io/calendar/ical/9.ics'), null);
	assert.equal(listingId('https://www.airbnb.com/rooms/9'), null);
	assert.equal(listingId('não é url'), null);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd backend && npm test`
Expected: FAIL nos testes novos (módulo inexistente); os da Task 2 seguem passando.

- [ ] **Step 3: Implementar `airbnb.js`.** Desdobrar linhas (`\r?\n[ \t]` → nada), separar nome/parâmetros/valor no primeiro `:`, datas = 8 primeiros dígitos do valor formatados `YYYY-MM-DD`, desfazer `\\n`, `\\,`, `\\;`, `\\\\` no `DESCRIPTION`. Host aceito: `/^(www\.)?airbnb\.[a-z]{2,3}(\.[a-z]{2})?$/`.

- [ ] **Step 4: Rodar e ver passar**

Run: `cd backend && npm test`
Expected: PASS (todos).

- [ ] **Step 5: Commit**

```bash
git add backend/directus/extensions/airbnb-sync
git commit -m "feat: parse airbnb ical feeds"
```

---

### Task 4: Decisão da sincronização (função pura)

**Files:**
- Create: `backend/directus/extensions/airbnb-sync/plan.js`
- Create: `backend/directus/extensions/airbnb-sync/plan.test.js`

**Interfaces:**
- Consumes: eventos no formato de `parseCalendar` (Task 3).
- Produces:
  - `planSync({ events, reservations, today, firstSync }): { create, update, adopt, cancel }`
    - `reservations`: reservas da hospedagem `{ id, status, check_in, check_out, source, external_uid }` (datas `YYYY-MM-DD`).
    - `create: { external_uid, check_in, check_out, notes }[]`
    - `update: { id, check_in, check_out, status: 'confirmed' }[]` — só quando algo mudou.
    - `adopt: { id, external_uid }[]` — só com `firstSync`, reserva `source: 'direct'` confirmada com datas exatas iguais.
    - `cancel: number[]` — reservas `source: 'airbnb'` confirmadas, `check_out >= today`, cujo UID não está entre os eventos.
  - `findClash(events, from, to)`: primeiro evento `Reserved` com `start < to && end > from`, ou `undefined`.

- [ ] **Step 1: Escrever os testes**

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findClash, planSync } from './plan.js';

const reserved = (uid, start, end, description = '') => ({ uid, start, end, summary: 'Reserved', description });
const imported = (id, uid, check_in, check_out, status = 'confirmed') => ({ id, status, check_in, check_out, source: 'airbnb', external_uid: uid });
const direct = (id, check_in, check_out) => ({ id, status: 'confirmed', check_in, check_out, source: 'direct', external_uid: null });
const base = { today: '2026-12-10', firstSync: false };
const empty = { create: [], update: [], adopt: [], cancel: [] };

test('creates new reservations and ignores blocks and past events', () => {
	const events = [
		reserved('a', '2026-12-27', '2026-12-29', 'url'),
		{ uid: 'b', start: '2026-12-20', end: '2026-12-22', summary: 'Airbnb (Not available)', description: '' },
		reserved('c', '2026-12-01', '2026-12-09'),
		reserved('d', '2026-12-08', '2026-12-10'),
	];
	assert.deepEqual(planSync({ ...base, events, reservations: [] }), {
		...empty,
		create: [
			{ external_uid: 'a', check_in: '2026-12-27', check_out: '2026-12-29', notes: 'url' },
			{ external_uid: 'd', check_in: '2026-12-08', check_out: '2026-12-10', notes: '' },
		],
	});
});

test('unchanged imported reservation produces nothing', () => {
	const plan = planSync({ ...base, events: [reserved('a', '2026-12-27', '2026-12-29')], reservations: [imported(5, 'a', '2026-12-27', '2026-12-29')] });
	assert.deepEqual(plan, empty);
});

test('date change or reappearance updates only dates and status', () => {
	const plan = planSync({ ...base, events: [reserved('a', '2026-12-28', '2026-12-30')], reservations: [imported(5, 'a', '2026-12-27', '2026-12-29', 'cancelled')] });
	assert.deepEqual(plan.update, [{ id: 5, check_in: '2026-12-28', check_out: '2026-12-30', status: 'confirmed' }]);
});

test('cancels only future imported reservations that disappeared', () => {
	const reservations = [imported(5, 'gone', '2026-12-27', '2026-12-29'), imported(6, 'old', '2026-12-01', '2026-12-09'), imported(7, 'today', '2026-12-08', '2026-12-10')];
	assert.deepEqual(planSync({ ...base, events: [], reservations }).cancel, [5, 7]);
});

test('first sync adopts direct reservations with the exact same dates', () => {
	const events = [reserved('a', '2026-12-27', '2026-12-29'), reserved('b', '2027-01-02', '2027-01-04')];
	const reservations = [direct(5, '2026-12-27', '2026-12-29'), direct(6, '2027-01-02', '2027-01-05')];
	const plan = planSync({ ...base, firstSync: true, events, reservations });
	assert.deepEqual(plan.adopt, [{ id: 5, external_uid: 'a' }]);
	assert.deepEqual(plan.create.map((r) => r.external_uid), ['b']);
	assert.deepEqual(planSync({ ...base, events, reservations }).adopt, []);
});

test('findClash sees only reservations overlapping the range', () => {
	const events = [reserved('a', '2026-12-27', '2026-12-29'), { uid: 'b', start: '2026-12-20', end: '2026-12-22', summary: 'Airbnb (Not available)', description: '' }];
	assert.equal(findClash(events, '2026-12-28', '2026-12-31')?.uid, 'a');
	assert.equal(findClash(events, '2026-12-29', '2026-12-31'), undefined);
	assert.equal(findClash(events, '2026-12-20', '2026-12-22'), undefined);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `cd backend && npm test`
Expected: FAIL nos testes de `plan.test.js`.

- [ ] **Step 3: Implementar `plan.js`.** Eventos considerados: `summary === 'Reserved'` e `end >= today`. Adoção consome a reserva direta (não adotar a mesma duas vezes) e o evento adotado não entra em `create`.

- [ ] **Step 4: Rodar e ver passar**

Run: `cd backend && npm test`
Expected: PASS (todos).

- [ ] **Step 5: Commit**

```bash
git add backend/directus/extensions/airbnb-sync/plan.js backend/directus/extensions/airbnb-sync/plan.test.js
git commit -m "feat: plan airbnb reservation sync actions"
```

---

### Task 5: Importação agendada, status e notificação

**Files:**
- Create: `backend/directus/extensions/airbnb-sync/index.js`

**Interfaces:**
- Consumes: `fetchCalendar`, `todayInSaoPaulo` (Task 3); `planSync` (Task 4); campos da Task 1.
- Produces: `export default ({ schedule, filter, action }, { services, getSchema, database, env, logger }) => { ... }` — a Task 6 adiciona filtros e ações neste mesmo arquivo.

- [ ] **Step 1: Implementar `syncStay(stay)` e o agendamento.**
  - `schedule('*/15 * * * *', ...)` percorre, uma por vez, as hospedagens com `ical_airbnb_url` preenchido. Uma flag em memória impede duas rodadas simultâneas.
  - Por hospedagem: `fetchCalendar(url, 10000)`. Em erro: `ical_sync_status = 'Não foi possível ler o Airbnb (dd/mm hh:mm): <mensagem>'`, nenhuma reserva alterada.
  - Em sucesso: `planSync` com `firstSync = !stay.ical_synced_at` e as reservas da hospedagem; aplica via `ItemsService('reservations', { schema, accountability: null })` para a regra de conflito do `reservation-rules` rodar. Criação com `stay`, `status: 'confirmed'`, `source: 'airbnb'`, `guest_name: 'Airbnb'`, `external_uid`, `notes`.
  - Cada gravação recusada (conflito) vira uma linha: `Conflito: reserva do Airbnb de dd/mm a dd/mm — <mensagem da regra>`.
  - Ao final: `ical_synced_at = now`; `ical_sync_status` = linhas de problema unidas por `\n` (vazio se nenhuma).
  - Notificação: para cada linha de conflito que não estava no `ical_sync_status` anterior, `NotificationsService.createOne({ recipient, subject: 'Conflito de reserva no Airbnb — <nome da hospedagem>', message: <linha>, collection: 'stays', item: String(stay.id) })` para cada usuário ativo da função `Owner`.

- [ ] **Step 2: Verificar com um feed falso**

Sem link real de anúncio, substituir temporariamente `fetchCalendar` em `index.js` por uma função que devolve `parseCalendar(feed)` com o `feed` do teste da Task 3 (não commitar essa troca).
Expected:
- reserva "Airbnb" de 27/12 a 29/12 criada, com a descrição em Observações;
- rodar de novo não cria duplicata nem altera campos editados à mão;
- criar uma reserva direta de 28/12 a 30/12 e rodar de novo após apagar a importada: conflito em `ical_sync_status` e uma notificação no sino para o usuário Owner; rodar de novo não repete a notificação;
- feed devolvendo HTML: `ical_sync_status` com "Não foi possível ler o Airbnb", reservas intactas.

- [ ] **Step 3: Commit**

```bash
git add backend/directus/extensions/airbnb-sync/index.js
git commit -m "feat: import airbnb reservations every 15 minutes"
```

---

### Task 6: Link da hospedagem, conferência ao salvar e aviso "Airbnb ainda não sabe"

**Files:**
- Modify: `backend/directus/extensions/airbnb-sync/index.js`

**Interfaces:**
- Consumes: `listingId`, `hostCalendarUrl`, `fetchCalendar` (Task 3); `findClash` (Task 4).

- [ ] **Step 1: Validar o link na hospedagem.** `filter('stays.items.create'|'stays.items.update')`: se `ical_airbnb_url` vem no payload e não é vazio, `listingId` nulo → erro 400 `INVALID_PAYLOAD` (mesmo formato de `InvalidReservation` em `reservation-rules`) com "Cole o link de 'Exportar calendário' do anúncio no Airbnb (termina em .ics)."; válido → payload recebe `airbnb_calendar_url = hostCalendarUrl(id)`. Vazio → `airbnb_calendar_url = null`. `action('stays.items.create')` grava `ical_export_url = ${env.PUBLIC_URL}/ical/${key}`.

- [ ] **Step 2: Conferir o Airbnb ao salvar reserva direta.** `filter('reservations.items.create'|'reservations.items.update')`: para cada reserva resultante (linha atual + payload) com `source` diferente de `airbnb`, `status` `confirmed`, e quando `stay`, `check_in`, `check_out` ou `status` mudaram, se a hospedagem tem `ical_airbnb_url`:
  - `fetchCalendar(url, 5000)`; `findClash(events, from, to)` encontrado → erro 400 "Estas datas já foram reservadas no Airbnb (dd/mm a dd/mm)."
  - falha ao baixar → segue salvando e grava em `stays.ical_sync_status` "Não foi possível conferir o Airbnb ao salvar a reserva de dd/mm a dd/mm.".
  - payload recebe `airbnb_status: 'pending'` e `airbnb_block_url` = `airbnb_calendar_url` da hospedagem.
  - Payload com `source: 'airbnb'` (criação/adoção pela sincronização) não passa por aqui.

- [ ] **Step 3: Verificar no Directus local** (com o feed falso da Task 5 ou link real)

Expected:
- link `https://www.airbnb.com/rooms/9` na hospedagem → recusado com a mensagem; link `.ics` válido → aceito e `airbnb_calendar_url` preenchido;
- reserva direta de 28/12 a 30/12 com o feed contendo 27/12–29/12 `Reserved` → recusada com "Estas datas já foram reservadas no Airbnb (27/12 a 29/12).";
- reserva direta livre → salva com "⚠ Airbnb ainda não sabe" e botão "Bloquear no Airbnb agora" abrindo `airbnb_calendar_url`; após `curl http://localhost:8055/ical/<id>` vira "✓ Airbnb atualizado" e o botão some;
- Airbnb fora do ar (URL apontando para host inexistente via feed falso que lança) → reserva salva, aviso em `ical_sync_status`;
- reserva em hospedagem sem link do Airbnb → salva sem `airbnb_status`.
- Logado como Owner: sino de notificações visível e notificação da Task 5 legível. Se não for, adicionar `directus_notifications: ['read', 'update']` (filtro `recipient = $CURRENT_USER`) em `grants` do setup e registrar no commit.

- [ ] **Step 4: Rodar a suíte inteira**

Run: `cd backend && npm test`
Expected: PASS (todos).

- [ ] **Step 5: Commit**

```bash
git add backend/directus/extensions/airbnb-sync/index.js backend/scripts/setup-directus.mjs
git commit -m "feat: check airbnb before saving direct reservations"
```

---

## Depois do plano (fora do código)

- Conferir com um link real de anúncio da cliente: `SUMMARY`, `DESCRIPTION`, formato do link e o link do calendário de anfitrião (seção "A confirmar" da spec).
- Passar para a cliente o roteiro de configuração e os combinados da spec.
