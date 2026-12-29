import random
import statistics

HOURS = 4


def one_evening(shoppers_per_hour, counters, qr_share, seed):
    """Average wait in minutes for everyone, counter users and QR users alike."""
    rnd = random.Random(seed)
    free_at = [0.0] * counters
    guard_free_at = 0.0
    waits = []
    t = 0.0
    while True:
        t += rnd.expovariate(shoppers_per_hour / 60)
        if t > HOURS * 60:
            break
        items = rnd.randint(3, 25)
        if rnd.random() < qr_share:
            # already scanned and paid on the phone, only a quick look at the exit
            start = max(t, guard_free_at)
            guard_free_at = start + (1.5 if rnd.random() < 0.15 else 0.2)
        else:
            i = free_at.index(min(free_at))
            start = max(t, free_at[i])
            free_at[i] = start + items * 4 / 60 + 0.75
        waits.append(start - t)
    return statistics.mean(waits)


def average_wait(shoppers, counters, qr_share, evenings=300):
    return statistics.mean(one_evening(shoppers, counters, qr_share, s) for s in range(evenings))


if __name__ == "__main__":
    base = average_wait(100, 3, 0)
    print(f"no QR: {base:.1f} min")
    for share in [0.05, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5]:
        w = average_wait(100, 3, share)
        print(f"{share:.0%} use QR: {w:.1f} min, {1 - w / base:.0%} less")
    print(f"one more counter instead: {average_wait(100, 4, 0):.1f} min")
