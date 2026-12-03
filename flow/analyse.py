"""Reading the board: 1 bit per tick, pattern tables, derivatives, warnings before the shortfall
reaches sales, shared exposure between companies, and which curve each link follows."""
import numpy as np


# ---------- 1 bit per tick
def bits(x, window=28):
    """1 if today is above the trailing mean of the window before it, else 0."""
    x = np.asarray(x, float); b = np.zeros(len(x), np.uint8)
    for t in range(window, len(x)): b[t] = x[t] > x[t - window:t].mean() + 1e-12
    return b


def short_bits(x, window=180, q=0.8, frac=0.9):
    """1 if today is short: below frac of its own normal (the q-quantile of the window before it)."""
    x = np.asarray(x, float); b = np.zeros(len(x), np.uint8)
    for t in range(30, len(x)):
        ref = np.quantile(x[max(0, t - window):t], q); b[t] = x[t] < frac * ref
    return b


def agreement(bx, by, lag):
    """phi correlation between bx shifted forward by lag and by (1 = always agree, -1 = always opposite)."""
    if lag > 0: bx, by = bx[:-lag], by[lag:]
    a, b = bx.astype(float), by.astype(float)
    if a.std() == 0 or b.std() == 0: return 0.0
    return float(np.corrcoef(a, b)[0, 1])


def lead_lag(bx, by, max_lag=90):
    """Which lag of x best predicts y, by bit agreement."""
    scores = [agreement(bx, by, L) for L in range(max_lag + 1)]
    L = int(np.argmax(np.abs(scores)))
    return L, scores[L], scores


def pattern_table(bx, by, lag, k=3):
    """P(y bit = 1 | last k bits of x, lag days earlier). The area as a probability array."""
    n = np.zeros(2 ** k); ones = np.zeros(2 ** k)
    for t in range(lag + k, len(by)):
        code = 0
        for j in range(k): code = code * 2 + int(bx[t - lag - k + 1 + j])
        n[code] += 1; ones[code] += by[t]
    return np.where(n > 0, ones / np.maximum(n, 1), np.nan), n


def predict_bits(table, bx, lag, k=3, length=None):
    length = length or len(bx) + lag
    out = np.full(length, np.nan)
    for t in range(lag + k, length):
        if t - lag >= len(bx): break
        code = 0
        for j in range(k): code = code * 2 + int(bx[t - lag - k + 1 + j])
        out[t] = table[code]
    return out


# ---------- derivatives
def smooth(x, w=7):
    x = np.asarray(x, float); k = np.ones(w) / w
    return np.convolve(np.pad(x, (w - 1, 0), mode="edge"), k, mode="valid")


def derivative(x, w=7):
    """velocity (change per day) and acceleration, both smoothed."""
    s = smooth(x, w); v = np.gradient(s); return v, np.gradient(smooth(v, w))


# ---------- warnings ahead of the shortfall
def stockout_eta(net, area, mat, t, window=7):
    """Days until this input runs out at the current inflow, or None if inflow covers use."""
    a = net.A[area]; r = a.inputs[mat]; use = a.rate * r
    inflow = np.mean(net.inflow[area][mat][max(0, t - window + 1):t + 1]) if t >= 0 else 0
    on_hand = net.blog[area][mat][t] + net.in_transit(area, mat)
    if inflow >= use * 0.98: return None
    return on_hand / max(use - inflow, 1e-9)


def downstream_cover(net, area, t, window=14):
    """Days the finished stock downstream of an area lasts at recent door rates, walked to the market."""
    a = net.A[area]; days = 0.0; seen = set()
    while a and a.name not in seen:
        seen.add(a.name)
        nxt = [d for d in a.doors if d.to]
        out = np.mean(net.log[a.name]["door"][max(0, t - window + 1):t + 1]) + 1e-9
        if a is not net.A[area]: days += a.stock / out
        if not nxt: break
        d = max(nxt, key=lambda d: d.share); days += d.lead
        b = net.A[d.to]
        if b.inputs:
            m = a.makes; days += net.blog[b.name][m][t] / max(b.rate * b.inputs[m], 1e-9)
        a = b
    return days


# ---------- shared exposure -> structural correlation between companies
def exposure(net, area, memo=None):
    """How much of an area's output rests on each source, multiplying shares along the paths."""
    memo = memo if memo is not None else {}
    if area in memo: return memo[area]
    a = net.A[area]
    if not a.inputs: memo[area] = {area: 1.0}; return memo[area]
    tot = {}
    for m in a.inputs:
        # weight each supplier by the flow it sends here: its rate x this door's share of its wall
        sup = [(s, s.rate * d.share / sum(x.share for x in s.doors)) for s in net.A.values() for d in s.doors if d.to == area and s.makes == m]
        w = sum(x for _, x in sup) or 1
        for s, x in sup:
            for src, v in exposure(net, s.name, memo).items():
                tot[src] = tot.get(src, 0) + v * x / w / len(a.inputs)
    memo[area] = tot; return tot


def structural_corr(net, a, b):
    ea, eb = exposure(net, a), exposure(net, b); keys = sorted(set(ea) | set(eb))
    va, vb = np.array([ea.get(k, 0) for k in keys]), np.array([eb.get(k, 0) for k in keys])
    return float(va @ vb / (np.linalg.norm(va) * np.linalg.norm(vb) + 1e-12)), dict(zip(keys, zip(va.round(3), vb.round(3))))


# ---------- which curve a link follows
def _lagged(x, L):
    return np.concatenate([np.full(L, x[0]), x[:len(x) - L]]) if L else x


def _ema(x, tau):
    out = np.empty_like(x); a = 1 / max(tau, 1); out[0] = x[0]
    for t in range(1, len(x)): out[t] = out[t - 1] + a * (x[t] - out[t - 1])
    return out


def fit_link(x, y, max_lag=90, hold=0.25):
    """Try passthrough / buffer / capacity for y driven by x; pick by error on the last `hold` of the data."""
    x, y = np.asarray(x, float), np.asarray(y, float); n = len(y); cut = int(n * (1 - hold))
    res = []
    def score(f):
        A = np.vstack([np.ones(cut), f[:cut]]).T; c, *_ = np.linalg.lstsq(A, y[:cut], rcond=None)
        pred = c[0] + c[1] * f; return float(np.mean((pred[cut:] - y[cut:]) ** 2)), c
    for L in range(0, max_lag + 1, 2):
        xl = _lagged(x, L)
        e, c = score(xl); res.append((e, "passthrough", dict(lag=L, gain=round(c[1], 3))))
        for tau in (3, 7, 14, 30):
            e, c = score(_ema(xl, tau)); res.append((e, "buffer", dict(lag=L, tau=tau, gain=round(c[1], 3))))
        for q in (0.6, 0.8, 0.9):
            cap = np.quantile(x[:cut], q); e, c = score(np.minimum(xl, cap)); res.append((e, "capacity", dict(lag=L, cap=round(float(cap), 2), gain=round(c[1], 3))))
    res.sort(key=lambda r: r[0])
    best = {}
    for e, k, p in res:
        if k not in best: best[k] = (e, p)
    return res[0][1], res[0][2], {k: round(v[0], 3) for k, v in best.items()}


def fit_trend(y, hold=0.25):
    """Long-term curve for one series: linear, compounding, logistic or decay, by holdout error."""
    y = np.asarray(y, float); n = len(y); t = np.arange(n, dtype=float); cut = int(n * (1 - hold)); out = {}
    p = np.polyfit(t[:cut], y[:cut], 1); out["linear"] = np.polyval(p, t)
    if (y > 0).all():
        p = np.polyfit(t[:cut], np.log(y[:cut]), 1); out["compounding"] = np.exp(np.polyval(p, t))
        best = None
        for cap in np.max(y[:cut]) * np.array([1.05, 1.2, 1.5, 2, 3]):
            z = np.log(y[:cut] / (cap - y[:cut])); q = np.polyfit(t[:cut], z, 1); f = cap / (1 + np.exp(-np.polyval(q, t)))
            e = np.mean((f[:cut] - y[:cut]) ** 2)
            if best is None or e < best[0]: best = (e, f)
        out["logistic"] = best[1]
    best = None
    for lvl in np.quantile(y[:cut], [0.0, 0.1, 0.5]) * np.array([0.9, 1, 1]):
        d = y[:cut] - lvl
        if (d > 0).all():
            q = np.polyfit(t[:cut], np.log(d), 1); f = lvl + np.exp(np.polyval(q, t)); e = np.mean((f[:cut] - y[:cut]) ** 2)
            if best is None or e < best[0]: best = (e, f)
    if best: out["decay"] = best[1]
    err = {k: float(np.mean((f[cut:] - y[cut:]) ** 2)) for k, f in out.items()}
    return min(err, key=err.get), {k: round(v, 3) for k, v in err.items()}
