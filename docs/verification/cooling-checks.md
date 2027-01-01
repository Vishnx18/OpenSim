# Surface cooling verification

All 68 numerical comparisons across 21 tools passed with CPython 3.14.11 on Linux x86-64. Use `python dev.py bench` to repeat the [measurements](cooling-measurements.txt). See [equations](../theory.md#surface-convection), [numerical tests](../../tests/test_cooling.py) and [browser tests](../../web/tests/cooling.spec.ts).

## A block with one cooled end

The [steel block](../cases/end-film.json) has length 0.1 m, conductivity 50 W/(m·K) and area 0.0064 m². Each of the solid and the 500 W/(m²·K) film contributes 0.3125 K/W. With 100 °C at the fixed end and 20 °C air, the exact flow is 80/0.625 = **128 W** and the surface is at **60 °C**. The three grids returned 128 W within 10⁻⁹ W. Tests also swap the cooled end, heat the solid with 180 °C air and check uniform equilibrium at 100 °C. Replacing both ends with different films on two materials recovers the series resistance of the two films, both solids and a resistive join.

## Cooling around a step

The [second case](../cases/cooled-channel.json) joins a full copper block to an aluminium channel. Both sections are 120 mm long. The 80 × 80 mm cross section has a 40 × 60 mm slot in the second section. The exposed copper ledge occupies 2,400 mm². The remaining 4,000 mm² carries contact heat. Top-facing channel walls span 80 mm and front-facing walls span 140 mm including the slot.

| Grid | Fixed end input (W) | Ledge out (W) | Top out (W) | Front out (W) | Right end out (W) | Through join (W) | Absolute imbalance (W) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Coarse | 233.95621 | 39.06368 | 76.69091 | 43.90191 | 74.29972 | 194.89253 | 1.04 × 10⁻¹¹ |
| Medium | 234.67279 | 38.85597 | 77.22565 | 44.17648 | 74.41469 | 195.81681 | 5.17 × 10⁻¹² |
| Fine | 234.83365 | 38.80205 | 77.34600 | 44.23614 | 74.44945 | 196.03160 | 1.76 × 10⁻¹¹ |

The tests sum h(Tₛ − T∞) over each analytically known area, check Fourier flux from the cell centre to the surface, and compare the channel losses to the power crossing the join. The input power changes by 0.717 W then 0.161 W between successive grids. The small imbalance measures conservation. Errors near corners can remain significant even when power balances.

Additional local checks compared face areas from profile masks against all 36 ordered combinations of standard parts. An eight-block run exercised 13,824 cells. Alternating tube and I-beam profiles exercised the maximum 48 cooling groups with 7,056 exposed faces. Local tests do not establish physical accuracy of the prescribed film coefficients or certify engineering use.

## All live comparisons

Errors are absolute, rounded to four significant digits. A unit of 1 denotes a count or a dimensionless quantity.

| Tool | Comparison | Error | Tolerance | Unit |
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
| thermal3d | Two layers in series | 7.887e-12 | 1e-09 | W |
| thermal3d | First slice temperature | 1.705e-13 | 1e-09 | K |
| thermal3d | Two layers with contact | 5.208e-12 | 1e-09 | W |
| thermal3d | Surface temperature jump | 1.705e-13 | 1e-09 | K |
| thermal3d | Interface power balance | 4.668e-12 | 1e-09 | W |
| thermal3d | End film heat loss | 1.421e-13 | 1e-09 | W |
| thermal3d | End film surface temperature | 5.684e-14 | 1e-09 | K |
| thermal3d | Film power balance | 8.1e-13 | 1e-09 | W |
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
