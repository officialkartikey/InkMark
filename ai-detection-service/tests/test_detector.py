import pytest
from chunking import windows, weighted
from schemas import Article


def test_all_tokens():
    ids = list(range(2401))
    parts = list(windows(ids, 2))
    assert [len(p) for p in parts] == [766, 766, 766, 103]
    assert sum(parts, []) == ids
    assert weighted([(9, 0), (1, 1)]) == 0.1


@pytest.mark.parametrize("text", ["  ", "x" * 30001])
def test_input(text):
    with pytest.raises(ValueError):
        Article(text=text)
