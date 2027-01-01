# One-way DC heating in a 3D assembly

The 21 tools passed all 77 comparisons below on CPython 3.14.11 with Linux x86-64. Run `python dev.py bench` from the checkout to reproduce the [raw measurements](joule-measurements.txt), including all three mesh levels. Run `python dev.py verify` for the automated checks. These are numerical checks of the model with illustrative material properties. They give no rating for a physical device.

## Independent predictions

For two 100 mm bars in series with 10 × 10 mm cross-section, steel and brass have resistances 1/6000 Ω and 1/15000 Ω. At 70 mV the current is 300 A. The expected losses I²R are 15 W and 6 W. Reversing voltage reverses the current while leaving both losses positive. Zero bias makes both losses vanish.

An 80 mm steel cube at 40 mV with both ends at 300 K and insulated sides has 768 W of uniform generation. For σ = 6 × 10⁶ S/m and k = 50 W/(m·K), the peak rise σΔV²/(8k) is 24 K. The discrete peak and total matched the exact values on the reference mesh. For this slab with an even cell count, the centre sampling error cancels the half-cell boundary discretization offset at the two hottest cells. The entire field still has discretization error.

## Copper and Nichrome bridge

The [DC case](../cases/bridge-dc.json) applies 0.04 V across three 80 mm sections. The Nichrome middle section occupies half the envelope height. Both thermal cases use exactly the same computed cell sources. The [fixed cases](../cases/bridge-heating.json) use two 20 °C end faces. The [film cases](../cases/bridge-cooled.json) use two thermal contact resistances and convection at both ends and on the upper Nichrome face.

| Grid | Current (A) | Total (W) | Nichrome (W) | Fixed peak (°C) | Film peak (°C) | Relative DC power error |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Coarse | 1424.837 | 56.99348 | 55.83510 | 37.0318 | 39.2134 | 2.28e-13 |
| Medium | 1425.645 | 57.02580 | 55.89861 | 37.0189 | 39.5648 | 5.79e-14 |
| Fine | 1425.833 | 57.03330 | 55.91339 | 37.0159 | 39.6237 | 1.91e-12 |

On Medium, each copper end generates 0.563595 W. Each fixed end removes 28.512902 W. With films, the three outward powers are 18.341919, 21.307000 and 17.376885 W. The Medium to Fine change in the film peak is about 0.059 K. A small energy residual by itself gives no bound on local peak error.

[Solver tests](../../tests/test_joule.py) reconstruct individual face currents from the potentials, allocate I²R by half cell and integrate the downloaded VTU field. They check unequal lengths and a custom profile, voltage reversal, zero voltage, geometry edits, mutually exclusive sources, heat balance and limits. [Browser tests](../../web/tests/joule.spec.ts) compare the two cell arrays exactly, reopen the saved source, check mobile widths and preserve films and contacts in an editable averaged copy.

A separate sweep at 1 mV with top cooling, fixed ends and finite thermal contacts checked all 36 ordered profile pairs and 36 material pairs. The largest section balance discrepancy was 4.33e-15 W. An eight-block Fine assembly with 13,824 cells also passed. The production relative power tolerance is 1e-7. The [method](../theory.md#dc-losses-as-a-heat-source) uses constant conductivities and ideal electrical joins.

## Numerical comparisons by solver

| Tool | Comparison | Absolute error | Tolerance | Unit |
| --- | --- | ---: | ---: | --- |
| heat | Linear midpoint | 0 | 1e-09 | K |
| heat | Quadratic midpoint | 0 | 1e-09 | K |
| heat | Robin surface | 5.684e-14 | 1e-09 | K |
| plate | Insulated strip | 0 | 1e-09 | K |
| plate | Sine source, 21 × 21 | 0.001867 | 0.002 | K |
| beam | Simply supported · Point | 0 | 1e-12 | m |
| beam | Simply supported · Uniform | 0 | 1e-12 | m |
| beam | Cantilever · Point | 0 | 1e-12 | m |
| beam | Cantilever · Uniform | 0 | 1e-12 | m |
| elastic | Axial extension | 2.711e-20 | 1e-13 | m |
| elastic | Uniform X stress | 1.77e-08 | 1e-05 | Pa |
| elastic | Pure bending, 32 × 8 | 1.465e-06 | 1.92e-06 | m |
| brayton | 2× compression temperature | 7.105e-15 | 1e-09 | % |
| brayton | Net work at 50% efficiency | 0 | 1e-06 | J/kg |
| transient | Isothermal limit | 0 | 1e-10 | K |
| transient | Sine decay at 40 s | 0.07487 | 0.08 | K |
| vibration | Quarter period | 6.123e-17 | 1e-12 | m |
| vibration | Critical decay | 0 | 1e-12 | m |
| vibration | Overdamped decay | 1.11e-16 | 1e-12 | m |
| forced | Undamped resonance | 3.131e-14 | 1e-11 | m |
| forced | Off-resonance from rest | 1.343e-14 | 1e-11 | m |
| forced | Damped harmonic amplitude | 0 | 1e-11 | m |
| pipe | Laminar at Re 1,000 | 0 | 1e-11 | 1 |
| pipe | Smooth at Re 100,000 | 0 | 1e-11 | 1 |
| network | Series | 1.694e-21 | 1e-14 | m³/s |
| network | Parallel | 6.776e-21 | 1e-14 | m³/s |
| network | Bridge | 3.388e-21 | 1e-14 | m³/s |
| network | Turbulent pair | 2.168e-19 | 1e-13 | m³/s |
| mesh | L-bracket area by rectangle subtraction | 6.939e-18 | 1e-12 | m² |
| mesh | L-bracket shared nodes at level 2 | 0 | 0 | 1 |
| mesh | Equilateral triangle quality | 1.11e-16 | 1e-12 | 1 |
| thermal3d | DC to heat transfer | 0 | 1e-08 | W |
| thermal3d | DC heated slab peak | 0 | 1e-09 | K |
| thermal3d | Two layers in series | 7.887e-12 | 1e-09 | W |
| thermal3d | First slice temperature | 1.705e-13 | 1e-09 | K |
| thermal3d | Two layers with contact | 5.208e-12 | 1e-09 | W |
| thermal3d | Surface temperature jump | 1.705e-13 | 1e-09 | K |
| thermal3d | Interface power balance | 4.668e-12 | 1e-09 | W |
| thermal3d | End film heat loss | 1.421e-13 | 1e-09 | W |
| thermal3d | End film surface temperature | 5.684e-14 | 1e-09 | K |
| thermal3d | Film power balance | 8.1e-13 | 1e-09 | W |
| thermal3d | Uniform slab peak | 5.684e-14 | 1e-09 | K |
| thermal3d | Two heaters through contact | 3.997e-14 | 1e-09 | W |
| thermal3d | Copper end loss | 4.263e-14 | 1e-09 | W |
| thermal3d | Steel end loss | 3.197e-14 | 1e-09 | W |
| electric3d | Series current | 7.958e-12 | 1e-08 | A |
| electric3d | Steel Joule loss | 5.258e-13 | 1e-09 | W |
| electric3d | Brass Joule loss | 5.311e-13 | 1e-09 | W |
| electric3d | Hollow steel conductor | 2.842e-14 | 1e-08 | A |
| electric3d | Ohmic dissipation | 4.163e-17 | 1e-10 | W |
| mass3d | Solid prism mass | 2.22e-16 | 1e-12 | kg |
| mass3d | Prism centre X | 4.163e-17 | 1e-12 | m |
| mass3d | Centroidal inertia X | 2.168e-19 | 1e-12 | kg·m² |
| thermal2d | Conduction and film in series | 3.997e-15 | 1e-09 | W |
| thermal2d | Ambient equilibrium | 0 | 1e-09 | K |
| thermal2d | Generated heat removed by films | 6.217e-15 | 1e-09 | W |
| thermal2d | Linear temperature patch | 1.705e-13 | 1e-09 | K |
| thermal2d | Fourier flux vector | 1.182e-11 | 1e-07 | W/m² |
| thermal2d | Cold edge removes 4 W | 9.77e-15 | 1e-10 | W |
| fin | Adiabatic tip at mL = ln 2 | 0 | 1e-10 | K |
| fin | Pin base heat rate | 0 | 1e-10 | W |
| fin | Zero tip heat rate | 0 | 1e-12 | W |
| insulation | Equal resistances, surface | 0 | 1e-10 | K |
| insulation | Equal resistances, rate | 5.684e-14 | 1e-10 | W |
| insulation | Flux at inner radius | 1.137e-13 | 1e-10 | W/m² |
| torsion | Solid shaft outer shear | 2.328e-10 | 1e-07 | Pa |
| torsion | Solid shaft twist | 0 | 1e-12 | rad |
| torsion | Shear at half radius | 1.164e-10 | 1e-07 | Pa |
| cylinder | Bore hoop for b/a = 2 | 1.863e-09 | 1e-07 | Pa |
| cylinder | Closed-end equilibrium | 2.328e-10 | 1e-07 | Pa |
| cylinder | Inner radial traction | 9.313e-10 | 1e-07 | Pa |
| disk | Annulus bore stress | 2.328e-10 | 1e-07 | Pa |
| disk | Free outer rim | 0 | 1e-08 | Pa |
| disk | Rim speed | 0 | 1e-12 | m/s |
| annulus | Annular flow integral | 8.132e-20 | 1e-14 | m³/s |
| annulus | Velocity at r = 15 mm | 1.665e-16 | 1e-12 | m/s |
| annulus | Pressure and wall drag | 0 | 1e-11 | N |
