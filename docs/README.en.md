# AI Live Shop

[日本語](../README.md) | **English** | [中文](README.zh-CN.md)

A live-commerce web app and iOS app: the AI host "Hana" answers stream comments by voice, and viewers can buy without leaving the stream.

**Live site:** https://live.masteren.cloud

<p>
  <img src="images/web_live_2.png" alt="Live screen (web)" width="62%">
  <img src="images/ios_live_2.png" alt="Live screen (iOS)" width="18%">
  <img src="images/ios_products.png" alt="Product list (iOS)" width="18%">
</p>

## Tech
| | |
|---|---|
| Backend | Python 3.12 / FastAPI / SQLAlchemy 2.0 (async) / Alembic |
| DB | MySQL 8.4 (tests also on SQLite; CI runs both) |
| Frontend | HTML / CSS / JavaScript, three.js + three-vrm |
| iOS | SwiftUI / URLSession / Keychain |
| Infrastructure | Docker Compose, Nginx, Let's Encrypt |
| Tests | 123 pytest, 41 E2E, XCUITest, GitHub Actions |

Design documents (Japanese): [requirements](design/requirements.md) / [ER diagram](design/er.md) / [sequence](design/sequence.md) / [screen flow](design/screens.md)

## Highlights
- No overselling under concurrent orders (conditional UPDATE)
- Prices and stock in LLM replies are checked against the database
- HttpOnly cookie + CSRF on the web, Bearer token on iOS
- The stream keeps going if the LLM or VOICEVOX is down

## Getting started
```bash
python3.12 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
docker compose up -d db
uvicorn app.main:app --reload
```
Tests: `pip install -r requirements-dev.txt && pytest`

## Assets and license
- 3D model: [DeepSeek蓝色大肥鱼](https://www.aplaybox.com/details/model/PIuLwHuG6mKr) (by [喜欢看雨OvO](https://space.bilibili.com/135840826)); non-commercial and not redistributable, so it is not in this repository
- Voice: [VOICEVOX](https://voicevox.hiroshiba.jp/) (Zundamon)
- Code is [MIT](../LICENSE). Images of Hana exported from the 3D model (`app/static/host/`, `ios/AILiveCommerce/Resources/hana_*.png`, `ios/design/`, AppIcon) `docs/images/` and the VOICEVOX voice are not covered (their authors' / VOICEVOX's terms apply)
