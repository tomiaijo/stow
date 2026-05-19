from datetime import date, timedelta

from stow_worker.forecasting import select_forecast_model


def build_series(values: list[int]) -> list[tuple[date, int]]:
    start = date(2026, 1, 1)
    return [(start + timedelta(days=index), value) for index, value in enumerate(values)]


def test_select_forecast_model_prefers_croston_for_intermittent_demand() -> None:
    series = build_series(
        [
            0,
            0,
            6,
            0,
            0,
            5,
            0,
            0,
            0,
            0,
            0,
            7,
            0,
            0,
            0,
            4,
            0,
            0,
            0,
            0,
            6,
            0,
            0,
        ]
    )

    forecast = select_forecast_model(series, protection_window_days=21)

    assert forecast.chosen_model == "croston"
    assert forecast.demand_mean > 0
    assert forecast.stockout_risk >= 0
