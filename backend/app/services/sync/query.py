from dataclasses import dataclass
from datetime import datetime

from pydantic import JsonValue

from app.core.exceptions import MetadataError, MetadataNotFoundError, MetadataUnavailableError
from app.models.metadata import ApiMetadata
from app.repositories.metadata import MetadataRepository
from app.schemas.tushare import ApiExecuteRequest
from app.services.metadata.validator import MetadataParameterValidator


@dataclass(frozen=True, slots=True)
class PreparedQuery:
    metadata: ApiMetadata
    params: dict[str, JsonValue]
    requested_fields: list[str]


@dataclass(frozen=True, slots=True)
class ExecutedQuery:
    metadata: ApiMetadata
    params: dict[str, JsonValue]
    requested_fields: list[str]
    returned_fields: list[str]
    rows: list[dict[str, JsonValue]]
    attempt_count: int = 1
    last_retry_error_type: str | None = None


def validate_market_params(name: str, params: dict[str, JsonValue]) -> None:
    if name not in {"daily", "daily_basic", "income", "pro_bar"}:
        return
    for key in ("trade_date", "start_date", "end_date", "period", "ann_date", "f_ann_date"):
        if key in params:
            raw = str(params[key])
            try:
                if len(raw) != 8 or not raw.isascii() or not raw.isdigit():
                    raise ValueError
                datetime.strptime(raw, "%Y%m%d")
            except ValueError as exc:
                raise MetadataError(f"{key} 必须为有效日期 YYYYMMDD") from exc
    if "trade_date" in params and ("start_date" in params or "end_date" in params):
        raise MetadataError("交易日和起止日期不能同时使用")
    if "start_date" in params and "end_date" in params:
        if str(params["start_date"]) > str(params["end_date"]):
            raise MetadataError("开始日期不能晚于结束日期")
    if name == "pro_bar" and str(params.get("adj", "")).lower() not in {"", "qfq", "hfq", "none"}:
        raise MetadataError("复权方式仅支持留空、qfq 或 hfq")
    if "ts_code" in params:
        codes = [code.strip() for code in str(params["ts_code"]).split(",")]
        if not all(codes) or ("__ALL__" in codes and len(codes) > 1):
            raise MetadataError("请指定有效代码，全部代码不能与其他代码混选")
        params["ts_code"] = ",".join(dict.fromkeys(codes))


class TushareQueryService:
    """Shared read pipeline used by both preview and persistent synchronization."""

    def __init__(
        self,
        *,
        metadata_repository: MetadataRepository,
        validator: MetadataParameterValidator,
    ) -> None:
        self._metadata_repository = metadata_repository
        self._validator = validator

    async def prepare(self, api_name: str, request: ApiExecuteRequest) -> PreparedQuery:
        metadata = await self._metadata_repository.get_by_name(api_name)
        if metadata is None:
            raise MetadataNotFoundError(f"API metadata not found: {api_name}")
        if not metadata.enabled or (metadata.status and metadata.status != "ACTIVE"):
            raise MetadataUnavailableError(
                f"接口 {api_name} 当前状态为 {metadata.status}，尚未开放执行",
                details={"api_name": api_name, "status": metadata.status},
            )

        query = self._validator.validate(metadata, request.params, request.fields)
        validate_market_params(api_name, query.params)
        return PreparedQuery(
            metadata=metadata,
            params=query.params,
            requested_fields=query.fields,
        )
