# 学习笔记 29:删除 Anthropic(Claude)的对接,只用 OpenAI

## 做了什么
- 以前花奈的回复可以接两家:OpenAI 或 Anthropic,用 `.env` 的 `LLM_PROVIDER` 切换。
- 实际上公开版和开发一直只用 OpenAI(gpt-6-luna)。Anthropic 那条路**从来没用真实密钥跑过**,只有模拟测试。
- 所以把 Anthropic 相关的都删了:`AnthropicLLM` 类、`ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` 设置、对应测试,以及 README 和设计资料里的「OpenAI / Claude」。
- `LLM_PROVIDER` 现在只认 `auto` / `openai` / `none`。写成 `anthropic` 会记一条警告日志,然后不用 LLM(切换到规则回答)。

改动:`app/llm.py`、`app/config.py`、`app/host_rules.py`、`.env.example`、`tests/test_llm.py`、`tests/conftest.py`、README(日・中)、`docs/design/sequence.md`

## 为什么删,而不是留着
1. **没验证过的代码等于没有保证**:单元测试用的是模拟数据,只能证明"请求格式和我想的一样",证明不了"真实 API 会这样回答"。面试时被问"Claude 也能用吗",说"能"其实没有根据。
2. **少维护一份**:以后改提示词或校验逻辑时,不用再考虑另一家的差异。
3. **YAGNI**(ヤグニ / You Aren't Gonna Need It):用不上的功能不要先做。

## 留下来的设计
`LLMProvider`(`Protocol`)这个接口还在:`ai_host` 只依赖"传入 system 和对话历史,返回字符串"。以后真要换别家,只要再写一个类、改 `build_llm()` 就行,`ai_host` 一行都不用动。删 Anthropic 时 `ai_host.py` 一行没改,正好说明了这一点。

> 面接用:「使っていない LLM の接続先は、実キーで検証していなかったので削除しました。ただ、呼び出し側はインターフェースにだけ依存しているので、必要になれば実装クラスを1つ追加するだけで差し替えられます。」

## 术语
- 接口 = インターフェース / interface(Python では `Protocol`)
- 删掉不用的代码 = デッドコードの削除 / dead code removal
- 切换实现 = 実装の差し替え(じっそうのさしかえ)/ swapping implementations

## 自我检查
1. 删 Anthropic 时 `ai_host.py` 为什么一行都不用改?
2. `LLM_PROVIDER=anthropic` 现在会发生什么?花奈还会回答吗?
3. 以后如果要支持 Gemini,需要改哪几个地方?
