"""A hand-built chip-shortage chain. Dealers run lean (about 30 days of cars, like 2021). The numbers are made up to be the right shape (days of stock,
lead times, chips per module), not taken from any real company. Swap in real numbers per case.

  FabA (chips) --14d--> Tier1 (10 chips/module) --5d--> PlantA (module+steel -> car) --10d--> DealersA -> market
       \\--10d--> PhoneCo (2 chips/phone) --7d--> PhoneStores -> market       \\--> PlantB
  FabB (chips) --14d--> Tier2 (10 chips/module) --5d--> PlantB --10d--> DealersB -> market
  Steel --7d--> PlantA, PlantB

Company A buys all its modules from Tier1 (single source, FabA). Company B buys a quarter of Tier1's
modules plus all of Tier2's (mostly FabB). PhoneCo buys straight from FabA.
"""
from model import Area, Door, Network


def chain(alloc="plain", seed=1, noise=0.15):
    A = [
        Area("FabA", "source", "chips", rate=1200, stock=2400, stock_cap=1200 * 6, dwell=2, alloc=alloc,
             doors=[Door("Tier1", 0.7, 14), Door("PhoneCo", 0.3, 10)]),
        Area("FabB", "source", "chips", rate=400, stock=800, stock_cap=400 * 6, dwell=2, alloc=alloc,
             doors=[Door("Tier2", 1.0, 14)]),
        Area("Steel", "source", "steel", rate=100, stock=200, stock_cap=100 * 6, dwell=2, alloc=alloc,
             doors=[Door("PlantA", 0.55, 7), Door("PlantB", 0.45, 7)]),
        Area("Tier1", "factory", "modules", rate=68, stock=68 * 3, stock_cap=68 * 8, dwell=2, alloc=alloc,
             inputs={"chips": 10}, buffers={"chips": 680 * 30}, buffer_cap={"chips": 680 * 45},
             doors=[Door("PlantA", 0.8, 5), Door("PlantB", 0.2, 5)]),
        Area("Tier2", "factory", "modules", rate=30, stock=60, stock_cap=30 * 8, dwell=2, alloc=alloc,
             inputs={"chips": 10}, buffers={"chips": 300 * 30}, buffer_cap={"chips": 400 * 45},
             doors=[Door("PlantB", 1.0, 5)]),
        Area("PlantA", "factory", "cars", rate=50, stock=100, stock_cap=50 * 6, dwell=2, alloc=alloc,
             inputs={"modules": 1, "steel": 1}, buffers={"modules": 500, "steel": 500}, buffer_cap={"modules": 900, "steel": 900},
             doors=[Door("DealersA", 1.0, 10)]),
        Area("PlantB", "factory", "cars", rate=33, stock=66, stock_cap=33 * 6, dwell=2, alloc=alloc,
             inputs={"modules": 1, "steel": 1}, buffers={"modules": 330, "steel": 330}, buffer_cap={"modules": 600, "steel": 600},
             doors=[Door("DealersB", 1.0, 10)]),
        Area("DealersA", "retail", "cars", rate=1e9, stock=48 * 30, stock_cap=48 * 32, dwell=20, inputs={"cars": 1}, buffers={"cars": 0}, buffer_cap={"cars": 48 * 15},
             doors=[Door(None, 1.0, 0, demand=48)]),
        Area("DealersB", "retail", "cars", rate=1e9, stock=32 * 30, stock_cap=32 * 32, dwell=20, inputs={"cars": 1}, buffers={"cars": 0}, buffer_cap={"cars": 32 * 15},
             doors=[Door(None, 1.0, 0, demand=32)]),
        Area("PhoneCo", "factory", "phones", rate=120, stock=240, stock_cap=120 * 6, dwell=2, alloc=alloc,
             inputs={"chips": 2}, buffers={"chips": 240 * 20}, buffer_cap={"chips": 240 * 40},
             doors=[Door("PhoneStores", 1.0, 7)]),
        Area("PhoneStores", "retail", "phones", rate=1e9, stock=115 * 25, stock_cap=115 * 27, dwell=15, inputs={"phones": 1}, buffers={"phones": 0}, buffer_cap={"phones": 115 * 12},
             doors=[Door(None, 1.0, 0, demand=115)]),
    ]
    return Network(A, seed=seed, noise=noise)
