"""python3 run.py  -> prints the report and writes out/chip-shock.png

1. A fab fire: FabA runs at 30% for 110 days. When does each area feel it, when would we have
   known, and when do car sales actually drop?
2. Six years of random fab trouble: learn from 3, then call shortages 2 months ahead in the 3 unseen
   years: the board's forecast vs a pattern table of 1 bit a day vs always saying "fine".
3. Shared exposure: which companies should move together, and do they?
"""
import copy, os
import numpy as np
from example import chain
from cases import CASES
import analyse as an

BURN, SHOCK, LEN, CUT, DAYS = 150, 150, 110, 0.3, 480
YEARS, TRAIN = 6, 3


def gap_day(x, ref, base, after, frac=0.05, w=14):
    """First day x runs more than frac of normal below what it would have been (ref)."""
    a, b = an.smooth(x, w), an.smooth(ref, w)
    for t in range(after, min(len(a), len(b))):
        if b[t] - a[t] > base * frac: return t
    return None


def forecast(net, horizon=200):
    """Run two copies of the board forward from today, without noise: one with each source held at
    what it made last week, one with every source at its normal rate. Where they part is the warning."""
    out = []
    for held in (True, False):
        f = copy.deepcopy(net); f.noise = 0.0; t0 = f.t; f.shocks = []
        for a in f.A.values():
            if held and not a.inputs: a.rate = float(np.mean(net.log[a.name]["cap"][-7:]))
        f.run(horizon); out.append({n: np.array(f.log[n]["sales"][t0:], float) for n in SELL})
    return out


SELL = ("DealersA", "DealersB", "PhoneStores")


def recover_after(net, k, horizon):
    """Forecast with the sources held at last week's output for k days, then back to normal."""
    f = copy.deepcopy(net); f.noise = 0.0; t0 = f.t; f.shocks = []
    nominal = {n: a.rate for n, a in f.A.items() if not a.inputs}
    for n in nominal: f.A[n].rate = float(np.mean(net.log[n]["cap"][-7:]))
    f.run(k)
    for n, r in nominal.items(): f.A[n].rate = r
    f.run(horizon - k)
    return {n: np.array(f.log[n]["sales"][t0:], float) for n in SELL}


def deadline(net, seller, base, horizon=260):
    """Longest the trouble can last from today before this seller's sales drop."""
    normal = forecast(net, horizon)[1][seller]; lo, hi = 0, horizon
    if gap_day(recover_after(net, horizon, horizon)[seller], normal, base, 0, w=7) is None: return None
    while hi - lo > 2:
        mid = (lo + hi) // 2
        if gap_day(recover_after(net, mid, horizon)[seller], normal, base, 0, w=7) is None: lo = mid
        else: hi = mid
    return lo


def single(alloc="plain"):
    net, twin = chain(alloc=alloc, seed=3), chain(alloc=alloc, seed=3)
    net.shock("FabA", SHOCK, SHOCK + LEN, "rate", CUT)
    warn = {}
    for day in range(DAYS):
        net.step(); twin.step()
        if SHOCK <= day < SHOCK + LEN and day % 3 == 0 and len(warn) < len(SELL):
            held, normal = forecast(net)
            for n in SELL:
                if n in warn: continue
                base = float(np.mean(twin.log[n]["sales"][SHOCK - 60:SHOCK]))
                d = gap_day(held[n], normal[n], base, 0, w=7)
                if d is not None: warn[n] = (day, day + d, day + (deadline(net, n, base) or 0))
    out = {}
    for n in SELL:
        s, r = net.series(n, "sales"), twin.series(n, "sales"); base = float(np.mean(r[SHOCK - 60:SHOCK]))
        out[n] = dict(base=base, actual=gap_day(s, r, base, SHOCK), warn=warn.get(n), lost_days=float(np.sum(r[SHOCK:] - s[SHOCK:])) / base)
    return net, twin, out




def chart(net, res, path):
    from PIL import Image, ImageDraw, ImageFont
    W, H, L, R, T, B = 1100, 720, 60, 30, 200, 70
    im = Image.new("RGB", (W, H), (14, 15, 20)); d = ImageDraw.Draw(im)
    try: f = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 15); fb = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 18)
    except Exception: f = fb = ImageFont.load_default()
    t0, t1, top = 120, DAYS, 1.3
    X = lambda t: L + (t - t0) / (t1 - t0) * (W - L - R); Y = lambda v: T + (top - min(top, max(0, v))) / top * (H - T - B)
    for v in (0, 0.5, 1):
        d.line([(L, Y(v)), (W - R, Y(v))], fill=(40, 42, 52)); d.text((8, Y(v) - 8), f"{int(v * 100)}%", fill=(140, 140, 150), font=f)
    for t in range(150, t1, 50): d.text((X(t) - 12, H - B + 4), f"d{t}", fill=(110, 110, 120), font=f)
    lines = [("FabA chips made", "FabA", "made", (230, 80, 60), 3), ("Tier1 modules made", "Tier1", "made", (240, 160, 60), 3),
             ("PlantA cars made", "PlantA", "made", (240, 220, 90), 3), ("Company A car sales", "DealersA", "sales", (90, 200, 255), 14),
             ("Company B car sales", "DealersB", "sales", (120, 230, 140), 14), ("PhoneCo phone sales", "PhoneStores", "sales", (200, 140, 255), 14)]
    for i, (lab, n, k, col, w) in enumerate(lines):
        s = an.smooth(net.series(n, k), w); base = np.mean(s[SHOCK - 50:SHOCK]) or 1
        d.line([(X(t), Y(s[t] / base)) for t in range(t0, t1)], fill=col, width=3)
        d.text((L + (i % 3) * 340, H - B + 26 + (i // 3) * 20), "— " + lab, fill=col, font=f)
    ev = [(SHOCK, f"FabA fire: down to {CUT:.0%}", (230, 80, 60))]
    w = res["PhoneStores"]["warn"]
    if w: ev.append((w[0], f"board: phone sales drop day {w[1]} unless FabA is back by day {w[2]}", (255, 255, 255)))
    wa = res["DealersA"]["warn"]
    if wa: ev.append((wa[0] + 0.01, f"board: A's car sales drop day {wa[1]} unless FabA is back by day {wa[2]}", (255, 255, 255)))
    ev.append((SHOCK + LEN, "FabA back to normal", (230, 80, 60)))
    if res["PhoneStores"]["actual"]: ev.append((res["PhoneStores"]["actual"], "phone sales actually drop", (200, 140, 255)))
    if res["DealersA"]["actual"]: ev.append((res["DealersA"]["actual"], "A's car sales actually drop", (90, 200, 255)))
    for j, (t, lab, col) in enumerate(ev):
        x = X(t); d.line([(x, T), (x, H - B)], fill=col, width=1)
        d.ellipse([x - 9, T - 20, x + 9, T - 2], fill=col); d.text((x - 4, T - 19), str(j + 1), fill=(14, 15, 20), font=f)
        d.text((L, 64 + j * 20), f"{j + 1}. day {int(t)}: {lab}", fill=col, font=f)
    d.text((L, 14), f"Chip fab at {CUT:.0%} for {LEN} days: when car and phone sales feel it (100% = normal)", fill=(235, 235, 235), font=fb)
    d.text((L, 38), "Made-up but realistic chain (days of stock, lead times, chips per module). Not real company data.", fill=(150, 150, 160), font=f)
    im.save(path)


def main():
    print("WHAT A WALL HIT IS, CASE BY CASE")
    for k, c in CASES.items():
        print(f"  {k:<9} door = {c['door']}\n            refused = {c['refused']}\n            curve = {c['curve']} ({c['doubles']})")
    print()

    net, twin, res = single("plain")
    print(f"1. FAB FIRE: FabA at {CUT:.0%} from day {SHOCK} to {SHOCK + LEN}")
    for n in ("FabA", "Tier1", "PlantA", "PlantB", "PhoneCo"):
        s, r = net.series(n, "made"), twin.series(n, "made"); b = float(np.mean(r[SHOCK - 50:SHOCK])); d = gap_day(s, r, b, SHOCK, 0.1, 3)
        print(f"   {n:<8} output falls 10% below normal on day {d}  ({d - SHOCK if d else '-'} days after the fire)")
    for n, r in res.items():
        w = r["warn"]
        if not w: print(f"   {n:<11} no warning; sales drop day {r['actual']}"); continue
        said = f"on day {w[0]} the board said: if FabA stays at {CUT:.0%}, sales drop on day {w[1]}; FabA must be back by day {w[2]} to avoid it."
        fixed = SHOCK + LEN; verdict = ("so it should drop" if fixed > w[2] else "so it should NOT drop")
        got = f"actual drop: day {r['actual']} ({r['actual'] - w[0]} days after the warning, predicted day off by {abs(w[1] - r['actual'])}), {r['lost_days']:.1f} days of sales lost" if r["actual"] else "actual: no drop"
        print(f"   {n:<11} {said}\n               FabA came back on day {fixed}, {verdict}. {got}.")
    _, _, resm = single("memory")
    print("   allocation (Tier1 splitting short modules): " + ", ".join(f"{n} lost {res[n]['lost_days']:.1f} plain vs {resm[n]['lost_days']:.1f} memory" for n in ("DealersA", "DealersB")))
    os.makedirs("out", exist_ok=True); chart(net, res, "out/chip-shock.png"); print("   chart: flow/out/chip-shock.png\n")

    print(f"2. {YEARS} YEARS OF RANDOM FAB TROUBLE: LEARN {TRAIN}, TEST {YEARS - TRAIN} UNSEEN")
    net = chain(seed=11); rng = np.random.default_rng(5); t = 120
    while t < YEARS * 365:
        dur = int(rng.integers(20, 100)); net.shock("FabA", t, t + dur, "rate", float(rng.uniform(0.15, 0.7))); t += dur + int(rng.integers(40, 160))
    net.run(YEARS * 365 + 120)
    def trouble(n):
        """What the source could make each day (its capacity after fires/strikes): the supply feed."""
        return net.series(n, "cap")
    def thin(n, x=None):
        """Observable shortage at a store: shelf below one normal day's worth (stock/dwell < usual demand)."""
        a = net.A[n]; dem = a.doors[0].demand; st = net.series(n, "stock") if x is None else x
        return (st / a.dwell < 0.97 * dem).astype(np.uint8)
    fab = trouble("FabA"); bf = (fab < 0.9 * net.A["FabA"].rate).astype(np.uint8)
    cut = TRAIN * 365; H = 60; W = 7
    print(f"   FabA was short {bf[120:].mean():.0%} of days. Shelves thin: " + ", ".join(f"{n} {thin(n)[120:].mean():.0%}" for n in ("DealersA", "PhoneStores")))
    calls = {n: [] for n in ("DealersA", "PhoneStores")}
    net2 = chain(seed=11); net2.shocks = list(net.shocks)
    for day in range(YEARS * 365 + 120 - H - W):
        net2.step()
        if day >= cut and day % 7 == 0:
            f = copy.deepcopy(net2); f.noise = 0.0; t0 = f.t; f.shocks = []
            for a in f.A.values():
                if not a.inputs: a.rate = float(np.mean(net2.series(a.name, "cap")[day - 6:day + 1]))
            f.run(H + W)
            for n in calls:
                st = np.array(f.log[n]["stock"][t0:], float)
                calls[n].append((day, bool(thin(n, st)[H - W:H + W].any())))
    # how long FabA's troubles lasted in the learning years
    runs, r = [], 0
    for x in bf[120:cut]:
        if x: r += 1
        elif r: runs.append(r); r = 0
    runs = np.array(runs)
    print(f"   learnt from years 1-{TRAIN}: {len(runs)} FabA troubles, median {int(np.median(runs))} days, longest {int(runs.max())}")
    def outlasts(age, k):
        """P(this trouble lasts more than k more days | it has lasted age days so far), from history."""
        alive = runs[runs > age]; return float(np.mean(alive > age + k)) if len(alive) else 0.0
    def thin_ahead(netx, k, n):
        f = copy.deepcopy(netx); f.noise = 0.0; t0 = f.t; f.shocks = []
        nominal = {m: a.rate for m, a in f.A.items() if not a.inputs}
        for m in nominal: f.A[m].rate = float(np.mean(netx.series(m, "cap")[-7:]))
        f.run(k)
        for m, rr in nominal.items(): f.A[m].rate = rr
        f.run(H + W - k)
        return bool(thin(n, np.array(f.log[n]["stock"][t0:], float))[H - W:H + W].any())
    # replay the unseen years: where the board alarms, find the deadline and weigh it with history
    odds = {n: [] for n in calls}
    net3 = chain(seed=11); net3.shocks = list(net.shocks); i = 0
    for day in range(YEARS * 365 + 120 - H - W):
        net3.step()
        if day >= cut and day % 7 == 0:
            age = 0
            while age <= day and bf[day - age]: age += 1
            for n in calls:
                said = calls[n][i][1]
                if not said: odds[n].append(False); continue
                lo, hi = 0, H + W
                while hi - lo > 2:
                    mid = (lo + hi) // 2
                    if thin_ahead(net3, mid, n): hi = mid
                    else: lo = mid
                odds[n].append(outlasts(age, lo) > 0.5)
            i += 1
    def score(p, truth):
        return f"right {np.mean(p == truth):.0%} of weeks, caught {int(np.sum(p & truth))}/{int(truth.sum())} thin-shelf weeks, {int(np.sum(p & ~truth))} false alarms"
    print(f"   calling 'shelves thin {H - W}-{H + W} days from now', every week of the unseen years:")
    for n in calls:
        b = thin(n)
        Ln, phi, _ = an.lead_lag(bf[60:cut], b[60:cut], 150); tb, _ = an.pattern_table(bf[:cut], b[:cut], Ln, k=3)
        pr = an.predict_bits(tb, bf, Ln, k=3, length=len(b) + 200)
        truth = np.array([bool(b[t + H - W:t + H + W].any()) for t, _ in calls[n]], bool)
        said = np.array([c for _, c in calls[n]], bool)
        pat = np.array([bool(np.nanmax(np.nan_to_num(pr[t + H - W:t + H + W], nan=0)) > 0.5) for t, _ in calls[n]], bool)
        print(f"     {n:<11} board forecast: {score(said, truth)}")
        print(f"     {'':<11} board + odds:   {score(np.array(odds[n], bool), truth)}   (alarm only if past troubles usually outlast the deadline)")
        print(f"     {'':<11} bit patterns:   {score(pat, truth)}   (learnt lag {Ln} days, agreement {phi:+.2f})")
        print(f"     {'':<11} always 'fine':  {score(np.zeros_like(truth), truth)}")
    kind, p, errs = an.fit_link(fab[:cut + 300], an.smooth(net.series("PhoneStores", "sales"), 7)[:cut + 300], max_lag=150)
    print(f"   curve for FabA capacity -> phone sales: {kind} {p}  (holdout error by curve: {errs})")
    print()

    print("3. WHO SHOULD MOVE TOGETHER")
    vol = {n: float((trouble(n)[120:] < 0.9 * a.rate).mean()) for n, a in net.A.items() if not a.inputs}
    print("   share of days each source was short:", {k: round(v, 2) for k, v in vol.items()})
    for a, b in (("DealersA", "PhoneStores"), ("DealersA", "DealersB"), ("DealersB", "PhoneStores")):
        ea, eb = an.exposure(net, a), an.exposure(net, b)
        shared = sum(min(ea.get(k, 0), eb.get(k, 0)) * vol[k] for k in vol)
        x, y = an.smooth(net.series(a, "sales"), 7), an.smooth(net.series(b, "sales"), 7)
        dx, dy = x[37:] - x[7:-30], y[37:] - y[7:-30]
        obs = float(np.corrcoef(dx[120:], dy[120:])[0, 1])
        print(f"   {a:<11} vs {b:<11} shared trouble-exposure {shared:.3f}   observed corr of 30-day sales change {obs:+.2f}")
    print("   exposure (share of output resting on each source):")
    for n in ("DealersA", "DealersB", "PhoneStores"):
        print(f"     {n:<11}", {k: round(v, 2) for k, v in an.exposure(net, n).items()})


if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    main()
