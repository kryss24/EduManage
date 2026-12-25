"""Montants en FCFA : toujours des entiers, jamais de `float` ni de `Decimal`."""

MAX_IN_WORDS = 10**12 - 1

_UNITS = (
    "zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze "
    "seize dix-sept dix-huit dix-neuf"
).split()
_TENS = {2: "vingt", 3: "trente", 4: "quarante", 5: "cinquante", 6: "soixante"}


def is_valid_amount(value) -> bool:
    """Entier positif ou nul. Un booléen, un texte ou `1.0` ne sont pas des montants."""
    return type(value) is int and value >= 0


def _check(amount) -> None:
    if not is_valid_amount(amount):
        raise ValueError("Un montant en FCFA est un entier positif ou nul.")


def format_amount(amount: int) -> str:
    """`150000` → « 150 000 FCFA », avec des espaces insécables."""
    _check(amount)
    return f"{amount:,}".replace(",", "\u00a0") + "\u00a0FCFA"


def _below_100(n: int) -> str:
    if n < 20:
        return _UNITS[n]
    if n >= 80:
        return "quatre-vingt" + (f"-{_UNITS[n - 80]}" if n > 80 else "s")
    if n >= 70:
        return "soixante et onze" if n == 71 else f"soixante-{_UNITS[n - 60]}"
    tens, unit = divmod(n, 10)
    if unit == 0:
        return _TENS[tens]
    return _TENS[tens] + (" et un" if unit == 1 else f"-{_UNITS[unit]}")


def _below_1000(n: int) -> str:
    hundreds, rest = divmod(n, 100)
    if hundreds == 0:
        return _below_100(rest)
    words = "cent" if hundreds == 1 else f"{_UNITS[hundreds]} cent"
    if rest:
        return f"{words} {_below_100(rest)}"
    return words + ("s" if hundreds > 1 else "")


def _thousands(n: int) -> str:
    if n == 1:
        return "mille"
    words = _below_1000(n)
    # « quatre-vingt mille », « deux cent mille » : pas de « s » devant mille.
    if words.endswith(("cents", "quatre-vingts")):
        words = words[:-1]
    return f"{words} mille"


def number_in_words(n: int) -> str:
    """Nombre en lettres, orthographe traditionnelle."""
    _check(n)
    if n > MAX_IN_WORDS:
        raise ValueError("Montant trop grand pour être écrit en lettres.")
    if n == 0:
        return _UNITS[0]
    billions, rest = divmod(n, 10**9)
    millions, rest = divmod(rest, 10**6)
    thousands, units = divmod(rest, 1000)
    parts = []
    for count, name in ((billions, "milliard"), (millions, "million")):
        if count:
            parts.append(f"{_below_1000(count)} {name}{'s' if count > 1 else ''}")
    if thousands:
        parts.append(_thousands(thousands))
    if units:
        parts.append(_below_1000(units))
    return " ".join(parts)


def amount_in_words(amount: int) -> str:
    """`150000` → « cent cinquante mille francs CFA »."""
    words = number_in_words(amount)
    if amount and amount % 10**6 == 0:
        return f"{words} de francs CFA"  # « un million de francs CFA »
    return f"{words} franc{'s' if amount > 1 else ''} CFA"
