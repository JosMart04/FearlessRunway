import duckdb
import pytest

from ingest.paths import DATABASE, DataNotFoundError, data_dir


@pytest.fixture(scope="session")
def database():
    """The database built from the licensed data. Skips on machines without that data."""
    try:
        data_dir()
    except DataNotFoundError:
        pytest.skip("licensed match data is not available")
    if not DATABASE.exists():
        pytest.fail("build the database first: uv run python -m ingest")
    with duckdb.connect(DATABASE, read_only=True) as con:
        yield con
