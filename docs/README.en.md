# AI Live Shop

[日本語](../README.md) | **English** | [中文](README.zh-CN.md)

A live-commerce web app and iOS app for the Japanese market: the AI host "Hana" answers stream comments with voice and facial expressions, and viewers can buy without leaving the stream.

**Live site:** https://live.masteren.cloud

<p>
  <img src="images/web_live_2.png" alt="Live screen (web)" width="62%">
  <img src="images/ios_live_2.png" alt="Live screen (iOS)" width="18%">
  <img src="images/ios_products.png" alt="Product list (iOS)" width="18%">
</p>

## Features
- **AI host**: answers comments with an LLM (OpenAI). Prices and stock are checked against the database; if they don't match, it falls back to rule-based replies
- **Voice and 3D avatar**: the three-vrm avatar lip-syncs, changes expression and blinks along with the VOICEVOX voice
- **Live streaming**: comments delivered instantly over WebSocket, viewer count, automatic reconnection
- **E-commerce**: product → cart → payment (mock) → order. Purchases are announced in the stream
- **Admin pages**: product and stock management, sales statistics
- **iOS app**: SwiftUI, using the same API

## Tech
| | |
|---|---|
| Backend | Python 3.12 / FastAPI / SQLAlchemy 2.0 (async) / Alembic |
| DB | MySQL 8.4 (tests also run on SQLite; CI runs both) |
| Frontend | HTML / CSS / JavaScript, three.js + three-vrm |
| iOS | SwiftUI / URLSession / Keychain |
| Infrastructure | Docker Compose, Nginx, Let's Encrypt |
| Tests | 123 pytest tests, 41 E2E tests, XCUITest, GitHub Actions |

```mermaid
flowchart LR
  V["Browser"] -- "WebSocket / REST" --> API
  I["iOS app"] -- "WebSocket / REST" --> API
  subgraph API["FastAPI"]
    W["WebSocket"] --> Q[("Answer queue")] --> H["AI host"]
  end
  H --> C["LLM"]
  H --> T["VOICEVOX"]
  API --> D[("MySQL")]
```
Design documents (Japanese): [requirements](design/requirements.md) / [ER diagram](design/er.md) / [sequence diagrams](design/sequence.md) / [screen flow](design/screens.md)

## Design highlights
1. **No overselling under concurrent orders**: stock is decremented with a conditional UPDATE. A concurrency test showed that on SQLite row locks don't apply and all five buyers could purchase, which I then fixed
2. **Authentication**: HttpOnly cookie + CSRF token on the web, Bearer token on iOS. Passwords use PBKDF2 (600,000 iterations)
3. **Don't trust LLM output**: prices, discount rates and stock in a reply are checked against the database (it really did get a discount rate wrong)
4. **Keep the stream going when external services fail**: without the LLM it uses rule-based replies; if VOICEVOX stops, it shows text only

## Getting started
```bash
python3.12 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
docker compose up -d db
uvicorn app.main:app --reload
```
http://127.0.0.1:8000 (admin pages at `/admin`). It runs without an LLM key.

Tests: `pip install -r requirements-dev.txt && pytest`

## Assets
- 3D model: [DeepSeek蓝色大肥鱼](https://www.aplaybox.com/details/model/PIuLwHuG6mKr) (by [喜欢看雨OvO](https://space.bilibili.com/135840826)), used non-commercially with the author's permission (`app/static/models/custom/README.md`). Redistribution is not allowed, so the model is not in this repository; without it, pixiv's [VRM sample model](https://vrm.dev/licenses/1.0/) is shown
- Voice: [VOICEVOX](https://voicevox.hiroshiba.jp/) (Zundamon)

## License

The [MIT License](../LICENSE) covers the source code only. The following are not covered by MIT and follow their authors' terms (see "Assets"; the 3D model is non-commercial and may not be redistributed):

- Images of Hana exported from the 3D model: `app/static/host/`, `ios/AILiveCommerce/Resources/hana_*.png`, `ios/design/`, `ios/AILiveCommerce/Assets.xcassets/AppIcon.appiconset/`
- Screenshots showing Hana: `docs/images/`
- Voice (VOICEVOX)
