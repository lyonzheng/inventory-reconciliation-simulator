import sys
import unittest
from decimal import Decimal
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app import adjustment, parse_optional_nonnegative, sample_items


class ReconciliationTests(unittest.TestCase):
    def test_blank_is_missing_not_zero(self):
        self.assertIsNone(parse_optional_nonnegative("   "))

    def test_valid_zero_and_decimal(self):
        self.assertEqual(parse_optional_nonnegative("0"), Decimal("0"))
        self.assertEqual(parse_optional_nonnegative("3.5"), Decimal("3.5"))

    def test_invalid_values(self):
        for value in ("-1", "NaN", "Infinity", "hello"):
            with self.subTest(value=value):
                with self.assertRaises(ValueError):
                    parse_optional_nonnegative(value)

    def test_adjustment_is_based_on_remaining_quantity(self):
        item = sample_items()[0]
        item.count = Decimal("91")
        item.count_weight = Decimal("832")
        self.assertEqual(adjustment(item), (Decimal("3"), Decimal("-3")))

    def test_missing_fields_remain_missing(self):
        self.assertEqual(adjustment(sample_items()[0]), (None, None))

    def test_sample_codes_unique(self):
        codes = [item.code for item in sample_items()]
        self.assertEqual(len(codes), len(set(codes)))


if __name__ == "__main__":
    unittest.main()
