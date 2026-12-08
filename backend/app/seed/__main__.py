from app.db import SessionLocal
from app.services.catalog import seed_catalog

with SessionLocal.begin() as session:
    seed_catalog(session)
