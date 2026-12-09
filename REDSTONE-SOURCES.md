# Signal system research sources (Java Edition redstone)

Collected 2026-12-09 by a research agent. The agent opened every link below, but it read summaries, so large pages were only partly read.
Numbers are from the pages named. Nothing here was checked in-game.

## Ticks and update order
- https://minecraft.wiki/w/Tick : game-tick phase order, scheduled tick priorities (-3..3), 65,536 cap
- https://minecraft.wiki/w/Block_update : neighbour-changed vs shape updates, direction orders, depth-first
- https://techmcdocs.github.io/pages/GameTick/TileTicks : tile ticks in detail
- https://minecraft.wiki/w/Redstone_mechanics : strong/weak power, conductivity
- https://minecraft.wiki/w/Redstone_circuits : circuit index

## Power and dust
- https://minecraft.wiki/w/Redstone_Dust : connection/pointing, dot vs cross, step up/down, glass and slabs
- https://minecraft.wiki/w/Quasi-connectivity

## Components
- Torch https://minecraft.wiki/w/Redstone_Torch
- Repeater https://minecraft.wiki/w/Redstone_Repeater
- Comparator https://minecraft.wiki/w/Redstone_Comparator
- Observer https://minecraft.wiki/w/Observer
- Piston https://minecraft.wiki/w/Piston
- Slime https://minecraft.wiki/w/Slime_Block
- Lamp https://minecraft.wiki/w/Redstone_Lamp
- Copper bulb https://minecraft.wiki/w/Copper_Bulb
- Note block https://minecraft.wiki/w/Note_Block
- TNT https://minecraft.wiki/w/TNT
- Door https://minecraft.wiki/w/Door
- Bell https://minecraft.wiki/w/Bell
- Dispenser https://minecraft.wiki/w/Dispenser
- Hopper https://minecraft.wiki/w/Hopper
- Daylight detector https://minecraft.wiki/w/Daylight_Detector
- Target https://minecraft.wiki/w/Target
- Tripwire hook https://minecraft.wiki/w/Tripwire_Hook
- Sculk sensor https://minecraft.wiki/w/Sculk_Sensor
- Calibrated sculk sensor https://minecraft.wiki/w/Calibrated_Sculk_Sensor
- Pressure plate https://minecraft.wiki/w/Pressure_Plate
- Button https://minecraft.wiki/w/Button
- Lever https://minecraft.wiki/w/Lever
- Powered rail https://minecraft.wiki/w/Powered_Rail
- Detector rail https://minecraft.wiki/w/Detector_Rail
- Crafter https://minecraft.wiki/w/Crafter
- Lightning rod https://minecraft.wiki/w/Lightning_Rod

## Circuits
- https://minecraft.wiki/w/Tutorial:Zero-ticking
- https://minecraft.wiki/w/Redstone_circuits/Transmission
- https://minecraft.wiki/w/Redstone_circuits/Clock
- https://minecraft.wiki/w/Redstone_circuits/Memory
- https://minecraft.wiki/w/Tutorials/Flying_machines

## Code-level references (method lists, no values)
- https://maven.fabricmc.net/docs/yarn-1.21.3+build.1/net/minecraft/block/RedstoneWireBlock.html
- https://maven.fabricmc.net/docs/yarn-1.21.3+build.1/net/minecraft/world/DefaultRedstoneController.html
- https://maven.fabricmc.net/docs/yarn-1.21.3+build.1/net/minecraft/block/AbstractRedstoneGateBlock.html
- https://maven.fabricmc.net/docs/yarn-1.21.3+build.1/net/minecraft/block/ComparatorBlock.html
- https://maven.fabricmc.net/docs/yarn-1.21.3+build.1/net/minecraft/block/ObserverBlock.html
- https://maven.fabricmc.net/docs/yarn-1.21.3+build.1/net/minecraft/block/piston/PistonHandler.html
- https://gist.github.com/SpaceWalkerRS/25052d03ff956b988c50a75a08619545 (experimental wire evaluator, 24w33a)

## Key numbers used in Glowwire
| Thing | Value |
|---|---|
| game tick / redstone tick | 50 ms / 2 game ticks |
| neighbour update order | west, east, down, up, north, south |
| torch delay / burnout | 2 gt / more than 8 turn-offs in 60 gt, retry after 160 gt |
| repeater | 2/4/6/8 gt, locked from the side by a powered diode |
| comparator | 2 gt; compare: rear if sides <= rear else 0; subtract: max(rear - side, 0); bulb lit = 15 |
| observer | 2 gt pulse, strong 15 out the back, no pulse when placed by hand |
| piston | 12 block limit, 2 gt move, QC from the block above; slime and honey never stick together |
| lamp | on instantly, off after 4 gt |
| copper bulb | toggles instantly on a rising edge |
| note block | 25 pitches, pitch = 2^((n-12)/12), needs air above, instrument from block below |
| TNT | fuse 80 gt (10-30 gt when lit by an explosion), power 4 |
| buttons | stone 20 gt, wood 30 gt |
| plates | stone/wood off after 20 gt, weighted after 10 gt; light = ceil(min(n,60)*15/60), heavy = ceil(min(n,640)*15/640) |
| daylight | updates every 20 gt; inverted = 15 - value |
| dust | glass and slabs: signal goes up but not down |

Unverified: the repeater priority (-2 when turning off and -1 when turning on follows the Java code as recalled, and the wiki summary said the opposite). The wire update order under the experimental evaluator is also unverified.
