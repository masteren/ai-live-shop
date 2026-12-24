"""WebSocket の接続管理:視聴者の接続、コメントの一斉配信、視聴者数"""
import asyncio
import json
from typing import Any, Awaitable, Callable, Optional

from fastapi import WebSocket

from .models import iso_utc, now_utc

# コメント欄に1行として出るメッセージ。配信した時刻(ts)を付ける(画面で「12:34」のように表示する)
TIMED_TYPES = {"comment", "host_reply", "purchase"}
SEND_TIMEOUT = 2      # 1人への送信を待つ秒数。全員がこの時間だけ待たされるので短くする(切れた人は画面が自動で再接続する)
CLOSE_TIMEOUT = 30    # 固まった接続を閉じるのを待つ秒数(裏で行うので、配信は待たせない)


def _dump(message: dict[str, Any]) -> str:
    return json.dumps(message, ensure_ascii=False)


class ConnectionManager:
    """connections の変更は await をはさまずに行う。1つのイベントループで動くので、ロックは要らない"""

    def __init__(self) -> None:
        self.connections: set[WebSocket] = set()
        self.peak_viewers: int = 0
        self._joining: dict[WebSocket, list[dict[str, Any]]] = {}   # 履歴を送っている途中の接続 → その間に配信された分
        self._closing: set[asyncio.Task] = set()                    # 参照を持たないと、終わる前にタスクが消えることがある

    @property
    def viewer_count(self) -> int:
        return len(self.connections)

    async def connect(self, ws: WebSocket,
                      load_history: Optional[Callable[[], Awaitable[list[dict]]]] = None) -> None:
        """履歴を送ってから配信の対象に加える。
        履歴を読んでから加えるまでに配信された分は、取っておいて続けて送る(漏れない)。
        そのうち履歴にも入っているコメントは、comment_id で見分けて送らない(二重に届かない)"""
        await ws.accept()
        if load_history is not None:
            waiting = self._joining[ws] = []
            try:
                items = await load_history()
                await ws.send_text(_dump({"type": "history", "items": items}))
                seen = {i["comment_id"] for i in items}
                while waiting:
                    message = waiting.pop(0)
                    if message.get("comment_id") not in seen:
                        await ws.send_text(_dump(message))
            finally:
                del self._joining[ws]
        self.connections.add(ws)
        self.peak_viewers = max(self.peak_viewers, len(self.connections))
        await self._broadcast_viewers()

    async def disconnect(self, ws: WebSocket) -> None:
        self.connections.discard(ws)
        await self._broadcast_viewers()

    async def _broadcast_viewers(self) -> None:
        await self.broadcast({"type": "viewers", "count": self.viewer_count})

    async def broadcast(self, message: dict[str, Any]) -> None:
        """全員に同時に配信する。送れない・時間がかかりすぎる(固まった)接続は外して閉じる"""
        if message.get("type") in TIMED_TYPES and "ts" not in message:
            message = {**message, "ts": iso_utc(now_utc())}
        for waiting in self._joining.values():
            waiting.append(message)
        conns = list(self.connections)
        if not conns:
            return
        data = _dump(message)
        results = await asyncio.gather(*(self._safe_send(ws, data) for ws in conns))
        dead = [ws for ws, ok in zip(conns, results) if not ok and ws in self.connections]
        if dead:
            for ws in dead:
                self.connections.discard(ws)
                # 外すだけだと、画面側は切れたことに気づかず、何も届かないまま止まる。閉じれば自動で再接続する
                task = asyncio.create_task(self._safe_close(ws))
                self._closing.add(task)
                task.add_done_callback(self._closing.discard)
            await self._broadcast_viewers()

    @staticmethod
    async def _safe_send(ws: WebSocket, data: str) -> bool:
        try:
            await asyncio.wait_for(ws.send_text(data), timeout=SEND_TIMEOUT)
            return True
        except Exception:
            return False

    @staticmethod
    async def _safe_close(ws: WebSocket) -> None:
        try:
            await asyncio.wait_for(ws.close(code=1013), timeout=CLOSE_TIMEOUT)   # 1013 = Try Again Later
        except Exception:
            pass      # すでに切れている


manager = ConnectionManager()
