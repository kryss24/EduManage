import datetime

import pytest

from apps.finance.months import add_months, format_month, month_label, parse_month


def test_months():
    december = parse_month("2026-12")
    assert december == datetime.date(2026, 12, 1)
    assert (format_month(december), month_label(december)) == ("2026-12", "décembre 2026")
    assert add_months(december, 1) == datetime.date(2027, 1, 1)
    assert add_months(december, -12) == datetime.date(2025, 12, 1)
    assert add_months(datetime.date(2026, 1, 1), -1) == datetime.date(2025, 12, 1)


@pytest.mark.parametrize(
    "text", ["", "2026", "2026-00", "2026-13", "1999-01", "2026-12\n", "２026-12"]
)
def test_invalid_months(text):
    with pytest.raises(ValueError):
        parse_month(text)
