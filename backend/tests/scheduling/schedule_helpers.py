"""Raccourcis des tests de l'emploi du temps."""

URL = "/api/timetable/"


def configure(client, **changes):
    return client.patch(f"{URL}settings/", changes, format="json")


def slot(name, start, end, is_break=False, **fields):
    hours = {"start_time": start, "end_time": end}
    return {"name": name, "is_break": is_break, **hours, **fields}


def add_period(client, *args):
    body = configure(client, periods=[slot(*args)]).json()
    return next(row["id"] for row in body["periods"] if row["name"] == args[0])


def place(client, subject, period, day=1, **fields):
    data = {"subject": str(subject.id), "period": period, "day": day, **fields}
    return client.post(f"{URL}entries/", data, format="json")


def refused(response, code):
    assert (response.status_code, response.json()["code"]) == (409, code), response.content
