# AIライブショップ

**日本語** | [English](docs/README.en.md) | [中文](docs/README.zh-CN.md)

AI ホスト「花奈」がライブ配信のコメントに音声で答え、そのまま購入まで完結するライブコマースの Web アプリと iOS アプリ。

**公開URL:** https://live.masteren.cloud

<p>
  <img src="docs/images/web_live_2.png" alt="Web版ライブ画面" width="62%">
  <img src="docs/images/ios_live_2.png" alt="iOS版ライブ画面" width="18%">
  <img src="docs/images/ios_products.png" alt="iOS版商品一覧" width="18%">
</p>

## 技術
| | |
|---|---|
| バックエンド | Python 3.12 / FastAPI / SQLAlchemy 2.0(async)/ Alembic |
| DB | MySQL 8.4(テストは SQLite。CI で両方実行) |
| フロント | HTML / CSS / JavaScript、three.js + three-vrm |
| iOS | SwiftUI / URLSession / Keychain |
| インフラ | Docker Compose、Nginx、Let's Encrypt |
| テスト | pytest 123件、E2E 41件、XCUITest、GitHub Actions |

設計資料:[要件定義](docs/design/requirements.md) / [ER 図](docs/design/er.md) / [シーケンス図](docs/design/sequence.md) / [画面遷移図](docs/design/screens.md)

## 工夫した点
- 同時注文でも売り越さない(条件付き UPDATE)
- LLM の回答に含まれる金額・在庫を DB と照合する
- Web は HttpOnly Cookie + CSRF、iOS は Bearer トークン
- LLM や VOICEVOX が止まっても配信を続ける

## 起動
```bash
python3.12 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
docker compose up -d db
uvicorn app.main:app --reload
```
テスト:`pip install -r requirements-dev.txt && pytest`

## 素材・ライセンス
- 3D モデル:[DeepSeek蓝色大肥鱼](https://www.aplaybox.com/details/model/PIuLwHuG6mKr)(作者 [喜欢看雨OvO](https://space.bilibili.com/135840826))。非商用・再配布不可のため、リポジトリには含めていない
- 音声:[VOICEVOX](https://voicevox.hiroshiba.jp/)(ずんだもん)
- コードは [MIT](LICENSE)。3D モデルから書き出した花奈の画像(`app/static/host/`、`ios/AILiveCommerce/Resources/hana_*.png`、`ios/design/`、AppIcon)と `docs/images/`、VOICEVOX の音声は対象外(各作者・VOICEVOX の規約に従う)
