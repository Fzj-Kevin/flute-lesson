# Zeabur 部署说明

## 部署形态

**单容器单域名**：`Dockerfile` 用多阶段构建产出最终镜像，NestJS 同时承担三件事：

| 职责 | 路径 | 说明 |
| --- | --- | --- |
| 前端 SPA | `/` | 由 `frontend/dist` 构建，`STATIC_DIR` 指向 `/app/public` |
| REST API | `/api/*` | NestJS 全局前缀 `api` |
| WebSocket | `/realtime` | socket.io 命名空间 |

好处：手机/微信只需要打开一个域名，不用关心跨域和 WS 反代配置。

---

## 一、用 CLI 部署（推荐）

### 1. 登录

```bash
npm i -g zeabur
zeabur auth login
```

CLI 会自动打开浏览器，登录并授权后终端会提示成功。

> 若浏览器没自动打开，可用 token 方式：
> 在 https://zeabur.com/account/api-keys 生成 API Key，然后
> `zeabur auth login --token <your-token>`

### 2. 部署

**务必在 `flute-lesson/` 目录执行**（`zeabur deploy` 会打包当前工作目录）：

```bash
cd flute-lesson
zeabur deploy --create --name flute-lesson
```

> `Dockerfile` 已放在仓库根目录，Zeabur 会自动识别为 Docker 构建。
> 若你想指定子目录路径，可用环境变量 `ZBPACK_DOCKERFILE_PATH=./Dockerfile`。

### 3. 配置环境变量

```bash
zeabur variable create \
  JWT_SECRET=152c543ccc164c8e25786e67271cb75af4a1f09e49bbf77ff3c1c49887415526 \
  TZ=Asia/Shanghai \
  QUICK_LOGIN=1
```

也可以在 Dashboard 上手动添加，效果一样。

### 4. 挂持久卷（重要！）

在 Dashboard → 该服务 → **Volumes** → 新增卷，挂载到 `/data`。

后端默认 `DB_PATH=/data/flute-lesson.sqlite`，不挂卷的话容器每次重启数据都会丢。

### 5. 生成域名

Dashboard → 该服务 → **Networking** → **Domain** → 生成域名（`.zeabur.app`），或：

```bash
zeabur domain create <your-domain>
```

拿到 `https://xxx.zeabur.app` 后，手机微信直接打开即可。

---

## 二、环境变量说明

| 变量 | 必填 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `JWT_SECRET` | ✅ | 开发用弱密钥 | JWT 签名密钥，生产环境务必改成随机长串 |
| `TZ` | 建议 | `Asia/Shanghai` | 时区，影响课程时间和提醒判断 |
| `QUICK_LOGIN` | 可选 | 未开启 | 设为 `1` 时登录页显示「我是学生 / 我是老师」免密入口 |
| `DB_PATH` | 可选 | `/data/flute-lesson.sqlite` | SQLite 文件位置 |
| `STATIC_DIR` | 可选 | `/app/public` | 前端静态资源目录 |
| `PORT` | 可选 | `3001` | 监听端口（Dockerfile 已 EXPOSE） |
| `OPENAI_API_KEY` | 可选 | 无 | 配置后 AI 评语走大模型，否则用本地模板引擎 |

---

## 三、免密登录（QUICK_LOGIN=1）

本 App 只有师生两人使用，手机端输入密码很麻烦，因此内置了免密入口：

- 登录页顶部出现「我是学生」/「我是老师」两个按钮，一点即进
- 由后端 `GET /api/auth/config` 决定是否显示
- `QUICK_LOGIN` 不为 `1` 时该接口返回关闭，登录页自动退回密码模式

> 安全提示：免密登录意味着拿到网址就能进入自己角色，没有密码校验。
> 这个域名不要公开分享，只发给你自己和老师。

---

## 四、从源码包部署（不用 CLI）

压缩包 `flute-lesson-src.zip` 已剔除 `node_modules` 和 `dist`。

```bash
unzip flute-lesson-src.zip
cd flute-lesson
npm ci            # 安装依赖
npm run build     # 本地验证能构建
```

然后把整个 `flute-lesson/` 目录推到 GitHub 仓库，在 Zeabur Dashboard 里：

1. New Project → Deploy a Service → 选择该 GitHub 仓库
2. 构建方式选 **Dockerfile**（根目录已自带）
3. 添加上面三个环境变量
4. 挂持久卷到 `/data`
5. 生成域名

> Dockerfile 里已经装好 `python3/make/g++`，
> 所以 `better-sqlite3` 即使拿不到预编译包也能就地编译，不依赖你的机器环境。

---

## 五、常见问题

**Q: 打开域名显示 502 / 无法访问**
A: 看服务日志。多数是构建失败。多阶段构建第一次要装依赖，比较慢（5–10 分钟）。

**Q: 数据每次重启都没了**
A: 没挂持久卷。挂到 `/data` 即可。

**Q: 课程提醒不响**
A: 后端用 `@Cron(EVERY_MINUTE)` 扫描课表并通过 WebSocket 推送。
确认浏览器允许了通知权限，且 `/realtime` 的 WS 连接正常。

**Q: 微信里打不开**
A: 微信内置浏览器对某些 WebSocket 有限制。页面本身能用（静态资源 + API 都走同域 HTTP），
只是实时提醒可能不触发。必要时用 Safari/Chrome 打开。

**Q: 评语的 AI 建议没反应**
A: 没配 `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` 时会自动降级到本地模板引擎，
按 Tab 依然会输出内容，只是文案是规则拼装的。
