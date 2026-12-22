# Архитектура приложения и доставки

## Три Views в комплекте от 22 декабря 2026

Каждый инструмент чтения открывает собственный React-компонент.

| MCP Tool | React entry | UI resource |
| --- | --- | --- |
| `get-products` | `src/views/products.tsx` | Отдельный `products.html` |
| `get-product-details` | `src/views/product-details.tsx` | Отдельный `product-details.html` |
| `get-cart` | `src/views/cart.tsx` | Отдельный `cart.html` |
| `add-to-cart` | Нет | Нет |
| `update-cart-item` | Нет | Нет |
| `remove-from-cart` | Нет | Нет |

Skybridge 2.1.0 регистрирует ресурсы из `view.component` и передаёт URI через
`_meta.ui.resourceUri` (также поддерживает совместимое `ui/resourceUri`).
HTML и entry bundles генерирует SDK; `.skybridge/views.d.ts` вручную не меняется.
Каждая View зарегистрирована за одним инструментом. Все три CSP допускают
`https://fakestoreapi.com`, как исходный каталог. Новые домены изображений
потребуют отдельной корректировки CSP, если они появятся в данных.

```mermaid
flowchart LR
    DB[(Supabase)] --> Tool[MCP handler + Zod]
    Tool --> Result[structuredContent + text content]
    Result --> Host[MCP host]
    Host --> Initial[useToolInfo: initial output]
    Initial --> View[products / product-details / cart]
    View --> Hook[useCart / useProductDetails]
    Hook --> Call[typed useCallTool]
    Call --> Host
    Host --> Tool
```

Браузер не подключается к Supabase. `ProductDetails` использует `product.image`,
название, категорию, описание, цену и `product.id` из одного результата.
`ProductImage` показывает доступную заглушку при пустом/неработающем URL.
Компоненты `ProductDetails` и `CartPanel` переиспользуются в самостоятельных
Views и локальных экранах каталога; сами entry-компоненты друг в друга не вложены.
Таким образом `useToolInfo` всегда читает контекст правильного инструмента.

### Локальное состояние и ошибки

`useInvocation` отслеживает `viewUUID` результата хоста. При новом вызове в том
же iframe локальная навигация и результаты чтения сбрасываются. Для ошибок без
метаданных хук использует исходный MCP-результат и распознаёт `isError` даже
при отсутствии `structuredContent`. Начатая запись сохраняет блокировку.
Если исход добавления неизвестен, ручное чтение показывает количество этого
товара и разрешает следующую попытку.

- `useProductDetails`: исходный host output без повторного запроса; загрузка
  выбранного ID через `useCallTool`; счётчик запросов отбрасывает запоздавшие
  успехи и ошибки. При смене ID прежние детали скрываются до нового результата.
- `useCart`: исходный результат `get-cart` без запроса при mount; отдельное
  локальное состояние чтения, ошибок и блокировок. Открытие корзины из каталога
  и ручное обновление делают новый `get-cart`. После локального запроса старый
  host snapshot больше не используется как fallback.
- Запись проверяет `productId` и `saved`/`removed`. После подтверждения запускается
  `get-cart`; блокировка товара снимается после завершения проверки. Если запись
  подтверждена, а чтение не удалось, UI сообщает именно об ошибке обновления,
  не предлагает повторять запись и скрывает прежние суммы.
- Повторные и конфликтующие действия над одним товаром блокируются синхронным
  `ref`, включая клики до нового render. Разные товары можно добавлять параллельно.
  Изменение отображаемого количества и удаление ждут достоверного снимка корзины;
  запросы записи/проверки инвалидируют более ранние чтения. Ошибка одного товара
  не исчезает от успеха другого. Успешное ручное чтение снимает прежние ошибки.
- `Products` хранит `catalog | details | cart`, фильтры и раскрытие планировщика
  через React state. Каталог и Scenario Modeler остаются смонтированными под
  `hidden`, но виден и доступен для взаимодействия только выбранный экран.

Состояние hooks принадлежит одному экземпляру UI. Общего кэша, глобального store,
polling, Realtime и BroadcastChannel нет. Корзина в другом iframe остаётся своим
снимком до явного обновления или нового вызова инструмента. Это сознательная
граница текущей работы; State Scope и Controllers/Binders отложены.

Все шесть tools сохраняют текстовый `content` и structured results. В клиенте
без UI агент использует эти результаты; Skill не обещает там графический экран.

### Безопасная локальная приёмка

`node scripts/preview-mock.mjs` запускает существующий `app.run()` и штатный
DevTools с backend-модулем из `tests/fixtures/supabase.mjs`. Подмена действует
только в этом процессе: фиктивные env, корзина в памяти, запрет server-side fetch,
отключённая загрузка `dotenv/config` и закрытый deploy route. Production entry,
зависимости и `.env` не меняются. Подробности: [LOCAL-ACCEPTANCE.md](LOCAL-ACCEPTANCE.md).

## Доставка и исторические проверки

`ChatGPT / Codex → HTTPS Streamable HTTP → существующий Skybridge на Alpic → Supabase`.
Три read tools связаны с соответствующими React Views; MCP Apps хост получает
HTML/JS с сервера. Skill устанавливается из пакета. Серверное `skills: true` сохранено,
но не заменяет установленный Skill.

```text
shopping-cart/
  plugin.json
  mcp.json
  .codex-plugin/plugin.json
  .mcp.json
  skills/shopping-assistant/SKILL.md
```

Основной формат — Agent Plugins 1.0. `mcp.json`: `streamable-http`, URL Alpic,
без credentials и необязательного auth extension. Codex overlay: `./skills/`, `./.mcp.json`,
совместимый транспорт `http`. Дубликаты генерируются и сверяются. Не предполагается
слияние форматов. Marketplace не находится внутри plugin ZIP.

Эксперимент с Codex 0.169.0-alpha.11.1 выявил: поле `extensions` внутри сервера
в переносимом mcp.json отвергается (`unknown field extensions`), хотя описано
документацией OpenAI. Для этого публичного no-auth endpoint оно не требуется.
Оставлена минимальная конфигурация type + url; compatibility overlay сохранён.

Рабочий TEST 1.0.1 прочитан через Plugin Creator: Skill и привязка к приложению
автора подтверждены. Локальный `.app.json` относится к другому прежнему экземпляру.
Обе привязки не являются универсальным адресом сервера. Пользовательская правка
сохранена, ссылки на неё и сами ID исключены из поставки.

Импорт `mcp.json` не доказывает активацию MCP в ChatGPT. Поэтому есть маршрут ZIP
и дополнительная регистрация в аккаунте получателя с добавлением Skill в тот же
плагин. Результат проверяется фактическими вызовами. Публичной публикации нет.

## Ограничения демо

- Один серверный `DEMO_CART_ID`, без OAuth и изоляции пользователей.
- Add использует read + upsert; одновременные добавления разных клиентов не
  гарантируют атомарное суммирование. Промышленное решение потребует SQL/RPC;
  схема БД и данные в этой работе не менялись.
- Нет оплаты и checkout. Scenario Modeler только сравнивает варианты в React.
- Новая версия не прошла визуальную приёмку в реальном ChatGPT/Codex: браузерный
  host рабочей среды недоступен. Успех unit/build checks не заменяет эту проверку.
- Claude вне приёмки; ресурс MCP Apps есть, фактический запуск не проверен.

## Источники, проверенные 19 ноября 2026

- [OpenAI: упаковка и marketplace](https://developers.openai.com/plugins/build/plugins)
- [OpenAI: custom MCP](https://developers.openai.com/api/docs/guides/custom-mcp-server)
- [OpenAI: подключение и тесты](https://developers.openai.com/plugins/deploy/connect-chatgpt)
- [OpenAI: личная регистрация](https://developers.openai.com/plugins/quickstart)
- [OpenAI Help: ZIP и права](https://help.openai.com/en/articles/20001256-plugins-in-chatgpt)
- [ChatGPT Learn: клиенты](https://learn.chatgpt.com/docs/plugins)
- [MCP Apps](https://modelcontextprotocol.io/docs/extensions/apps)
- [Skybridge: chatgpt-app-builder](https://github.com/alpic-ai/skybridge/blob/main/skills/chatgpt-app-builder/SKILL.md)
- [Skybridge: tools/views](https://github.com/alpic-ai/skybridge/blob/main/skills/chatgpt-app-builder/references/fetch-and-render-data.md)

Также использованы установленные инструкции Plugin Creator `plugin-packages.md`,
`zip-requirements.md`, `account-updates.md` и исходники Skybridge 2.1.0/MCP SDK 2.4.0.
При расхождении примеров ID в документации используется фактически прочитанная
привязка аккаунта, без ручного преобразования префиксов.
