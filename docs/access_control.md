# 访问控制与部署注意

上线前审计确认 API 原本**完全没有认证**，任何能访问 8000 端口的人都能替换上游 Token、
删除已落库数据、以写账号执行 SQL。本文件描述现在的访问控制模型与部署时必须落实的配置。

## 认证模型

所有非匿名路由都要求 **HTTP Basic** 凭据，由纯 ASGI 中间件 `backend/app/api/auth.py`
统一拦截（不在 15 个路由上逐个挂依赖，避免漏配）。

| 路径 | 是否需要凭据 |
| --- | --- |
| `/api/public/**`（公开看板） | 否，匿名可读 |
| `/health`、`/api/health` | 否，供探针使用 |
| `OPTIONS`（CORS 预检） | 否 |
| 其余全部，含 `/api/**`、`/openapi.json`、`/docs` | 是 |

- 凭据比较用 `hmac.compare_digest`，且**先编码为 bytes**：含非 ASCII 的口令曾导致
  `TypeError` → 500。
- `AUTH_USERNAME` / `AUTH_PASSWORD` 任一为空 → 认证关闭（仅供本地开发）。
- `APP_ENV=production` 且未配置凭据 → **API 启动即失败**（`ensure_auth_configured`）。
  该校验只放在 HTTP 入口，不放在 `Settings`：worker / scheduler / maintenance 同样是
  `APP_ENV=production`，但它们不服务 HTTP，不该被要求配置账号。

## 部署必须设置的变量

```bash
APP_ENV=production
AUTH_USERNAME=<operator>
AUTH_PASSWORD=<strong-secret>
RUNTIME_SECRET_KEY=<long-random>   # 生产必填，不再回落到 DATABASE_URL 派生
POSTGRES_USER=<user>
POSTGRES_PASSWORD=<strong-secret>  # compose 用 ${VAR:?} 强制，缺失直接启动失败
```

`docker-compose.yml` 已移除所有弱默认值：口令缺失时 `docker compose up` 会直接报错退出。

## 前端如何带凭据

项目**没有登录页**，走浏览器原生 Basic 认证：首次访问业务页收到 401 后，浏览器弹出账号框，
之后同源的 `fetch` 自动复用凭据，直到标签页/浏览器关闭。

- 优点：前端无需保存任何密钥，不需要改 `client.ts`。
- 代价：没有"退出登录"入口；换账号需要关闭浏览器或使用无痕窗口；跨域调用不适用。
- 若将来要求单点登录或细粒度权限，需要替换为 OIDC/会话 Cookie，届时中间件可直接替换。

## 反向代理与限流

`frontend/nginx.conf` 把 `/api/` 反代到 `backend:8000`，并透传 `X-Forwarded-For`。
后端 uvicorn 以 `--proxy-headers --forwarded-allow-ips='*'` 启动，使 `request.client.host`
取真实客户端 IP —— 否则公开看板的按客户端限流会退化成"所有访客共享一个 nginx IP"。

`--forwarded-allow-ips='*'` 是有意为之：backend 端口只绑定 `127.0.0.1`，唯一上游是同宿主上的
nginx。**如果改成对外暴露，必须把该值收紧成具体的代理地址**，否则任何人都能伪造 XFF 绕过限流。

## 口令字符集限制

`docker-compose.yml` 通过拼接构造 `DATABASE_URL`：

```
postgresql+asyncpg://${POSTGRES_USER}:${POSTGRES_PASSWORD}@postgres:5432/${POSTGRES_DB}
```

因此 `POSTGRES_PASSWORD` 里**不能出现未编码的 `@ : / # ?`**，否则连接串会被截断。建议使用
只含 `A-Za-z0-9` 的长随机串（如 `openssl rand -base64 32 | tr -d '/+='`）。若必须使用特殊字符，
需在 compose 里做百分号编码，或改为分别传 `PG*` 环境变量。

## 轮换

- 改 `AUTH_PASSWORD` 后重启 backend 即可，无需清库。
- 换 `RUNTIME_SECRET_KEY` 会让已存库的 Tushare Token 密文失效，必须先走"设置页重新保存 Token"
  或 `DELETE /api/settings/tushare-token` 回落到环境变量，再换密钥。
