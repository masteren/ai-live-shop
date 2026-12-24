"""WebSocket の接続管理(サーバは起動せず、偽の接続で確かめる)"""
import asyncio
import json

from app import ws as ws_mod
from app.ws import ConnectionManager


class FakeWS:
    def __init__(self, stuck: bool = False):
        self.stuck, self.sent, self.closed = stuck, [], None

    async def accept(self):
        pass

    async def send_text(self, data):
        if self.stuck:
            await asyncio.sleep(60)
        self.sent.append(json.loads(data))

    async def close(self, code=1000):
        self.closed = code


async def test_stuck_connection_is_closed_and_viewer_count_is_updated(monkeypatch):
    """外すだけで閉じないと、画面側は切れたことに気づかず、再接続もしない"""
    monkeypatch.setattr(ws_mod, "SEND_TIMEOUT", 0.05)
    m, ok, stuck = ConnectionManager(), FakeWS(), FakeWS()
    await m.connect(ok)
    await m.connect(stuck)
    stuck.stuck = True
    await m.broadcast({"type": "comment", "nickname": "u", "text": "x"})
    await asyncio.sleep(0)
    assert stuck.closed == 1013 and ok.closed is None
    assert ok.sent[-1] == {"type": "viewers", "count": 1}


async def test_comment_sent_while_history_is_loading_arrives_exactly_once():
    m, ws = ConnectionManager(), FakeWS()

    async def load_history():
        # 1 は履歴にも配信にも入る。2 は履歴を読んだあとに配信される
        await m.broadcast({"type": "comment", "comment_id": 1, "nickname": "u", "text": "a"})
        items = [{"comment_id": 1, "nickname": "u", "text": "a", "kind": "user", "ts": ""}]
        await m.broadcast({"type": "comment", "comment_id": 2, "nickname": "u", "text": "b"})
        return items
    await m.connect(ws, load_history=load_history)
    assert [x["type"] for x in ws.sent] == ["history", "comment", "viewers"]
    assert ws.sent[1]["text"] == "b"
    assert not m._joining
