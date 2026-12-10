from datetime import date, datetime, time, timedelta

from app.errors import DomainError
from app.services.inventory import TZ, now


def period_bounds(start: date | None, end: date | None):
    end = end or now().date() - timedelta(days=1)
    start = start or end - timedelta(days=29)
    if start > end or end == date.max:
        raise DomainError(
            422,
            "validation_error",
            "Start date is after end date",
            "تاريخ البداية بعد تاريخ النهاية",
        )
    return (
        datetime.combine(start, time.min, TZ),
        datetime.combine(end + timedelta(days=1), time.min, TZ),
    )
