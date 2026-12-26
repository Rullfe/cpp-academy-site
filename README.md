# C++ 学习站 2.0

一个可以直接部署在 **Cloudflare Pages + Workers + KV** 上的 C++ 系统学习站：12 章教程、代码高亮、自测题、账号登录与 **TOTP 两步验证（2FA）**、跨设备进度同步。纯原生 JavaScript，无框架依赖。

线上地址：<https://cpp-academy-site.pages.dev>

## 课程大纲

| # | 章节 | 关键点 |
| --- | --- | --- |
| 1 | 从源码到程序：编译与第一行代码 | 编译四步、main、include、命名空间 |
| 2 | 基本类型、变量与常量 | 类型宽度、auto、const/constexpr |
| 3 | 输入输出与运算符 | iostream、格式化、位运算 |
| 4 | 流程控制 | if / switch / 三种循环 |
| 5 | 数组、string 与 vector | 连续内存、边界、迭代 |
| 6 | 函数、重载与参数传递 | 值/引用/const 引用、默认参数 |
| 7 | 指针、引用与内存管理 | 栈与堆、RAII、智能指针 |
| 8 | 结构体与类 | 构造析构、封装、运算符重载 |
| 9 | 继承、多态与虚函数 | 虚表、override、抽象类 |
| 10 | STL 容器与迭代器 | map/set/unordered、复杂度 |
| 11 | STL 算法与 Lambda | sort/find/transform、捕获列表 |
| 12 | 模板、异常与现代 C++ | 模板推导、异常安全、move 语义 |

## 功能

- **账号体系**：注册 / 登录 / 退出，密码 PBKDF2-SHA256 加盐哈希
- **强制 2FA**：注册即绑定验证器（二维码 + 手动密钥），每次登录输入 6 位动态码
- **进度同步**：localStorage 与 KV 双向合并，换设备接着学
- **阅读体验**：深浅主题、阅读进度条、章节 TOC、全文搜索（按 `/` 聚焦）
- **响应式**：桌面三栏、移动端抽屉 + 浮动搜索，按钮文字自适应不溢出

## 目录结构

```
src/
  index.html      页面骨架
  style.css       设计系统（CSS 变量 / 玻璃顶栏 / 渐变按钮 / 深色主题）
  app.js          路由与视图、进度同步、登录与 2FA 交互
  _worker.js      Pages Functions：静态资源 + /api/* 接口
  content.mjs     站点元信息（标题、主题色、hero 文案）
  content/        课程内容分卷（part1/2/3.mjs）
scripts/build.mjs 构建：校验章节 id、清理代码块空行、产出 dist
wrangler.toml     Pages 项目与 KV 绑定
```

## 本地开发

```bash
npm install
npm run build      # 生成 dist/
npm run dev        # 构建后启动 wrangler pages dev dist
```

## 部署到 Cloudflare Pages

```bash
npx wrangler login
npx wrangler pages project create cpp-academy-site --production-branch=main
npx wrangler kv namespace create USERS          # 记下返回的 id
# 把 id 填进 wrangler.toml，并在控制台 Settings → Bindings 为
# Production 与 Preview 都绑定同名变量 USERS
npm run deploy
```

API 方式绑定 KV：

```bash
curl -X PATCH "https://api.cloudflare.com/client/v4/accounts/<ACCOUNT_ID>/pages/projects/cpp-academy-site" \
  -H "Authorization: Bearer <TOKEN>" -H "Content-Type: application/json" \
  -d '{"deployment_configs":{"production":{"kv_namespaces":{"USERS":{"namespace_id":"<KV_ID>"}}},"preview":{"kv_namespaces":{"USERS":{"namespace_id":"<KV_ID>"}}}}}'
```

## API

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET  | `/api/health` | 健康检查 |
| GET  | `/api/chapters` | 章节列表 |
| GET  | `/api/chapter/:id` | 单章内容 |
| GET  | `/api/course` | 完整课程 JSON |
| POST | `/api/auth/register` | 注册，返回 TOTP 密钥与 otpauth |
| POST | `/api/auth/bind` | 用动态码完成绑定并登录 |
| POST | `/api/auth/login` | 校验密码，返回 2FA challenge |
| POST | `/api/auth/2fa` | 校验动态码，下发会话 Cookie |
| POST | `/api/auth/resume` | 未绑定完的账号继续绑定 |
| GET  | `/api/auth/me` | 当前登录用户 |
| POST | `/api/auth/logout` | 退出登录 |
| GET/PUT | `/api/progress` | 读取 / 保存学习进度（含 `sub` 提交状态与 `wrong` 错题本） |

## 安全说明

- PBKDF2-SHA256 + 随机 16 字节盐，迭代 20000（免费版 Workers CPU 预算内）
- TOTP：HMAC-SHA1，30 秒周期，±1 窗口容错
- 会话 token 存 KV，7 天 TTL，HttpOnly + Secure + SameSite=Lax
- 失败登录计数：5 分钟 8 次上限
- 进度写入做结构与体积校验

## License

MIT
