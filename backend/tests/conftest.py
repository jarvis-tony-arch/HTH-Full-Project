import os
import sys
from pathlib import Path

# Tests never need the real database: each DB test builds its own in-memory
# SQLite engine. main.py and app/database.py still create an engine at import
# time, so give them an in-memory SQLite URL when none is set. setdefault runs
# before app.database calls load_dotenv(), which doesn't override variables
# that are already set, so backend/.env is not used during tests.
os.environ.setdefault("DATABASE_URL", "sqlite://")

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
