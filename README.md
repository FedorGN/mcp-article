# mcp-article

Локальная демонстрация Model Context Protocol (MCP) на примере магазина. Создайте пользователя и продукт в React, оформите заказ через MCP-клиент и увидите результат в том же интерфейсе. FastMCP и React работают с общими данными через REST API FastAPI.

## Быстрый старт

Установите Docker с Compose и запустите проект из корня репозитория.

```sh
docker compose up --build
```

| Сервис Compose | Назначение | Адрес |
| --- | --- | --- |
| `frontend` | React-интерфейс для пользователей, продуктов и заказов | <http://127.0.0.1:5173> |
| `backend` | REST API и gRPC-Web для вопросов к базе | <http://127.0.0.1:8000/docs> |
| `mcp` | FastMCP по Streamable HTTP | `http://127.0.0.1:8001/mcp` |

Compose публикует порты на `127.0.0.1`, поэтому подключайте MCP-клиент с той же машины. При первом запуске SQLAlchemy создаёт пустые таблицы `users`, `products` и `orders`.

## Вопросы к базе через OpenAI

Создайте [API-ключ OpenAI](https://platform.openai.com/api-keys). В корне проекта скопируйте `.env.example` в `.env`.

```powershell
Copy-Item .env.example .env
```

Откройте `.env` и вставьте ключ после `OPENAI_API_KEY=`. Модель по умолчанию задаёт `OPENAI_MODEL=gpt-5.4-mini`. Docker Compose передаёт ключ только контейнеру `backend`. Файл `.env` исключён из Git.

```sh
docker compose up --build --remove-orphans
```

На <http://127.0.0.1:5173> в блоке «Вопрос к базе» можно спросить «Какие товары есть и сколько они стоят?» или «Какие заказы есть у Анны?». Добавьте соответствующие данные в интерфейсе, чтобы получить содержательный ответ.

Браузер отправляет вопрос по gRPC-Web на `/rpc`, а Vite проксирует запрос в FastAPI. Обработчик обращается к OpenAI Responses API, выполняет выбранные моделью инструменты чтения через отдельный сервис FastMCP и возвращает итоговый ответ. OpenAI получает текст вопроса и результаты чтения, включая имена пользователей. FastAPI убирает email из списка пользователей перед отправкой и разрешает модели только операции чтения.

## Проверка gRPC-Web без ключа OpenAI

1. Откройте <http://127.0.0.1:5173>. В блоке «Вопрос к базе» уже подставлено «Сколько пользователей?». Нажмите «Спросить».
2. На пустой базе появится «Всего пользователей: 0.». Добавьте пользователя в одноимённом разделе и задайте вопрос снова. Число должно увеличиться на один.
3. Во вкладке Network инструментов разработчика найдите `POST /rpc/store.v1.StoreQuestions/Ask`. Тип содержимого запроса `application/grpc-web+proto` показывает, что браузер отправил бинарный запрос gRPC-Web.

Без ключа обработчик вызывает MCP-инструмент `count_users` напрямую. FastAPI считает записи в SQLite через `GET /api/users/count`. В этом режиме форма распознаёт вопросы о количестве пользователей.

Контракт RPC хранится в `frontend/proto/store/v1/questions.proto`. После изменений контракта выполните `npm ci` и `npm run proto:generate` в каталоге `frontend` для обновления клиента. Для обновления Python-кода сервиса установите генераторы и выполните вторую команду из того же каталога.

```sh
python -m pip install protoc-gen-py==0.7.0 protoc-gen-connectrpc==0.14.0
npm run proto:generate:python
```

Тот же инструмент можно вызвать напрямую через MCP Inspector.

```sh
npx -y @modelcontextprotocol/inspector --cli http://127.0.0.1:8001/mcp --transport http --method tools/call --tool-name count_users
```

## Создание заказа через MCP

1. В React откройте «Пользователи» и добавьте пользователя, например Анну с адресом `anna@example.com`.
2. В разделе «Продукты» добавьте «Клавиатуру» по цене `1299` центов.
3. Подключите MCP-клиент к `http://127.0.0.1:8001/mcp` по Streamable HTTP. Вызовите `list_users` и `list_products`, чтобы узнать ID созданных записей.
4. Вызовите `create_order`, подставив свои ID. В примере оба ID равны `1`.

   ```json
   { "user_id": 1, "product_id": 1, "quantity": 2 }
   ```

5. Проверьте `total_cents` в ответе. Для двух клавиатур это `2598`. Вызовите `list_orders` или нажмите «Обновить» в разделе «Заказы» на фронтенде, чтобы увидеть ту же запись.

Список инструментов можно проверить через MCP Inspector. Для этой команды нужен Node.js с `npx`. [Документация MCP Inspector](https://modelcontextprotocol.io/docs/tools/inspector)

```sh
npx -y @modelcontextprotocol/inspector --cli http://127.0.0.1:8001/mcp --transport http --method tools/list
```

## Архитектура

```mermaid
flowchart LR
    Client["MCP-клиент"] -->|Streamable HTTP| MCP["FastMCP"]
    Browser["React в браузере"] -->|/api и /rpc| Vite["Vite"]
    Vite -->|REST и gRPC-Web| API["FastAPI"]
    API -->|MCP Streamable HTTP| MCP
    API -->|Responses API| OpenAI["OpenAI"]
    MCP -->|REST| API
    API -->|SQLAlchemy| DB[(SQLite)]
```

Код сервисов находится в каталогах `frontend/`, `backend/` и `mcp-server/`. В сети Compose Vite и FastMCP получают адрес FastAPI `http://backend:8000` через `API_BASE_URL`. FastAPI получает адрес MCP-сервера через `MCP_URL` и путь к SQLite через `DATABASE_URL`. Файл базы `/data/app.db` хранится в именованном томе `sqlite_data`.

## REST API

| Ресурс | Коллекция | Поля для `POST` и `PUT` |
| --- | --- | --- |
| Пользователи | `/api/users` | `name`, `email` |
| Продукты | `/api/products` | `name`, `price_cents` |
| Заказы | `/api/orders` | `user_id`, `product_id`, `quantity` (по умолчанию `1`) |

Для каждой коллекции `GET` возвращает список с параметрами `offset` и `limit`, а `POST` создаёт запись. Маршрут `/{id}` в каждой коллекции поддерживает `GET`, `PUT` и `DELETE`. Доступность API можно проверить по адресу <http://127.0.0.1:8000/health>.

В заказе один вид продукта с заданным количеством. Бэкенд фиксирует цену за единицу при создании заказа или замене продукта. В ответе поля `unit_price_cents` и `total_cents` содержат цену и итог в центах. Чтобы удалить пользователя или продукт, сначала нужно удалить связанные заказы или изменить их ссылки.

## Инструменты MCP

| Инструмент | Действие |
| --- | --- |
| `list_users` | Показать пользователей и их ID |
| `count_users` | Вернуть общее количество пользователей в поле `count` |
| `list_products` | Показать продукты, их ID и цены |
| `list_orders` | Показать заказы и итоговые суммы |
| `create_order` | Создать заказ по `user_id`, `product_id` и `quantity` (по умолчанию `1`) |

Инструменты `list_*` принимают `limit` (по умолчанию `50`, максимум `100`) и `offset` (по умолчанию `0`). Каждый успешный вызов `create_order` создаёт отдельную запись.

## Запуск отдельных сервисов и остановка

- `docker compose up --build backend` запускает только REST API.
- `docker compose up --build frontend` запускает React вместе с FastMCP и FastAPI.
- `docker compose up --build mcp` запускает FastMCP и FastAPI.
- `docker compose down` останавливает сервисы и удаляет контейнеры, сохраняя данные в томе `sqlite_data`.
