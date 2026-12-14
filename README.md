# КП-конструктор HoReCa — сайт

Публичный frontend для конструктора коммерческих предложений. Backend запускается отдельно; его адрес задаётся через переменную репозитория `VITE_API_BASE_URL` перед сборкой GitHub Pages.

## Локальный запуск

```bash
cd web
npm ci
npm run dev
```

Для подключения к API задайте `VITE_API_BASE_URL` в окружении перед `npm run dev` или `npm run build`.
