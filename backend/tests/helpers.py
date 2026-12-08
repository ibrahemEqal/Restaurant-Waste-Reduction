from contextlib import contextmanager

from app.db import get_db
from app.main import app


@contextmanager
def database():
    dependency = app.dependency_overrides[get_db]()
    db = next(dependency)
    try:
        yield db
    except BaseException as exc:
        dependency.throw(exc)
        raise
    else:
        try:
            next(dependency)
        except StopIteration:
            pass
