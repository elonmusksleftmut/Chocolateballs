"""The board, run as probability arrays instead of geometry.

Dictionary (see cases.py for each real-world case):
  area      a place that holds stuff: a mine, a factory, a port, a warehouse, a store
  ball      one unit of stuff in it (a wafer, a car, a container, a dollar of orders)
  wall      the area's edge. Every unit reaches the edge about once every `dwell` ticks
  door      a stretch of wall that leads somewhere: a customer, a route, the open market.
            Its length is the share of hits it gets (in a mixing billiard, hits on a stretch
            of wall are proportional to its length, so the geometry IS this probability table)
  wall hit  a unit reaching the edge. It ends one of three ways:
              door    handed on: a shipment delivered, an order filled, a sale
              refused the door is there but the other side is full or has no demand: backlog
              closed  it hit a closed stretch (no truck, port shut, strike): it waits
  short     the area wanted to make more but an input ran out: the failure that travels
  memory    allocation rule: send to whoever has been shorted most so far (no retracing),
            versus plain: always split by fixed shares
A tick is one day. Nested areas are areas whose doors lead into other areas.
"""
from dataclasses import dataclass, field
import numpy as np


@dataclass
class Door:
    to: str | None          # area name, or None for the open market (a door hit there is a sale)
    share: float            # length of this stretch of wall
    lead: int = 0           # days in transit after the hit
    demand: float = 0.0     # market doors only: units the market wants per day


@dataclass
class Area:
    name: str
    case: str                               # key into cases.CASES
    makes: str                              # what its units are
    rate: float                             # most it can make per day (its capacity wall)
    stock: float = 0.0                      # finished units waiting to hit the wall
    stock_cap: float = 1e18
    dwell: float = 3.0                      # average days between a unit's wall hits
    closed: float = 0.0                     # fraction of the wall that is shut
    inputs: dict = field(default_factory=dict)      # material -> units used per unit made
    buffers: dict = field(default_factory=dict)     # material -> units on hand
    buffer_cap: dict = field(default_factory=dict)  # material -> most it will hold
    doors: list = field(default_factory=list)
    alloc: str = "plain"                    # "plain" or "memory"


class Network:
    def __init__(self, areas, seed=1, noise=0.15):
        self.A = {a.name: a for a in areas}
        self.rng = np.random.default_rng(seed)
        self.noise = noise
        self.pipe = []                      # (arrive_tick, area, material, qty)
        self.shocks = []                    # (area, start, end, kind, value)
        self.unmet = {a.name: np.zeros(len(a.doors)) for a in areas}
        self.t = 0
        self.log = {a.name: {k: [] for k in ("made", "cap", "door", "refused", "closed", "short", "sales", "demand", "stock", "cover")} for a in areas}
        self.blog = {a.name: {m: [] for m in a.inputs} for a in areas}
        self.inflow = {a.name: {m: [] for m in a.inputs} for a in areas}

    def shock(self, area, start, end, kind, value):
        """kind: 'rate' (factory fire: capacity x value), 'closed' (port/strike: that fraction of wall shut),
        'demand' (market wants x value), 'door' (lose a customer/supplier: that door's share x value)."""
        self.shocks.append((area, start, end, kind, value))

    def _mod(self, a):
        rate, closed, dem, door = a.rate, a.closed, 1.0, {}
        for (n, s, e, k, v) in self.shocks:
            if n == a.name and s <= self.t < e:
                if k == "rate": rate *= v
                elif k == "closed": closed = v
                elif k == "demand": dem *= v
                elif k == "door": door[v[0]] = v[1]
        return rate, closed, dem, door

    def in_transit(self, name, mat):
        return sum(q for (_, n, m, q) in self.pipe if n == name and m == mat)

    def step(self):
        t = self.t
        got = {n: {m: 0.0 for m in a.inputs} for n, a in self.A.items()}
        keep = []
        for (at, n, m, q) in self.pipe:
            if at <= t: self.A[n].buffers[m] = self.A[n].buffers.get(m, 0) + q; got[n][m] += q
            else: keep.append((at, n, m, q))
        self.pipe = keep
        for n, a in self.A.items():
            rate, closed, dem, doormod = self._mod(a)
            L = self.log[n]
            # make: limited by capacity, by room on the shelf, and by the scarcest input
            can = min(rate, max(0.0, a.stock_cap - a.stock))
            lim = min([a.buffers.get(m, 0) / r for m, r in a.inputs.items()] or [can])
            made = max(0.0, min(can, lim))
            for m, r in a.inputs.items(): a.buffers[m] -= made * r
            a.stock += made
            L["made"].append(made); L["cap"].append(rate);  # cap: what it could make today (capacity after any fire or strike)
            L["short"].append(max(0.0, rate - made) if a.inputs and a.case != "retail" and lim < can else 0.0)  # a store just shelves what arrives
            # wall hits: each unit reaches the edge about once every `dwell` days
            hits = a.stock / a.dwell
            shut = hits * closed
            open_hits = hits - shut
            share = np.array([d.share * doormod.get(i, 1.0) for i, d in enumerate(a.doors)], float)
            base = share / share.sum() if share.sum() > 0 else share
            if a.alloc == "memory" and share.sum() > 0:
                # don't retrace: whoever has been shorted most so far gets the next hits
                u = self.unmet[n]; share = share * (1 + u / (u.mean() + 1e-9)) if u.sum() > 0 else share
            share = share / share.sum() if share.sum() > 0 else share
            oks = np.zeros(len(a.doors)); full = np.zeros(len(a.doors), bool)
            door_hits = refused = sales = demand = 0.0
            for i, d in enumerate(a.doors):
                x = open_hits * share[i]
                if d.to is None:
                    want = d.demand * dem * max(0.0, 1 + self.noise * self.rng.standard_normal())
                    ok = min(x, want); sales += ok; demand += want
                else:
                    b = self.A[d.to]; mat = a.makes
                    room = b.buffer_cap.get(mat, 1e18) - b.buffers.get(mat, 0) - self.in_transit(d.to, mat)
                    ok = max(0.0, min(x, room))
                    if ok > 0: self.pipe.append((t + max(1, d.lead), d.to, mat, ok))
                oks[i] = ok; door_hits += ok; refused += x - ok; a.stock -= ok
                full[i] = x - ok > 1e-9
            if len(a.doors):
                # what each customer got against its fair share of what went out today; a full customer owes nothing
                self.unmet[n] = np.where(full, 0.0, np.maximum(0.0, (self.unmet[n] + base * door_hits - oks) * 0.98))
            L["door"].append(door_hits); L["refused"].append(refused); L["closed"].append(shut)
            L["sales"].append(sales); L["demand"].append(demand); L["stock"].append(a.stock)
            L["cover"].append(min([a.buffers.get(m, 0) / (rate * r) for m, r in a.inputs.items()] or [0.0]) if rate > 0 else 0.0)
            for m in a.inputs: self.blog[n][m].append(a.buffers.get(m, 0)); self.inflow[n][m].append(got[n][m])
        self.t += 1

    def run(self, days):
        for _ in range(days): self.step()
        return self

    def series(self, area, key):
        return np.array(self.log[area][key], float)
