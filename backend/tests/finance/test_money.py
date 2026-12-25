"""Montants : validation, format et écriture en lettres."""

from decimal import Decimal

import pytest

from apps.finance.money import amount_in_words, format_amount, is_valid_amount, number_in_words


@pytest.mark.parametrize(
    ("number", "words"),
    [
        (0, "zéro"),
        (1, "un"),
        (16, "seize"),
        (17, "dix-sept"),
        (20, "vingt"),
        (21, "vingt et un"),
        (22, "vingt-deux"),
        (60, "soixante"),
        (61, "soixante et un"),
        (70, "soixante-dix"),
        (71, "soixante et onze"),
        (79, "soixante-dix-neuf"),
        (80, "quatre-vingts"),
        (81, "quatre-vingt-un"),
        (90, "quatre-vingt-dix"),
        (91, "quatre-vingt-onze"),
        (99, "quatre-vingt-dix-neuf"),
        (100, "cent"),
        (101, "cent un"),
        (200, "deux cents"),
        (280, "deux cent quatre-vingts"),
        (1000, "mille"),
        (1001, "mille un"),
        (2000, "deux mille"),
        (21_000, "vingt et un mille"),
        (80_000, "quatre-vingt mille"),
        (100_000, "cent mille"),
        (200_000, "deux cent mille"),
        (380_200, "trois cent quatre-vingt mille deux cents"),
        (1_000_000, "un million"),
        (80_000_000, "quatre-vingts millions"),
        (200_000_000, "deux cents millions"),
        (1_001_001, "un million mille un"),
        (2_000_000_000, "deux milliards"),
    ],
)
def test_number_in_words(number, words):
    assert number_in_words(number) == words


@pytest.mark.parametrize(
    ("amount", "words"),
    [
        (0, "zéro franc CFA"),
        (1, "un franc CFA"),
        (2, "deux francs CFA"),
        (150_000, "cent cinquante mille francs CFA"),
        (1_000_000, "un million de francs CFA"),
        (3_000_000_000, "trois milliards de francs CFA"),
        (1_250_000, "un million deux cent cinquante mille francs CFA"),
    ],
)
def test_amount_in_words(amount, words):
    assert amount_in_words(amount) == words


def test_format():
    assert format_amount(1_250_000) == "1\u00a0250\u00a0000\u00a0FCFA"
    assert format_amount(0) == "0\u00a0FCFA"


@pytest.mark.parametrize("value", [1.0, 1.5, "100", True, None, -1, Decimal("5")])
def test_only_whole_francs_are_amounts(value):
    assert is_valid_amount(value) is False
    with pytest.raises(ValueError):
        amount_in_words(value)


def test_too_large_for_words():
    with pytest.raises(ValueError):
        number_in_words(10**12)
