# 学习笔记 33:把总检查里剩下的问题修完

2026-12-25。每一项都先写能复现的测试,再改代码。pytest 189 → 224 件。

| 问题 | 怎么修 | 代码 |
|---|---|---|
| 可以注册「花奈」「お知らせ」冒充主播 | 注册时用保留名单拒绝;先统一全角半角、大小写、去掉连字符再比较 | `auth.py` 的 `is_reserved_name` |
| LLM 说错价格,但 `product_id` 是 null 或填错时会漏过 | 不只看 LLM 报的 id,逐句从文字里找商品名,每个数字只和它描述的那个商品比较(价格对调也能发现) | `ai_host.py` 的 `facts_are_consistent` |
| 回答只有一句「请看官网」时原样显示 | 删完没有剩下的句子,就换成规则回答 | `strip_fake_referrals`、`_generate` |
| 发送超时的 WebSocket 只移出名单,没有关闭 | 移出后在后台 `close()`,浏览器收到后会自动重连;同时更新观众数 | `ws.py` 的 `broadcast` |
| 刚进来的人可能漏掉一条评论 | 读历史期间的广播先存起来,历史发完再补发;重复的用 `comment_id` 去掉 | `ws.py` 的 `connect` |
| 限流器的 key 只增不减 | 每过一个窗口的时间,把所有 key 扫一遍 | `ratelimit.py` 的 `_sweep` |
| 别的网站能让访问者变成游客 | `/api/auth/guest` 检查 Origin,和 WebSocket 用同一个函数 | `security.py` 的 `origin_allowed` |
| 加购物车时那一行刚好被删,数量会丢 | 看 UPDATE 改了几行,0 行就重新 INSERT | `cart.py` |
| 管理接口传 null 或太长的标签会 500 | 在 Pydantic 里拒绝,返回 422 | `schemas.py` |
| 下单金额可能用了加锁之前的价格 | 加锁读取时加 `populate_existing` | `orders.py` |
| 旧浏览器没有 `IntersectionObserver`,后面的按钮全部失效 | 先判断有没有这个功能(Codex 在 PR #5 指出) | `live.js` |

## 重点:为什么 `FOR UPDATE` 读到的还是旧价格
SQLAlchemy 的会话里,同一行数据只有一个对象(identity map)。购物车的查询已经把商品顺带读进来了,之后再查同一行,
SQL 虽然发出去了、数据库也返回了新值,但**默认不会覆盖已有的对象**。加上 `populate_existing=True` 才会用新值覆盖。
库存不受影响,因为真正扣库存的是带条件的 UPDATE,判断在数据库里做。

## 还做不到的
- 回答里既没有商品名、问题里也看不出是哪个商品时,数字只能和全部商品比较。
- 没有数字的编造(颜色、材质)靠提示词,代码不检查。

## 术语
- 身份映射 = アイデンティティマップ / identity map
- 冒充 = なりすまし / impersonation
- 功能检测 = 機能検出(きのうけんしゅつ)/ feature detection

## 自我检查
1. 为什么关闭卡住的连接要放到后台做,而不是直接 `await ws.close()`?
2. 「先读历史、再加入广播名单」会漏评论,「先加入、再读历史」会重复。现在的做法怎样同时避免两种?
3. 注册名为什么要先做 NFKC 再比较?
