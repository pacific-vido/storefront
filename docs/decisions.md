# Принятые решения

## Название

Рабочее имя продукта — Pacificvido. Оно задаётся только в `src/shared/config/index.ts` и не считается утверждённым брендом. Пакет называется `pacific-vido`.

## Референс

Страница https://app.athletesocean.com/home открылась как публичный маркетинговый сайт про тренировки, а не как кабинет после входа. Боковую навигацию, карточки и плеер из кабинета увидеть не удалось. Интерфейс собран по текстовому описанию и логотипу Pacificvido, без чужих знаков и контента.

## Слои

FSD lite: `app → widgets → features → entities → shared`. Соседние features не импортируют друг друга. Каталог комнат и видео в браузере не хранится: фикстур и in-memory репозитория нет.

`cacheComponents` из шаблона Next.js 16 выключен. Сессия аккаунта живёт в браузере, и кэш серверных компонентов ей не нужен.

## Каталог

In-memory демо-репозиторий, фикстуры и экраны, которые только их читали, удалены: главная лента, старый `/rooms`, просмотр видео, `/people/[userId]` и демо-`/settings`. `/` перенаправляет на `/dashboard`. Комнаты, видео, плейлисты и приглашения в браузере не хранятся и не подменяются вымышленными людьми. `/rooms` снова открывается только запросом к Nest API. Видео, люди и плейлисты по-прежнему не возвращены.

Правила доступа, которые раньше проверяла симуляция, для production по-прежнему должен выполнять Nest.js на каждом запросе. Плейлист своих прав не имеет.

## Интерфейс

Светлая и тёмная тема. Переключатель темы стоит в шапке экранов входа и сохраняет выбор в браузере. Цвета светлой темы взяты с публичного Vimeo, потому что https://vimeo.com/home без входа открывает Join: фон `#fafcfd`, текст `#0a0e12`, кнопка `#17d5ff` с тёмным текстом. Слово «Pacificvido» на исходном логотипе тёмно-синее на чёрном, поэтому в шапке стоит волна-знак и название текстом. Чёрный фон знака убран, сама волна остаётся насыщенной. В светлой теме подложка тёмно-серая, в тёмной — светло-серая. Кнопки, поля, вкладки и диалоги — shadcn на Radix: панель диалога непрозрачная, поверх неё отдельный overlay. Логотип и пустое состояние остаются своими, у shadcn нет их аналога.

## Сессия аккаунта

Регистрация, вход и выход ходят в Nest API. Access JWT живёт только в памяти вкладки (`src/shared/api/access-token.ts`). `localStorage`, `sessionStorage` и `BroadcastChannel` для токена не используются. Refresh-cookie ставит backend: HttpOnly, Path=/api/auth. JavaScript её не читает и не удаляет. Локально это SameSite=Lax без Secure. В production — Secure, SameSite=None и Partitioned.

Если при загрузке токена в памяти нет, выполняется один `POST /api/auth/refresh`, затем `GET /api/auth/me`. Параллельные вызовы в одной вкладке ждут один и тот же Promise. Между вкладками тот же refresh занимает Web Locks API, имя `pacificvido-auth-refresh`. Если `navigator.locks` нет, остаётся только защита внутри вкладки: две вкладки могут отправить один refresh одновременно, и API отзовёт всё семейство. Для браузеров без Web Locks это не считается закрытым. Сериализация через lock покрыта unit-тестом координатора, не прогоном в нескольких окнах.

После 401 обычный защищённый запрос обновляет сессию не больше одного раза и повторяет исходный запрос не больше одного раза. Ответ 401 от самого `/api/auth/refresh` новый refresh не запускает.

Локально storefront слушает http://localhost:3001, API — http://localhost:3000. `NEXT_PUBLIC_API_URL` — origin API. Backend `FRONTEND_URL` для этого браузера должен быть `http://localhost:3001`. Текущий локальный backend `.env` указывает production origin Railway; пока он такой, браузер с localhost не пройдёт CORS и Origin на refresh/logout. Переменные Railway не менялись.

Хосты `*.up.railway.app` — разные sites, потому что `railway.app` в public suffix list. SameSite=Lax на такой `fetch` не уходит, и после перезагрузки вкладка не может восстановить сессию: access JWT уже стёрт. Поэтому production-cookie — SameSite=None, Secure и Partitioned: браузер сохраняет её в разделе верхнего сайта и отправляет на `POST /api/auth/refresh` после перезагрузки. CSRF по-прежнему закрывает точная проверка Origin на refresh и logout. CORS не менялся. Локальные `localhost:3001` и `localhost:3000` остаются одним site, там Lax достаточен.

`/` перенаправляет на `/dashboard`. Отдельной демо-сессии нет. Настоящая сессия — `/login`, `/register`, `/dashboard`, `/profile`. Редирект на клиенте не заменяет `JwtAuthGuard`.

## Профиль

`/profile` показывает человека из текущей сессии AuthProvider. Имя уходит только в `PATCH /api/users/me`, и публичные поля из ответа сразу заменяют пользователя в памяти вкладки. Отдельный refresh и повторный вход после смены имени не выполняются. Email остаётся текстом: этот запрос его не меняет. Аватар — инициалы, без записи в storage и без ссылок на объектное хранилище.

Смена пароля вызывает `POST /api/auth/change-password`. После HTTP 200 вкладка забывает access JWT и помечает сессию завершённой без `POST /api/auth/logout` и без нового `POST /api/auth/refresh`: backend уже отозвал все refresh-сессии. Страница входа показывает, что нужно войти снова. Полная перезагрузка по-прежнему пробует обычное восстановление сессии, но отозванная cookie новый access JWT не выдаёт.

Если ответ смены пароля потерялся, интерфейс не утверждает, что пароль остался прежним. Человек может войти заново или открыть Forgot password. Пароли и access JWT не пишутся в localStorage, sessionStorage и логи.

## Одноразовые ссылки

`/verify-email` и `/reset-password` читают `token` из query один раз после гидрации и сразу убирают его из адреса. Вместе с адресом вычищается и копия query внутри служебного состояния истории Next.js: первый `replaceState` сохраняет флаг `__NA`, второй без него просит роутер запомнить уже чистый URL. Секрет остаётся в памяти модуля вкладки. Он не пишется в `localStorage`, `sessionStorage`, cookie, `history.state`, разметку и логи, и не уходит в аналитику: сторонней аналитики на этих страницах нет.

Подтверждение не отправляется само. Нужна кнопка Verify email, чтобы предзагрузка ссылки из письма не использовала одноразовый токен. Повторный клик и повторный монтаж, включая Strict Mode, делят один Promise. Ответ 400 или потерянный ответ закрывает этот токен в памяти вкладки. Обновление той же страницы после успеха читает маркер `pacificvidoOneTime` без секрета и показывает успех, а не ошибку про срок ссылки.

Формат на клиенте — 43 символа base64url, как 32 байта на backend. Другой формат в API не отправляется. Для этих страниц задан `Referrer-Policy: no-referrer` заголовком и meta. Кулдаун 60 секунд после повторной отправки и запроса сброса — только подсказка в интерфейсе. Лимит запросов обеспечивает API. Ответ 400 `password is invalid` на сбросе не сжигает ссылку: пароль совпал с почтой, токен ещё можно использовать.

## Глобальные роли в интерфейсе

`GlobalRole` и `GlobalRoleName` — одно и то же множество: `USER`, `MODERATOR`, `SUPER_ADMIN`. Отдельный тип в административном модуле не заводится. Карточка администратора (`AdminUser`) лежит рядом с профилем сессии в `entities/user` и не содержит хешей пароля, токенов и ключей хранилища.

`/admin` и `/admin/users` — клиентские маршруты того же приложения. `RequireRole` читает `AuthProvider`. Пока сессия восстанавливается, показывается загрузка. Без сессии выполняется тот же переход на `/login`. Перед списком пользователей экран ещё раз вызывает существующий `GET /api/auth/me`. Пока ответ не подтвердил `SUPER_ADMIN`, список не запрашивается и пункт Administration не рисуется. `MODERATOR` и `USER` видят Access denied. Middleware не используется как единственная проверка: актуальная сессия живёт в памяти вкладки.

Навигация кабинета живёт в одном `AppShell` (`src/widgets/app-shell`) для `/dashboard`, `/rooms`, `/profile` и `/admin`. Группа маршрутов `(workspace)` не меняет адреса. Шапка держит стрелку sidebar слева от логотипа, переключатель темы, имя и выход. Пункты Dashboard, Rooms, Profile и Administration → Users стоят в левом sidebar, а не в шапке. Rooms виден всем вошедшим ролям. Administration виден только при `globalRole = SUPER_ADMIN`. С ширины `md` sidebar виден, пока человек не нажмёт стрелку в шапке слева от логотипа: стрелка влево прячет колонку целиком, стрелка вправо возвращает её. Выбор пишется в `pacificvido-sidebar-collapsed` (`1` или `0`); токены, профиль, роли и комнаты туда не пишутся. На ширине меньше `md` колонка не рисуется и открывается существующим Sheet. Страницы входа остаются в `(auth)` без этой оболочки. `RequireRole` по-прежнему закрывает `/admin` и не рисует вторую шапку. Демонстрационный кабинет с вымышленными комнатами и поиском не возвращается.

Запросы идут через `apiRequest`: Bearer access token, один refresh после 401, без нового хранилища токена. Пути: `GET /api/admin/users`, `GET /api/admin/users/:id`, `PATCH /api/admin/users/:id/role`, `PATCH /api/admin/users/:id/status`. Префикс `/api` не дублируется, потому что `NEXT_PUBLIC_API_URL` — origin. Счётчики берут `pagination.total` у трёх запросов с `limit=1` (все, `status=active`, `status=disabled`) и не зависят от поиска и фильтров таблицы. Поиск, роль, статус и `emailVerified` уходят на сервер. `emailVerified=false` передаётся строкой `false`.

`ApiError` хранит HTTP status и машинный `code`. 404 — `not-found`. 409 `LAST_ACTIVE_SUPER_ADMIN` и `SUPER_ADMIN_TARGET_NOT_ELIGIBLE` показываются своими фразами, тело ответа с Prisma или stack на экран не попадает. 403 на административном запросе один раз обновляет профиль через `/api/auth/me`. Если роль уже не `SUPER_ADMIN`, административные данные размонтируются вместе с экраном. Обычная сессия при этом не завершается. 401 после неудачного refresh завершает её так же, как остальные защищённые запросы. Успешная блокировка собственного аккаунта вызывает `endLocalSession` и не повторяет запрос старым access token.

Собственное понижение роли тоже заново читает `/api/auth/me`. Локальная форма роль не закрепляет. Постоянного опроса роли нет. Пока другой администратор не вызвал следующий серверный отказ или человек не открыл раздел заново, открытая страница может показывать прежний интерфейс, но операция с утраченной ролью не считается успешной: 403 останавливает её и убирает данные. Смена аккаунта сбрасывает экран по `user.id`.

Клиентская проверка роли управляет интерфейсом. Она не заменяет Nest и не даёт `SUPER_ADMIN` доступ к чужой приватной комнате.

## Приватные комнаты

`/rooms` и `/rooms/:roomId` живут в том же `AppShell`, что dashboard и профиль. Отдельных маршрутов создания и редактирования нет: формы открываются в существующем Dialog. Подтверждение удаления тоже Dialog с destructive-кнопкой: отдельный пакет AlertDialog не добавлялся.

Пункт Rooms стоит в секции Workspace рядом с Dashboard и не имеет ограничения глобальной роли. Активен он и на списке, и на `/rooms/:roomId`. Мобильное меню берёт те же секции.

Запросы идут через `apiRequest`. Пути: `GET /api/rooms`, `POST /api/rooms`, `GET /api/rooms/:id`, `PATCH /api/rooms/:id`, `DELETE /api/rooms/:id`. `NEXT_PUBLIC_API_URL` остаётся origin без пути. Ответ 204 читается как текст: пустое тело становится `null`, `response.json()` для него не вызывается.

`scope` уходит на сервер: `all`, `owned`, `shared`. Поиск обрезается, ждёт 350 мс и сбрасывает страницу на 1. Клиент не оставляет на экране комнаты предыдущего запроса и предыдущего аккаунта. Список не пишется в `localStorage`. Постоянного опроса нет.

Локальные действия считает `roomActionsFor(myRole)`. Аргумента `globalRole` у этой функции нет. На этом этапе править название, описание и удалять комнату может только `OWNER`. Editor и viewer комнату открывают. После 403 на правке или удалении экран закрывает окно и снова читает комнату. После 404 окно закрывается и показывается одно состояние: комнаты нет или она недоступна. Повторный `POST` после сетевой ошибки сам не отправляется.

Сетка карточек смотрит на ширину контента (`@container`), а не только на окно: одна колонка, две от 40rem, три от 52rem, четыре от 80rem. Скрытый sidebar поэтому может добавить колонку, не меняя ширину окна.

Создание после успеха открывает `/rooms/:roomId`. Короткое уведомление между этими экранами живёт в памяти вкладки. Экран, который открылся после создания, удаления или выхода из комнаты, показывает его. Смена аккаунта, потеря доступа и следующая операция его заменяют или сбрасывают. В `localStorage` оно не пишется.

## Dashboard

`/dashboard` остаётся в том же `AppShell`. Строка Welcome back берёт `displayName` из текущей сессии. Отдельного username в ответе аккаунта нет. Email на этом экране не показывается.

Списки читаются двумя независимыми `GET /api/rooms`: `scope=owned` и `scope=shared`, оба с `page=1` и `limit=4`. Отдельного endpoint, кэша и счётчиков у Dashboard нет. Карточка — существующий `RoomCard`: название, непустое описание, подпись Private room, роль из `myRole` и дата `updatedAt`. Полей, которых нет в `Room`, экран не рисует.

`View all` и `View all rooms` ведут на `/rooms`. Список комнат хранит `scope` в своём состоянии и не читает его из адреса, поэтому ссылка фильтр не передаёт. Создание открывает существующий `CreateRoomDialog` и после успеха переходит на `/rooms/:roomId`.

Пустой список своих комнат — панель «No rooms yet.» с кнопкой создания. Пустой shared — строка «No shared rooms yet.», без большой пустой панели. Ошибка одного списка не скрывает второй. Смена аккаунта сбрасывает оба списка до ответа нового запроса.

## Участники и приглашения

`/rooms/:roomId` остаётся в том же `AppShell`. Вкладки Videos, Playlists, Members и Settings переключаются на клиенте и не перезагружают страницу. Прямой адрес комнаты по-прежнему `/rooms/:roomId`. Videos и Playlists не рисуют загрузку и не подставляют числа: в `RoomResponse` такой статистики нет, в шапке для них стоит «not available». Число участников берётся из `GET /api/rooms/:id/members`, не из локального счётчика.

Кнопки считает `roomActionsFor(myRole)` и `memberMenuActions`. Аргумента `globalRole` нет. `OWNER` приглашает, меняет роли `EDITOR` и `VIEWER`, исключает участников и отзывает приглашения. Свою роль он сменить не может и кнопки Leave room не видит. `EDITOR` и `VIEWER` видят участников и могут выйти. `SUPER_ADMIN` без подходящего `myRole` эти действия не получает. Проверка на экране только скрывает интерфейс.

Запросы идут через `apiRequest`. Пути: `GET` и `PATCH /api/rooms/:id/members/:userId`, `DELETE` того же пути, `POST /api/rooms/:id/leave`, `GET` и `POST /api/rooms/:id/invitations`, `DELETE /api/rooms/:id/invitations/:invitationId`, `POST /api/rooms/invitations/accept`. Ответ 204 по-прежнему читается как пустое тело. Список участников и приглашений в `localStorage` не пишется. Смена аккаунта сбрасывает открытую комнату до прихода нового ответа, и поздний ответ предыдущего запроса на экран не попадает.

Письмо приглашения, которое API не принял, приходит как 503. Экран не пишет, что приглашение отправлено. Известные 409 показываются своими фразами. Email участников из списка членства не запрашивается и не рисуется: в этом ответе его нет.

Ссылка из письма открывает `/invitations/accept?token=...`. Страница в группе `(auth)`, не в `AppShell`, с `Referrer-Policy: no-referrer`. Токен один раз читается из query, сразу убирается из адреса и из `history.state` и живёт только в памяти модуля вкладки. В `localStorage`, `sessionStorage` и cookie он не пишется. Пока сессии нет, экран уходит на `/login?returnUrl=/invitations/accept` и не вызывает принятие. `returnUrl` принимается только как точное совпадение с `/invitations/accept`: чужой адрес, токен в этом параметре и внешний URL отбрасываются. После входа, регистрации или повторной отправки письма тот же путь возвращает человека на принятие. Неподтверждённый email не отправляется в `POST /api/rooms/invitations/accept`. Ответ 400 `Invitation is invalid or has expired` показывает один экран ошибки и не разбирает токен, чтобы угадать причину. Успех открывает `/rooms/:id` из `RoomResponse`.

## Уведомления

Короткий итог действия — тост в правом верхнем углу (`notify` в `src/shared/ui/toast.tsx`). Он исчезает сам через 5 секунд. Постоянная плашка в теле страницы для такого текста не используется: приглашение, роль, комната, имя, завершение сессии и отказ в действии идут одним и тем же путём. Ошибка конкретного поля, текст внутри ещё открытого диалога и экран, который объясняет следующий шаг (подтвердите почту), остаются в потоке страницы.

## Зависимости

Next.js 16.4, React 19.3, Tailwind CSS 4, Vitest 5, TypeScript 5. `@types/node` обновлён до 24, потому что локальный Node — 24, а Vitest 5 не принимает типы Node 20. `npm audit fix --force` не запускался: предложенный фикс откатывает `eslint-config-next` на 14.

## Railway

На Railway выкладывается этот frontend, одним web-сервисом. Nest.js, PostgreSQL и хранилище видео по-прежнему отдельные сервисы. Секретов в этом приложении нет: Railway сам задаёт `PORT`. Постоянные видео не должны зависеть от локального диска инстанса; файл здесь не сохраняется.

`NEXT_PUBLIC_API_URL` — публичный `https`-origin Nest API, без пути. В образ он попадает только на `next build`: в `Dockerfile` он объявлен как `ARG`, потому что Railway передаёт переменные сервиса в Docker-сборку только так. Значение `http://localhost:3000` из `.env.example` для этого сервиса не подходит.

Сборка — `output: "standalone"`. `next build` не кладёт `public` и `.next/static` в standalone, поэтому `scripts/prepare-standalone.mjs` копирует их после сборки. Образ описан в `Dockerfile` (`node:24-alpine`): Railway подхватывает его сам. `railway.json` не добавлялся — для новых сервисов Config as Code уже не действует. Процесс слушает `0.0.0.0` и переменную `PORT`, потому что Docker подставляет свой `HOSTNAME`, и без переопределения прокси Railway до сервера не доходит. Единственная картинка — локальный логотип, оптимизатор `next/image` выключен, `sharp` не нужен. Проверка живости — `GET /health`.

## Personal video upload (PV-UI-001)

`/videos` uses the protected workspace and the existing authenticated API. Only personal videos are requested; creation omits room and visibility fields. Browser-to-R2 PUT uses an untyped Blob slice (no custom signed headers and no credentials), sequential parts and URL batches of eight. ETags remain exactly as returned; GET session / ListParts is authoritative on resume. A failed PUT or missing ETag is not a successful part. The next explicit retry renews URLs for unconfirmed parts. No automatic retry loop.

Fingerprint v1: 4 MiB chunks, native SHA-256 over each chunk, lowercase hex concatenation in order, then native SHA-256 of UTF-8 `pv-file-v1:<decimal-size>:<concatenated-hex-digests>`. It is deterministic and content-sensitive with bounded memory, not a standard whole-file SHA-256. The server treats it as an opaque fingerprint. One UUID is kept per logical create, including ambiguous create retries. File, session, signatures, idempotency key and ETags are memory-only; logout/account switch/navigation clears the mounted workflow. Cross-reload discovery and new sessions for expired uploads are not implemented; terminal state is reported, then a new explicit upload is possible. An uncertain complete can be reconciled with the same part list and session. Cancellation never equates a stopped browser transfer with confirmed server abort.

The visible page refreshes at most 30 times at 5-second intervals while an item is UPLOADING or PROCESSING, then offers manual refresh. Transfer progress is not processing status; the backend list and terminal responses are authoritative. Playback, editing/deletion and room placement are not included. Real dev R2, CORS and worker READY still require an isolated environment check before acceptance.

## Personal video playback (PV-UI-002)

`/videos` keeps the personal library as a YouTube-style row: a 16:9 preview on the left, the owner initials and `displayName`, then the title, with a three-dot menu on the right. Status badges and a Watch button are not shown on the row. `GET /api/videos` does not return thumbnail URLs, so the preview uses the local image `/videos/thumbnail-placeholder.svg`. When the list later returns a signed thumbnail URL, that image replaces the placeholder. The list still does not request playback. A READY row opens `/videos/:videoId` from a click on the card, except the three-dot menu, or from Watch in that menu. Other statuses stay on the row and do not request playback. The watch page looks up the video in the signed-in library, then calls `POST /api/videos/:videoId/playback` with an empty JSON body through the authenticated transport. The native `<video>` element uses `controls`, `playsInline`, `preload="metadata"` and the returned poster. Signed URLs stay in memory for the open page only: they are not written to `localStorage`, `sessionStorage`, the route, or logs. Leaving the page, logout and account switch abort the request, pause the element and clear `src` and `poster`.

The grant lasts at most five minutes. Near expiry the player asks the same endpoint again, restores the current time and paused or playing intent, and stops after a bounded number of renewals or when access is denied. The original file is never requested. Room playback, a public watch page and share links are out of scope. `/videos/:videoId` is a private page for the signed-in owner's library.

Browser playback needs development R2 CORS for the storefront origin: `GET` and `HEAD`, request header `Range`, and exposed range response headers. Required development origin for local smoke is `http://localhost:3001`. Production origin is the deployed storefront origin and is not changed here. This task does not change bucket CORS. A 2026-12-22 development R2 check received HTTP 206 for a Range GET and no `Access-Control-Allow-Origin` for `http://localhost:3001`. If that CORS header is missing, the API grant can succeed and the media element still fails.

## Personal video upload page (PV-UI-003)

Upload from `/videos` opens `/videos/upload` instead of a dialog. The page holds the file picker, title and description. The native file control stays labelled and keyboard-reachable, but it is visually covered by a dashed drop area so the field lines up with the other inputs. Cancel before a transfer starts returns to the library and discards the draft. After a transfer starts, Cancel upload uses the existing cancel path, then returns to the library. The upload API, fingerprint and resume rules stay the same.
