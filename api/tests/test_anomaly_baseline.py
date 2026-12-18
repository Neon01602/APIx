import unittest
from datetime import date, timedelta

from _lib.index_engine import APIxEngine

def records_with_spot_surge():
    rows = []
    start = date(2026, 1, 1)
    windows = {1: 5000.0, 7: 4800.0, 15: 4700.0, 30: 4500.0, 45: 4300.0}
    for offset in range(8):
        current_day = start + timedelta(days=offset)
        for window, normal_fare in windows.items():
            fare = 6000.0 if offset == 7 and window == 1 else normal_fare
            rows.append({
                "origin": "DEL", "destination": "BOM",
                "scraped_at": f"{current_day.isoformat()} 08:00:00",
                "travel_date": (current_day + timedelta(days=window)).isoformat(),
                "advance_purchase_days": window, "fare_total": fare,
                "base_fare": fare * 0.78, "taxes_fees": fare * 0.22,
                "status": "LIVE_SUCCESS",
            })
    return rows

class AnomalyBaselineTests(unittest.TestCase):
    def setUp(self):
        self.engine = APIxEngine(records_with_spot_surge())
        self.analysis = self.engine.get_route_analysis("DEL", "BOM")

    def test_spot_fare_uses_prior_seven_spot_observations(self):
        item = next(x for x in self.analysis["history"] if x["date"] == "2026-01-08" and x["advance_days"] == 1)
        self.assertEqual(item["rolling_avg"], 5000.0)
        self.assertEqual(item["deviation_pct"], 20.0)
        self.assertTrue(item["is_anomaly"])

    def test_booking_windows_do_not_contaminate_each_other(self):
        item = next(x for x in self.analysis["history"] if x["date"] == "2026-01-08" and x["advance_days"] == 7)
        self.assertEqual(item["rolling_avg"], 4800.0)
        self.assertFalse(item["is_anomaly"])

    def test_latest_fare_is_t_plus_one_not_t_plus_forty_five(self):
        self.assertEqual(self.analysis["latest_fare"], 6000.0)
        self.assertTrue(self.analysis["is_current_anomaly"])

    def test_alert_uses_same_primary_window_baseline(self):
        alert = next(x for x in self.engine.get_active_alerts() if x["route"] == "DEL-BOM")
        self.assertEqual(alert["latest_fare"], 6000.0)
        self.assertEqual(alert["rolling_avg"], 5000.0)

if __name__ == "__main__":
    unittest.main()