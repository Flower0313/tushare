"""执行状态机写入门禁：终态不可被覆写，非法迁移必须被拒绝。"""

import pytest

from app.core.execution_states import transition_allowed


@pytest.mark.parametrize(
    ("source", "target"),
    [
        ("SUCCESS", "STALE"),
        ("SUCCESS", "FAILED"),
        ("SUCCESS", "RUNNING"),
        ("FAILED", "SUCCESS"),
        ("PARTIAL", "SUCCESS"),
        ("CANCELLED", "RUNNING"),
        ("CANCELLED", "SUCCESS"),
    ],
)
def test_terminal_states_cannot_be_overwritten(source: str, target: str) -> None:
    assert transition_allowed(source, target) is False


@pytest.mark.parametrize(
    ("source", "target"),
    [
        ("PENDING", "RUNNING"),
        ("RUNNING", "SUCCESS"),
        ("RUNNING", "PARTIAL"),
        ("RUNNING", "FAILED"),
        ("RUNNING", "CANCEL_REQUESTED"),
        ("RUNNING", "STALE"),
        ("CANCEL_REQUESTED", "CANCELLED"),
        ("CANCEL_REQUESTED", "SUCCESS"),
        ("STALE", "RECOVERING"),
        ("STALE", "FAILED"),
        ("RECOVERING", "PENDING"),
    ],
)
def test_documented_transitions_are_allowed(source: str, target: str) -> None:
    assert transition_allowed(source, target) is True


def test_heartbeat_progress_writes_stay_allowed_while_cancelling() -> None:
    """取消请求之后仍要允许进度与心跳写入，否则取消中的执行无法被观测。"""
    assert transition_allowed("CANCEL_REQUESTED", "CANCEL_REQUESTED") is True
    assert transition_allowed("RUNNING", "RUNNING") is True


def test_marking_success_twice_is_rejected() -> None:
    assert transition_allowed("SUCCESS", "SUCCESS") is False
