from dataclasses import dataclass
from typing import Literal

RiskMode = Literal["conservative", "aggressive"]

DEFAULT_MARGIN_RATE = 0.35
NEUTRAL_MARGIN_RATE = 0.2


@dataclass(frozen=True)
class RunSettings:
    supplier_name: str
    cash_budget: float
    review_period_days: int = 14
    default_lead_time_days: int = 14
    target_service_level: float = 0.95
    risk_mode: RiskMode = "conservative"


def safety_buffer_multiplier(risk_mode: RiskMode) -> float:
    return 0.3 if risk_mode == "conservative" else 0.7


def holding_penalty_rate(risk_mode: RiskMode) -> float:
    return 0.14 if risk_mode == "conservative" else 0.08
