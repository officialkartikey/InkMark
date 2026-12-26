def windows(ids, special_count):
    capacity = 768 - special_count
    if capacity <= 0 or not ids:
        raise ValueError("No usable tokens")
    for start in range(0, len(ids), capacity):
        yield ids[start:start + capacity]


def weighted(parts):
    return sum(size * score for size, score in parts) / sum(size for size, _ in parts)
