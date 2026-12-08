import argparse

from app.db import SessionLocal
from app.seed.history import seed_history
from app.services.catalog import seed_catalog

parser = argparse.ArgumentParser(description="Seed WASTE catalog and synthetic history")
parser.add_argument("--catalog-only", action="store_true", help="Preserve all existing operations")
args = parser.parse_args()
with SessionLocal.begin() as session:
    if args.catalog_only:
        seed_catalog(session)
    else:
        seed_history(session)
