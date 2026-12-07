"""执行状态机允许的迁移表。

集中定义合法迁移，供仓储层在写入前校验：终态（SUCCESS/PARTIAL/FAILED/CANCELLED）
不可被任何后续写入覆写，避免"stale 扫描读到 RUNNING 后，worker 恰好完成 SUCCESS"
这类竞态把成功结果改成 STALE。
"""

from typing import Final

TERMINAL_STATES: Final[frozenset[str]] = frozenset(
    {"SUCCESS", "PARTIAL", "FAILED", "CANCELLED"}
)

ALLOWED_TRANSITIONS: Final[dict[str, frozenset[str]]] = {
    "PENDING": frozenset({"RUNNING", "CANCELLED"}),
    "RUNNING": frozenset(
        {"RUNNING", "SUCCESS", "PARTIAL", "FAILED", "CANCEL_REQUESTED", "STALE"}
    ),
    "CANCEL_REQUESTED": frozenset(
        {"CANCEL_REQUESTED", "CANCELLED", "SUCCESS", "PARTIAL", "FAILED", "STALE"}
    ),
    "STALE": frozenset({"STALE", "RECOVERING", "FAILED", "CANCELLED"}),
    "RECOVERING": frozenset({"PENDING", "FAILED", "CANCELLED"}),
}


def transition_allowed(source: str, target: str) -> bool:
    """Return whether an execution may move from ``source`` to ``target``."""
    if source in TERMINAL_STATES:
        return False
    allowed = ALLOWED_TRANSITIONS.get(source)
    if allowed is None:
        return True
    return target in allowed
