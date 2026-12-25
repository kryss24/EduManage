import pytest

from apps.core.csv_export import csv_lines, safe_cell


@pytest.mark.parametrize(
    "text", ['=HYPERLINK("x")', "+1", "-1", "@SUM(A1)", "  =1", "\t=1", "\rx", "\nx", "＝1"]
)
def test_formulas_are_neutralised(text):
    assert safe_cell(text) == f"'{text}"


@pytest.mark.parametrize("value", ["", " ", "Ewane", "a=b", "2026-12-01", 0, -5, None])
def test_ordinary_values_are_kept(value):
    assert safe_cell(value) == value


def test_separators_and_quotes_stay_in_their_cell():
    text = "".join(csv_lines(["A", "Élève"], [['x;y"z\n=1', 3]]))
    assert text == '\ufeffA;Élève\r\n"x;y""z\n=1";3\r\n'


def test_rows_are_read_as_they_are_sent():
    read = []

    def rows():
        for number in range(1_000):
            read.append(number)
            yield [number]

    lines = iter(csv_lines(["N"], rows()))
    next(lines)
    assert read == []
    next(lines)
    assert len(read) == 200
