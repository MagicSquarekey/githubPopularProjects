# 项目协作规则

## 提交规则（重要）

- **每次修改完成后自动提交并推送**：`git add -A` → `git commit` → `git push origin main`
- 不需要每次询问用户是否提交；提交信息写清楚本次改动
- 推送前确保类型检查和构建通过（见下方「验证」）
- 禁止提交 `.env.local`（含本机代理与 GitHub Token，已在 `.gitignore` 中排除）

## 验证

```bash
npx tsc --noEmit    # 类型检查
npm run build       # 生产构建
```

涉及页面或接口的改动，启动 `npm start` 后用 curl 实际验证返回结果。

## 部署

- Ubuntu 服务器部署步骤见 `README.md` 的「Ubuntu 服务器部署」章节
- 服务器上的 `.env.local` 只填 `GITHUB_TOKEN`；**不要**设置 `HTTPS_PROXY`（那是本机代理）
- Docker 部署：`docker compose up -d --build`
