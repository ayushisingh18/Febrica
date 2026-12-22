import pytest
from app.utils.csv_utils import CSVValidationError, validate_and_parse_csv


def test_valid_csv_parses():
    raw = b"age,income,churn\n25,50000,No\n40,82000,Yes\n"
    df = validate_and_parse_csv(raw, "customers.csv")
    assert len(df) == 2
    assert list(df.columns) == ["age", "income", "churn"]


def test_rejects_non_csv_extension():
    with pytest.raises(CSVValidationError, match="Only .csv"):
        validate_and_parse_csv(b"a,b\n1,2\n", "data.xlsx")


def test_rejects_empty_file():
    with pytest.raises(CSVValidationError, match="empty"):
        validate_and_parse_csv(b"   \n ", "empty.csv")


def test_rejects_duplicate_columns():
    with pytest.raises(CSVValidationError, match="Duplicate"):
        validate_and_parse_csv(b"age,score,Age\n20,1,30\n", "dupes.csv")


def test_rejects_header_only_csv():
    with pytest.raises(CSVValidationError, match="no data rows"):
        validate_and_parse_csv(b"age,score\n", "header_only.csv")


def test_rejects_binary_payload():
    with pytest.raises(CSVValidationError, match="binary"):
        validate_and_parse_csv(b"\x00\x01\x02\x03age,score\n1,2\n", "fake.csv")
