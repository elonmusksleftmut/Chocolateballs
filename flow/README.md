# flow: the board as a supply chain

`python3 run.py` (needs numpy and Pillow) prints the report and writes `out/chip-shock.png`.

The billiard board gets used as a supply chain. Every piece of the board means something real, and the geometry becomes probability arrays, because in a well-mixed billiard the share of wall hits a stretch of wall gets equals its share of the wall's length. So the shape of a table is just a probability table, and the engine runs on that table directly.

## What each piece means

| Board | Real world |
|---|---|
| area (table) | a place that holds stuff: mine, fab, factory, port, warehouse, store |
| ball | one unit in it: a wafer, a module, a car, a container |
| wall | the area's edge; every unit reaches it about once every `dwell` days |
| door (a stretch of wall) | a customer, a route or the open market; its length is that customer's share |
| subdivisions | how many customers or routes an area splits between |
| nested areas | areas whose doors lead into other areas (fab → module maker → car plant → dealers) |
| intake ratio | bill of materials: 10 chips per module, 1 module and 1 steel unit per car |

**What a wall hit is.** A unit reaching the edge ends one of three ways:

- **door:** handed on. A shipment delivered, an order filled, a sale.
- **refused:** the door is there but the other side is full or doesn't want it. That's a glut, or unsold stock.
- **closed:** it hit a shut stretch: no truck, a port shut, a strike. It waits.

Plus **short**: the area wanted to make more but an input ran out. That's the failure that travels downstream.

`cases.py` spells this out case by case (source, factory, port, warehouse, retail, company), including which long-term curve each case follows and whether anything doubles:

- **Factory:** capacity-capped. Output is the scarcest input divided by its ratio.
- **Store:** a buffer. Nothing happens until the stock runs out, then it falls off a cliff.
- **Warehouse:** its orders upstream amplify (the bullwhip effect).
- **Company:** revenue saturates (logistic). The share price moves on the change in expected sales.

## What the report shows

This runs on a hand-built chip-shortage chain. The numbers are made up but realistic (days of stock, lead times, chips per module), not real company data.

**1. A fab fire (FabA at 30% for 110 days).** Six days after the fire, the board runs a copy of itself forward. It says phone sales drop on day 262 unless FabA is back by day 241, and car sales drop on day 283 unless it's back by day 249.

- FabA came back on day 260, so both should drop.
- Phones dropped on day 263 (predicted 262). Company A's cars dropped on day 288 (predicted 283).
- Company B, which gets most of its chips from FabB, was correctly never warned.
- With a 90-day fire (back on day 240) the same deadlines say both should hold, and both held.

**2. Six years of random fab trouble: learn from 3, call shortages 2 months ahead in the 3 unseen.** The target is a store's shelf falling below one normal day of sales.

| Method | Shortages caught | False alarms |
|---|---|---|
| Board forecast | 6/6 | 14 |
| Board + the odds that past troubles outlast the deadline | 2/6 | 8 |
| 1-bit-a-day pattern table | 0/6 | 0 |
| Always say "fine" | 0/6 | 0 |

The board catches every shortage because it knows the buffers. It over-calls because it assumes today's trouble lasts. Pattern matching on bits alone learns nothing useful here: the effect only shows once a buffer runs dry, so it isn't a fixed-lag echo of the input.

**3. Who should move together.** Companies resting on the same troubled source (A and PhoneCo, both on FabA) should move together, and do: observed correlation +0.15. Pairs that share only steady sources barely do (+0.02, +0.06).

**What didn't work:**

- **The curve fitter** (passthrough / buffer / capacity on whole series) finds nothing in this data. The response is a cliff, not a curve.
- **The memory allocation rule** (send to whoever has been shorted most) did slightly worse than a fixed split here: 5.3 vs 4.7 lost days for company A.

## Real data

The engine takes any daily or monthly series, but nothing is wired to a live source yet: the data sites aren't allowed from this environment. The free sources it would use:

- **FRED** (`fred.stlouisfed.org`): industrial production by industry (e.g. semiconductors, motor vehicles), inventories-to-sales ratios, vehicle sales.
- **NY Fed Global Supply Chain Pressure Index.**
- **Census M3:** factory shipments, inventories and orders.
- **SEC EDGAR:** inventories and supplier mentions from filings.
- **Stooq:** daily stock prices.

Each real case needs its numbers filled in: days of stock, lead times, intake ratios and door shares. That is the case-by-case setup.
