# 学习笔记 07:日文 README 与设计资料

## 1. 做了什么
| 文件 | 内容 | 对应你在 IH 课学过的 |
|---|---|---|
| `README.md`(日文) | 功能、技术栈、架构图、**工夫した点**、启动方法 | 企画书的「概要・目的・機能」 |
| `docs/design/requirements.md` | 要件定義書(背景・目的・登場人物・スコープイン/アウト・非機能要件) | 石井不動産的要件定義書模板 |
| `docs/design/er.md` | ER 図 | DB2x 的表设计、外键 |
| `docs/design/sequence.md` | 时序图:评论→AI→语音→广播、购买、登录 | — |
| `docs/design/screens.md` | 画面遷移図 | IH18 課題5 |
| `docs/README.zh-CN.md` | 原来的中文 README(保留给自己看) | — |

图都用 **Mermaid** 写(文字描述的图),GitHub 会自动渲染,改代码时也方便同步修改。VSCode 装「Markdown Preview Mermaid Support」插件可以本地预览。

## 2. 要注意
- 文档要和代码一致。以后改了功能,记得同步改 README 的数字(测试件数等)和图。

## 3. 自测问题
1. 为什么 order_items 要保存商品名和单价,而不是只存 product_id?
2. 为什么商品用逻辑删除?
3. 用时序图说明:两个人同时买最后一件商品时发生了什么?
