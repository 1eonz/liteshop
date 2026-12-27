"""可选 Sentry Envelope 上报。业务只交给这里固定事件、请求 UUID 和状态，不传异常或原始请求。"""

import asyncio
import json
import re
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Literal
from uuid import UUID, uuid4

import httpx
import structlog

from qihe.core.deployment import Profile, https_host

type Event = Literal["http_failure", "order_reconcile_deferred", "reconcile_unavailable"]
log = structlog.get_logger()
# 缓冲满时丢弃后续通知，不阻塞订单事务，也不在服务故障时无限堆积。
MAX_PENDING = 16
TIMEOUT_SECONDS = 1.0


@dataclass(frozen=True, repr=False)
class Destination:
    """上报地址与摄取公钥仅供传输层使用，禁止进入事件、异常正文或日志。"""

    url: str
    key: str


def destination(profile: Profile, value: str) -> Destination | None:
    """不配置即关闭。演练及开发只允许回环接收器，正式模式只接受明确的 HTTPS DSN。"""
    if not value:
        return None
    parsed = re.fullmatch(r"(https?)://([a-f0-9]{32})@([^/]+)/([1-9][0-9]{0,19})", value)
    if not parsed:
        raise RuntimeError("请核对 QIHE_SENTRY_DSN")
    scheme, key, host, project = parsed.groups()
    origin = f"{scheme}://{host}"
    if profile == "RELEASE":
        https_host(origin)
    elif (
        not re.fullmatch(r"http://127\.0\.0\.1:[1-9][0-9]{0,4}", origin)
        or int(host.split(":")[1]) > 65535
    ):
        raise RuntimeError("本机错误上报仅允许回环接收器")
    return Destination(f"{origin}/api/{project}/envelope/", key)


def envelope(event: Event, trace: UUID, status: int) -> bytes:
    """构造一条 Sentry 事件。三行头和正文均是单行 JSON，按事件名和状态聚合。"""
    now = datetime.now(UTC).isoformat()
    event_id = uuid4().hex
    data = {
        "event_id": event_id,
        "timestamp": now,
        "platform": "python",
        "level": "error",
        "logger": "qihe",
        "message": event,
        "fingerprint": ["qihe", event, str(status)],
        "tags": {"status": str(status)},
        "extra": {"request_id": str(trace)},
    }
    items = ({"event_id": event_id, "sent_at": now}, {"type": "event"}, data)
    return b"".join(json.dumps(item).encode() + b"\n" for item in items)


class Incidents:
    """运行时持有一个可选发送器；首次故障才启动后台任务，停机限时排空。"""

    def __init__(self, target: Destination | None) -> None:
        """初始化本进程队列，关闭状态不申请网络资源。"""
        self.target = target
        self.pending: asyncio.Queue[bytes] = asyncio.Queue(maxsize=MAX_PENDING)
        self.worker: asyncio.Task[None] | None = None

    def record(self, event: Event, trace: UUID, status: int = 0) -> None:
        """非阻塞登记，队列已满时只在本地记一条告警。"""
        if not self.target:
            return
        if self.pending.full():
            log.warning("incident_queue_full", request_id=str(trace), user_id="system")
            return
        self.pending.put_nowait(envelope(event, trace, status))
        if not self.worker or self.worker.done():
            self.worker = asyncio.create_task(self._deliver(self.target))

    async def _deliver(self, target: Destination) -> None:
        """忽略代理和跳转。连接、传输和读头总时间受限，失败不重发、不读回执正文。"""
        headers = {
            "Content-Type": "application/x-sentry-envelope",
            "X-Sentry-Auth": f"Sentry sentry_version=7, sentry_key={target.key}",
        }
        async with httpx.AsyncClient(
            trust_env=False, follow_redirects=False, timeout=TIMEOUT_SECONDS
        ) as client:
            while True:
                payload = await self.pending.get()
                try:
                    async with asyncio.timeout(TIMEOUT_SECONDS):
                        async with client.stream(
                            "POST", target.url, content=payload, headers=headers
                        ) as response:
                            response.raise_for_status()
                except Exception:
                    # 上报失败不能影响业务或递归触发上报，原始异常可能含目标或代理信息。
                    log.warning("incident_unavailable", request_id=str(uuid4()), user_id="system")
                finally:
                    self.pending.task_done()

    async def close(self) -> None:
        """停机最多等一个发送时限；取消发送任务会退出 HTTP 上下文并释放连接。"""
        if self.worker:
            try:
                await asyncio.wait_for(self.pending.join(), TIMEOUT_SECONDS)
            except TimeoutError:
                log.warning("incident_flush_timeout", request_id=str(uuid4()), user_id="system")
            finally:
                self.worker.cancel()
                await asyncio.gather(self.worker, return_exceptions=True)
                self.worker = None
