# 学习笔记 31:升级 CI 用的 GitHub Actions(Node.js 20 → 24)

## 做了什么
- CI 每次运行都有警告:`actions/checkout@v4`、`actions/setup-python@v5` 是基于 Node.js 20 的,GitHub 已经不再支持 Node.js 20,现在是强制用 Node.js 24 跑。
- 现在还能用,但以后可能直接失败。所以升级到最新的大版本:`actions/checkout@v7`、`actions/setup-python@v7`。

改动:`.github/workflows/ci.yml`(3 个 job 里的 6 行)

## 升级前确认了什么
跨了好几个大版本(major version),大版本升级可能有**破坏性变更**(以前的写法不能用了)。逐个看了发布说明:

| 版本 | 变化 | 对我们的影响 |
|---|---|---|
| checkout v5 | 改用 Node.js 24,需要 runner v2.327.1 以上 | 用的是 GitHub 提供的 `ubuntu-latest`,没问题 |
| checkout v6 | 登录凭据存到单独的文件 | CI 里不做 git push,没影响 |
| checkout v7 | `pull_request_target` / `workflow_run` 时不能检出 fork 的 PR | 我们用的是 `push` / `pull_request`,没影响 |
| setup-python v6 | 改用 Node.js 24 | 同上 |
| setup-python v7 | 删除 `pip-install` 参数、删除已停止支持的 Python 版本 | 没用这个参数;用的是 3.12 / 3.13 |

## 学到的东西
- `@v7` 这种写法会自动用 v7 系列的最新版本(v7.0.1、v7.1.0 …),小版本的更新不用改文件。大版本要自己改,改之前看发布说明。
- 依赖的东西(这里是 Actions 的运行环境)停止支持之前,先升级,不要等到失败了再改。

> 面接用:「CI で使っている GitHub Actions が古い Node.js に依存していたので、リリースノートで破壊的変更を確認してから最新のメジャーバージョンに上げました。」

## 术语
- 大版本 = メジャーバージョン / major version
- 破坏性变更 = 破壊的変更(はかいてきへんこう)/ breaking change
- 发布说明 = リリースノート / release notes
- 停止支持 = サポート終了(しゅうりょう)/ end of support, deprecation

## 自我检查
1. 为什么写 `@v7` 而不写 `@v7.1.0`?各有什么好处和坏处?
2. 升级大版本之前要确认什么?
3. 如果 CI 里有 `git push`(比如自动更新文档),checkout v6 的变化会有影响吗?
