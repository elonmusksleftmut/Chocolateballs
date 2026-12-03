"""Case by case: what each piece of the board means for each kind of real place, and which long-term
curve its numbers follow. Not everything maps 1:1, so each case says what doubles and what doesn't.

Curves (curves.py fits them; these are the defaults before there's data):
  passthrough  out follows in, scaled, after a fixed delay              (a store selling what arrives)
  buffer       out follows in smoothed; a cut only shows once stock runs out: delay = days of cover
  capacity     out follows in until it hits the area's rate, then flat  (a factory at full tilt)
  bullwhip     each step upstream swings harder than the one below: orders amplify ~1.2-2x per step
  logistic     long-term growth that saturates (a market filling up)
  compounding  long-term growth that keeps doubling (only while nothing caps it)
  decay        stock that spoils or a backlog that clears at a steady fraction a day
"""

CASES = {
    "source": dict(
        what="a mine, a farm, a well, a chip fab: makes from nothing on the board",
        ball="one unit of raw output (a tonne, a barrel, a wafer)",
        door="a buyer's contract; door length = that buyer's share of output",
        refused="buyer's warehouse is full: output piles up at the source (prices soften)",
        closed="the plant can't ship: fire, flood, export ban, strike",
        short="never: a source has no inputs. Its failures are rate cuts",
        subdivisions="number of buyers it splits output between",
        memory="rationing: a short supplier serves whoever it has shorted most, not the biggest buyer",
        curve="capacity", doubles="no: capacity is fixed in the short run, growth is a step when a plant opens"),
    "factory": dict(
        what="turns inputs into a product, e.g. a car plant",
        ball="one finished product",
        door="a distributor or dealer group; length = its share of output",
        refused="dealers are full: finished goods pile up (an inventory glut, discounts follow)",
        closed="no trucks or rail, a port is shut",
        short="an input ran out: the line stops. THIS is the failure that travels downstream",
        subdivisions="number of outlets; the intake ratios are the bill of materials (e.g. 1,000 chips per car)",
        memory="allocating scarce output across dealers evenly",
        curve="capacity", doubles="no: output is the scarcest input / its ratio, capped by line rate"),
    "port": dict(
        what="a port, a rail yard, a shipping lane: a pass-through with a lead time",
        ball="one container",
        door="a route inland",
        refused="inland warehouses are full: containers sit on the dock",
        closed="congestion, a strike, a canal blocked: the share of the wall that's shut",
        short="never: it only moves things",
        subdivisions="number of routes",
        memory="clearing the oldest/most-delayed routes first",
        curve="buffer", doubles="no: it delays, it doesn't multiply"),
    "warehouse": dict(
        what="a distributor or regional warehouse",
        ball="one unit on a shelf",
        door="a store it supplies",
        refused="the store is full", closed="no delivery slots",
        short="nothing on the shelf to send",
        subdivisions="number of stores",
        memory="sending to the store that has been shorted most",
        curve="buffer", doubles="its orders upstream do (bullwhip): it orders more than the rise it sees"),
    "retail": dict(
        what="a dealer or a store: the last area before the market",
        ball="one unit for sale",
        door="the open market; a door hit is a sale",
        refused="nobody wants it today: unsold stock (a demand problem, not a supply one)",
        closed="store shut", short="empty shelves: lost sales",
        subdivisions="markets or regions it sells into",
        memory="(not used: the market isn't rationed)",
        curve="buffer", doubles="sales don't: they're capped by demand. The *gap* (demand - sales) is what to watch"),
    "company": dict(
        what="a listed company: a nested area holding its factories and stores",
        ball="a dollar of expected sales",
        door="its revenue: door hits are sales",
        refused="—", closed="—", short="a supply shortfall in any area inside it",
        subdivisions="its segments",
        memory="—",
        curve="logistic", doubles="revenue growth can compound for a while but saturates; the share price moves on the change in expected door hits, not the level"),
}


def describe(case):
    c = CASES[case]
    return "\n".join(f"  {k:<13} {v}" for k, v in c.items())
