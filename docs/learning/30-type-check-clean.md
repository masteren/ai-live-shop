# 学习笔记 30:把 flake8 / Pylance / mypy 的报错清零

## 做了什么
- 在 VS Code 里打开项目,Problems 面板有一堆红线:代码风格(flake8)16 条、类型检查(mypy)37 条、Pylance 也有 30 多条。
- **全部都不是运行时的 bug**(测试一直是全部通过),但红线太多的话,真正的问题混在里面就看不出来了。所以全部清零。
- 原则:**只改类型标注,或者换成类型检查器能理解的等价写法。运行时的行为一点都不变。**
- 改完以后:flake8 0、Pylance(standard)0、mypy 0;`pytest` 188 个通过(Python 3.12 / 3.13),E2E 44/44 通过。

## 主要的几种问题和改法

| 地方 | 为什么报错 | 怎么改 |
|---|---|---|
| `host_rules.find_product` | 返回类型写成了 `Optional[object]`。`object` 上没有 `.name`、`.price`,用到的地方全部报错(一个函数占了 22 条) | 改成 `Optional[Any]`(商品可能是 DB 的 `Product`,也可能是测试用的 `SimpleNamespace`) |
| `auth._authenticate` | `ok = bool(user) and ...` 之后,类型检查器不知道 `user` 不是 None | 改成 `if user is None or not await ...:`。用户不存在时同样不算哈希,逻辑完全一样 |
| `rowcount`(`auth.me`、`orders.checkout`) | UPDATE / DELETE 实际返回的是 `CursorResult`(有 `rowcount`),但 `db.execute()` 的类型标注是 `Result` | `cast(CursorResult, await db.execute(...))`。`cast` 只是告诉检查器,运行时什么都不做 |
| `security.install` | Starlette 的 `add_exception_handler` 类型要求处理函数接收 `Exception`,我们写的是 `RequestValidationError` | 改用 `app.exception_handler(...)` 装饰器写法(内部调用的是同一个函数) |
| `ai_host.parse_llm_reply` | `j.get("emotion")` 的类型里带 `None` | 改成 `j["emotion"]`(前面已经判断过 `j.get("emotion") in EMOTIONS`,键一定存在) |
| `database.py`、`tts.py` | dict 里的值混了不同的类型(bool 和 int、None 和 float) | 加上类型标注 `dict[str, Any]` |
| 测试 | 可能是 None 的值直接用了(`.first().expires_at`、`re.search(...).group(1)`) | 先 `assert x is not None` |
| 代码风格 | 多余的空行、超过 120 字符的行、用分号把两句写在一行 | 换行、拆开 |

改动:`app/ai_host.py`、`app/database.py`、`app/host_rules.py`、`app/main.py`、`app/routers/auth.py`、`app/routers/orders.py`、`app/security.py`、`app/seed.py`、`app/tts.py`、`tests/`(7 个文件)、`test_e2e.py`

## 学到的东西
1. **类型检查器只看「类型」,不看「意思」**:`bool(user)` 为真就说明 `user` 不是 None,这是人知道的;检查器只认 `user is not None` 这种写法。写成它能理解的形式,它才能帮我们发现真正的错误。
2. **`cast` 和 `assert` 的区别**:`cast` 只是告诉检查器"相信我",运行时不检查;`assert` 运行时真的会检查。测试里用 `assert`(不对就让测试失败),产品代码里类型确定的地方用 `cast`。
3. **Pylance 和 mypy 看的点不完全一样**:比如 `ai_host` 的 `emotion` 那一行,两个都报;`orders` 的 `rowcount` 只有 Pylance 报。两个都跑才放心。

> 面接用:「flake8 と mypy、Pylance で静的解析をかけて、警告をゼロにしています。型チェッカーが理解できる書き方に直しただけで、動作は変えていません。テストと E2E で確認しました。」

## 术语
- 静态分析 = 静的解析(せいてきかいせき)/ static analysis
- 类型收窄 = 型の絞り込み(かたのしぼりこみ)/ type narrowing
- 类型转换(只对检查器)= キャスト / cast
- 代码检查工具 = リンター / linter

## 自我检查
1. `ok = bool(user) and ...` 和 `if user is None or not ...` 运行结果一样吗?为什么检查器只认后一种?
2. `cast(CursorResult, x)` 运行时会做什么?如果 `x` 其实不是 `CursorResult` 会怎样?
3. 测试里为什么用 `assert p is not None`,而不是 `cast`?
