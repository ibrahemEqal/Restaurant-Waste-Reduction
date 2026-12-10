import os
from contextlib import contextmanager

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db import Base, get_db
from app.main import app
from app.services.catalog import seed_catalog


@contextmanager
def client_context(history=False):
    url = os.getenv("TEST_DATABASE_URL", "sqlite+pysqlite:///:memory:")
    opts = (
        {"connect_args": {"check_same_thread": False}, "poolclass": StaticPool}
        if url.startswith("sqlite")
        else {}
    )
    engine = create_engine(url, **opts)
    if url.startswith("sqlite"):

        @event.listens_for(engine, "connect")
        def foreign_keys(connection, record):
            connection.execute("PRAGMA foreign_keys=ON")

    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine, expire_on_commit=False)
    with factory.begin() as db:
        if history:
            from app.seed.history import seed_history

            seed_history(db)
        else:
            seed_catalog(db)

    def override():
        with factory() as db, db.begin():
            yield db

    app.dependency_overrides[get_db] = override
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.clear()
        Base.metadata.drop_all(engine)
        engine.dispose()


@pytest.fixture
def client():
    with client_context() as test_client:
        yield test_client


@pytest.fixture(scope="module")
def history_client():
    with client_context(history=True) as test_client:
        yield test_client
