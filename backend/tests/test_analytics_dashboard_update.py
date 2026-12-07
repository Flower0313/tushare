"""看板 PUT 为全量语义，但省略字段必须保留既有配置，否则编辑标题会静默清空查询控件。"""

from types import SimpleNamespace

import pytest

from app.models.analytics import AnalyticsDashboard
from app.schemas.analytics import (
    DashboardCreate,
    ManualOption,
    QueryControl,
    QueryControlTarget,
)
from app.services.analytics import AnalyticsService


class FakeAnalyticsRepository:
    def __init__(self, dashboard: AnalyticsDashboard) -> None:
        self._dashboard = dashboard
        self.saved: AnalyticsDashboard | None = None

    async def datasets(self):
        return []

    async def charts(self, dashboard_id: int):
        return []

    async def dashboard(self, dashboard_id: int):
        return self._dashboard if dashboard_id == self._dashboard.id else None

    async def save_dashboard(self, dashboard: AnalyticsDashboard):
        self.saved = dashboard
        return dashboard


CONTROL = QueryControl(
    id="region",
    name="地区",
    parameter_name="region",
    control_type="select",
    data_type="text",
    targets=[
        QueryControlTarget(
            chart_id=1,
            dataset_id=4,
            target_type="FIELD_FILTER",
            target_name="region",
            data_type="text",
        )
    ],
    manual_options=[ManualOption(label="华东", value="east")],
)


def build_dashboard() -> AnalyticsDashboard:
    dashboard = AnalyticsDashboard()
    dashboard.id = 7
    dashboard.name = "行情看板"
    dashboard.description = ""
    dashboard.global_filters = []
    dashboard.query_controls = [CONTROL.model_dump(mode="json")]
    dashboard.control_panel_layout = {"width_px": 640, "height_px": 220}
    return dashboard


def build_service(
    dashboard: AnalyticsDashboard,
) -> tuple[AnalyticsService, FakeAnalyticsRepository]:
    repository = FakeAnalyticsRepository(dashboard)
    return AnalyticsService(repository, SimpleNamespace(), None), repository  # type: ignore[arg-type]


@pytest.mark.asyncio
async def test_renaming_dashboard_preserves_query_controls() -> None:
    service, repository = build_service(build_dashboard())

    await service.save_dashboard(DashboardCreate(name="新名字"), dashboard_id=7)

    assert repository.saved is not None
    assert [item["id"] for item in repository.saved.query_controls] == ["region"]


@pytest.mark.asyncio
async def test_renaming_dashboard_preserves_control_panel_layout() -> None:
    service, repository = build_service(build_dashboard())

    await service.save_dashboard(DashboardCreate(name="新名字"), dashboard_id=7)

    assert repository.saved is not None
    assert repository.saved.control_panel_layout == {"width_px": 640, "height_px": 220}


@pytest.mark.asyncio
async def test_explicit_empty_query_controls_still_clears_them() -> None:
    service, repository = build_service(build_dashboard())

    await service.save_dashboard(
        DashboardCreate(name="新名字", query_controls=[]), dashboard_id=7
    )

    assert repository.saved is not None
    assert repository.saved.query_controls == []
