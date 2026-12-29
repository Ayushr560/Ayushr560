import pandas as pd

from variance import analyse, check, comment


def month(units, price, cost):
    return pd.DataFrame({"units": units, "price": price, "unit_cost": cost}, index=["A", "B"])


def test_only_price_moves():
    b = month([10, 10], [100, 50], [60, 30])
    a = month([10, 10], [110, 50], [60, 30])
    _, _, steps, _, _ = analyse(b, a, 100, 100)
    assert steps == {"Volume": 0, "Mix": 0, "Price": 100, "Unit cost": 0, "Fixed cost": 0}


def test_selling_more_of_the_better_product_is_mix():
    b = month([10, 10], [100, 50], [60, 30])
    a = month([12, 8], [100, 50], [60, 30])
    _, _, steps, _, _ = analyse(b, a, 100, 100)
    assert steps["Volume"] == 0
    assert steps["Mix"] == 2 * 40 - 2 * 20


def test_repeated_rows_are_caught():
    df = pd.DataFrame({"month": ["Jan", "Jan"], "product": ["A", "A"], "units": [1, 1], "price": [1, 1], "unit_cost": [1, 1]})
    fixed = pd.DataFrame({"month": ["Jan"], "budget": [1], "actual": [1]})
    assert any("twice" in e for e in check(df, df, fixed))


def test_comment_names_a_cause_in_the_right_direction():
    # price hurts, volume helps a bit less, so price has to be the reason
    b = month([10, 10], [100, 50], [60, 30])
    a = month([11, 11], [90, 50], [60, 30])
    text = comment(*analyse(b, a, 100, 100))
    assert "below budget" in text
    assert "biggest reason was price" in text
