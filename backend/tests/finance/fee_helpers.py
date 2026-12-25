"""Socle des tests des pensions."""

URL = "/api/fees/configs/"
OVERVIEW = "/api/fees/overview/"
SCHEDULE = [
    {"label": "Inscription", "amount": 50_000, "due_date": "2026-09-15"},
    {"label": "Tranche 1", "amount": 60_000, "due_date": "2026-11-15"},
    {"label": "Tranche 2", "amount": 40_000, "due_date": "2027-02-15"},
]


def body(total=150_000, items=SCHEDULE):
    return {"total_amount": total, "installments": items}


def put(client, classroom, **kwargs):
    url = f"/api/fees/classrooms/{classroom.id}/config/"
    return client.put(url, body(**kwargs), format="json")


def copy(client, source, targets, **fields):
    data = {
        "source_classroom": str(source.id),
        "target_classrooms": [str(target.id) for target in targets],
        **fields,
    }
    return client.post("/api/fees/copy/", data, format="json")
