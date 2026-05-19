from stow_worker.config import RunSettings
from stow_worker.forecasting import ForecastSnapshot
from stow_worker.optimizer import (
    OptimizerInput,
    optimize_recommendations,
)


def test_optimizer_finds_exact_target_for_large_unit_pack_range() -> None:
    settings = RunSettings(
        supplier_name="North Dock Supply",
        cash_budget=2_000.0,
        review_period_days=14,
        target_service_level=0.50,
        risk_mode="conservative",
    )
    inputs = [
        OptimizerInput(
            sku="HIGH-VOLUME-01",
            supplier="North Dock Supply",
            unit_cost=0.01,
            case_pack=1,
            moq=1,
            available_units=0,
            gross_margin_per_unit=1.0,
            lead_time_days=10,
            max_stock_days=None,
            forecast=ForecastSnapshot(
                sku="HIGH-VOLUME-01",
                chosen_model="moving_average",
                protection_window_days=10,
                demand_mean=123_457.0,
                demand_std=0.0,
                current_cover_days=0.0,
                projected_stockout_date_if_no_order=None,
                stockout_risk=0.99,
            ),
        )
    ]

    recommendation = optimize_recommendations(inputs, settings)[0]

    assert recommendation.recommended_qty == 123_457


def test_optimizer_target_service_level_increases_recommended_stock() -> None:
    low_service_settings = RunSettings(
        supplier_name="North Dock Supply",
        cash_budget=1_000.0,
        review_period_days=14,
        target_service_level=0.50,
        risk_mode="conservative",
    )
    high_service_settings = RunSettings(
        supplier_name="North Dock Supply",
        cash_budget=1_000.0,
        review_period_days=14,
        target_service_level=0.99,
        risk_mode="conservative",
    )
    inputs = [
        OptimizerInput(
            sku="VOLATILE-ROPE-01",
            supplier="North Dock Supply",
            unit_cost=2.0,
            case_pack=10,
            moq=10,
            available_units=0,
            gross_margin_per_unit=8.0,
            lead_time_days=10,
            max_stock_days=60,
            forecast=ForecastSnapshot(
                sku="VOLATILE-ROPE-01",
                chosen_model="moving_average",
                protection_window_days=20,
                demand_mean=100.0,
                demand_std=20.0,
                current_cover_days=0.0,
                projected_stockout_date_if_no_order=None,
                stockout_risk=0.95,
            ),
        )
    ]

    low_service_recommendation = optimize_recommendations(
        inputs, low_service_settings
    )[0]
    high_service_recommendation = optimize_recommendations(
        inputs, high_service_settings
    )[0]

    assert (
        high_service_recommendation.recommended_qty
        > low_service_recommendation.recommended_qty
    )
    assert (
        high_service_recommendation.projected_cover_days_after_order
        > low_service_recommendation.projected_cover_days_after_order
    )


def test_optimizer_max_stock_days_caps_high_service_level_recommendation() -> None:
    settings = RunSettings(
        supplier_name="North Dock Supply",
        cash_budget=1_000.0,
        review_period_days=14,
        target_service_level=0.999,
        risk_mode="conservative",
    )
    inputs = [
        OptimizerInput(
            sku="CAP-ROPE-01",
            supplier="North Dock Supply",
            unit_cost=1.0,
            case_pack=10,
            moq=10,
            available_units=0,
            gross_margin_per_unit=10.0,
            lead_time_days=10,
            max_stock_days=12,
            forecast=ForecastSnapshot(
                sku="CAP-ROPE-01",
                chosen_model="moving_average",
                protection_window_days=10,
                demand_mean=100.0,
                demand_std=50.0,
                current_cover_days=0.0,
                projected_stockout_date_if_no_order=None,
                stockout_risk=0.99,
            ),
        )
    ]

    recommendation = optimize_recommendations(inputs, settings)[0]

    assert recommendation.recommended_qty == 120
    assert recommendation.projected_cover_days_after_order <= 12.0


def test_optimizer_prefers_no_order_when_moq_would_exceed_max_stock_days() -> None:
    settings = RunSettings(
        supplier_name="North Dock Supply",
        cash_budget=1_000.0,
        review_period_days=14,
        target_service_level=0.999,
        risk_mode="conservative",
    )
    inputs = [
        OptimizerInput(
            sku="MOQ-CAP-01",
            supplier="North Dock Supply",
            unit_cost=1.0,
            case_pack=100,
            moq=100,
            available_units=40,
            gross_margin_per_unit=10.0,
            lead_time_days=10,
            max_stock_days=5,
            forecast=ForecastSnapshot(
                sku="MOQ-CAP-01",
                chosen_model="moving_average",
                protection_window_days=10,
                demand_mean=100.0,
                demand_std=50.0,
                current_cover_days=4.0,
                projected_stockout_date_if_no_order=None,
                stockout_risk=0.99,
            ),
        )
    ]

    recommendation = optimize_recommendations(inputs, settings)[0]

    assert recommendation.recommended_qty == 0
    assert recommendation.projected_cover_days_after_order <= 5.0


def test_optimizer_treats_zero_max_stock_days_as_no_positive_order() -> None:
    settings = RunSettings(
        supplier_name="North Dock Supply",
        cash_budget=1_000.0,
        review_period_days=14,
        target_service_level=0.999,
        risk_mode="conservative",
    )
    inputs = [
        OptimizerInput(
            sku="ZERO-CAP-01",
            supplier="North Dock Supply",
            unit_cost=1.0,
            case_pack=1,
            moq=1,
            available_units=0,
            gross_margin_per_unit=10.0,
            lead_time_days=10,
            max_stock_days=0,
            forecast=ForecastSnapshot(
                sku="ZERO-CAP-01",
                chosen_model="moving_average",
                protection_window_days=10,
                demand_mean=100.0,
                demand_std=50.0,
                current_cover_days=0.0,
                projected_stockout_date_if_no_order=None,
                stockout_risk=0.99,
            ),
        )
    ]

    recommendation = optimize_recommendations(inputs, settings)[0]

    assert recommendation.recommended_qty == 0
    assert recommendation.projected_cover_days_after_order == 0.0


def test_optimizer_respects_budget_case_pack_and_moq() -> None:
    settings = RunSettings(
        supplier_name="North Dock Supply",
        cash_budget=90.0,
        review_period_days=14,
        target_service_level=0.95,
        risk_mode="conservative",
    )

    inputs = [
        OptimizerInput(
            sku="ALP-ROPE-01",
            supplier="North Dock Supply",
            unit_cost=5.0,
            case_pack=6,
            moq=12,
            available_units=8,
            gross_margin_per_unit=8.0,
            lead_time_days=10,
            max_stock_days=45,
            forecast=ForecastSnapshot(
                sku="ALP-ROPE-01",
                chosen_model="moving_average",
                protection_window_days=24,
                demand_mean=36.0,
                demand_std=4.5,
                current_cover_days=4.0,
                projected_stockout_date_if_no_order=None,
                stockout_risk=0.92,
            ),
        ),
        OptimizerInput(
            sku="SLOW-CAP-02",
            supplier="North Dock Supply",
            unit_cost=30.0,
            case_pack=4,
            moq=4,
            available_units=24,
            gross_margin_per_unit=3.0,
            lead_time_days=7,
            max_stock_days=30,
            forecast=ForecastSnapshot(
                sku="SLOW-CAP-02",
                chosen_model="moving_average",
                protection_window_days=21,
                demand_mean=5.0,
                demand_std=1.0,
                current_cover_days=40.0,
                projected_stockout_date_if_no_order=None,
                stockout_risk=0.08,
            ),
        ),
    ]

    recommendations = optimize_recommendations(inputs, settings)
    recommendations_by_sku = {
        recommendation.sku: recommendation for recommendation in recommendations
    }

    total_spend = sum(recommendation.spend for recommendation in recommendations)
    proof_sku_recommendation = recommendations_by_sku["ALP-ROPE-01"]

    assert total_spend <= settings.cash_budget
    assert proof_sku_recommendation.recommended_qty >= 12
    assert proof_sku_recommendation.recommended_qty % 6 == 0
    assert recommendations_by_sku["SLOW-CAP-02"].recommended_qty == 0
