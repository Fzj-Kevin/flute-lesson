# =============================================================================
# 长笛上课 App —— 单容器单域名部署镜像
#
# 构建产物：NestJS 同时托管 frontend/dist 静态资源 + /api REST + /realtime WebSocket
# 运行时只需要一个端口，手机/微信打开同一个域名即可使用
# =============================================================================

# ---------- 阶段 1：依赖安装（含 better-sqlite3 原生模块编译工具链） ----------
FROM node:22-bookworm-slim AS base

# better-sqlite3 需要 Python / make / g++（无预编译包时回退到源码编译）
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 make g++ ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# 先只拷 package.json，最大化利用 Docker 层缓存
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/
COPY frontend/package.json ./frontend/

RUN npm ci --no-audit --no-fund

# ---------- 阶段 2：后端构建 ----------
FROM base AS backend-builder
COPY backend ./backend
RUN npm run build --workspace=backend

# ---------- 阶段 3：前端构建 ----------
FROM base AS frontend-builder
COPY frontend ./frontend
RUN npm run build --workspace=frontend

# ---------- 阶段 4：裁剪出生产依赖 ----------
# better-sqlite3 是生产依赖，原生模块已编译好，prune 不会影响它
FROM base AS prod-deps
RUN npm prune --omit=dev

# ---------- 阶段 5：运行时 ----------
FROM node:22-bookworm-slim AS runner

ENV NODE_ENV=production \
    PORT=3001 \
    TZ=Asia/Shanghai \
    DB_PATH=/data/flute-lesson.sqlite \
    STATIC_DIR=/app/public

WORKDIR /app

# 生产依赖（含原生模块）
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=prod-deps /app/package.json ./package.json
COPY --from=prod-deps /app/backend/package.json ./backend/package.json

# 后端编译产物
COPY --from=backend-builder /app/backend/dist ./backend/dist

# 前端静态资源
COPY --from=frontend-builder /app/frontend/dist ./public

# SQLite 持久卷挂载点（Zeabur 上挂 /data）
RUN mkdir -p /data && chown -R node:node /data /app

USER node
EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3001)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "backend/dist/main.js"]
