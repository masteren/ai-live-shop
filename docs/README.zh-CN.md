# AIライブショップ（AI 直播商店）

[日本語](../README.md) | [English](README.en.md) | **中文**

AI 主播「花奈」用语音回答直播弹幕，观众可以直接下单购买的直播带货 Web 应用 + iOS 应用。

**公开网址：** https://live.masteren.cloud

<p>
  <img src="images/web_live_2.png" alt="Web 版直播画面" width="62%">
  <img src="images/ios_live_2.png" alt="iOS 版直播画面" width="18%">
  <img src="images/ios_products.png" alt="iOS 版商品列表" width="18%">
</p>

## 技术
| | |
|---|---|
| 后端 | Python 3.12 / FastAPI / SQLAlchemy 2.0（async）/ Alembic |
| 数据库 | MySQL 8.4（测试也用 SQLite，CI 两者都跑） |
| 前端 | HTML / CSS / JavaScript、three.js + three-vrm |
| iOS | SwiftUI / URLSession / Keychain |
| 基础设施 | Docker Compose、Nginx、Let's Encrypt |
| 测试 | pytest 123 个、E2E 41 个、XCUITest、GitHub Actions |

设计资料（日文）：[需求定义](design/requirements.md) / [ER 图](design/er.md) / [时序图](design/sequence.md) / [页面流转图](design/screens.md)

## 亮点
- 并发下单也不会超卖（带条件的 UPDATE）
- LLM 回答中的价格、库存与数据库核对
- Web 用 HttpOnly Cookie + CSRF，iOS 用 Bearer 令牌
- LLM 或 VOICEVOX 挂了直播也不中断

## 启动
```bash
python3.12 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
docker compose up -d db
uvicorn app.main:app --reload
```
测试：`pip install -r requirements-dev.txt && pytest`

## 素材与许可证
- 3D 模型：[DeepSeek蓝色大肥鱼](https://www.aplaybox.com/details/model/PIuLwHuG6mKr)（作者 [喜欢看雨OvO](https://space.bilibili.com/135840826)），仅限非商用、禁止再分发，仓库中不包含
- 语音：[VOICEVOX](https://voicevox.hiroshiba.jp/)（ずんだもん）
- 代码为 [MIT](../LICENSE)。从 3D 模型导出的花奈图片（`app/static/host/`、`ios/AILiveCommerce/Resources/hana_*.png`、`ios/design/`、AppIcon）、`docs/images/` 以及 VOICEVOX 语音不在范围内（遵循各作者及 VOICEVOX 的规定）
