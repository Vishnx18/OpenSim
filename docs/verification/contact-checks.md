# Thermal contact verification

All 65 live numerical references across 21 tools passed on CPython 3.14.11, Linux x86-64. Run `python dev.py bench` to reproduce the [measurements](contact-measurements.txt). See the [model assumptions](../theory.md#thermal-contact), [tests](../../tests/test_contacts.py) and [browser workflow](../../web/tests/contact.spec.ts).

## Uniform cross section

The built-in reference uses a 100 mm copper block at 400 W/(m·K), a 200 mm steel block at 50 W/(m·K), a shared area of 0.0032 m² and end temperatures of 400 K and 300 K. With R″ = 0.00075 m²·K/W, the area-specific series resistance is 0.005 m²·K/W. The predicted heat flow is 64 W. The left surface is 395 K and the right surface 380 K. The live checks compare end flow to 64 W, the difference of independently reconstructed surface temperatures to 15 K and the signed sum of all interface face rates to the inlet power.

The editable [two-block preset](../cases/contact.json) uses two 120 mm blocks, 0.0064 m² area, R″ = 0.0005 m²·K/W and an 80 K end difference. Its exact resistance is 0.5 K/W. All three grids recovered **160 W** and a **12.5 K** jump within 2 × 10⁻¹¹ W and 10⁻¹² K respectively. At zero contact resistance the exact flow increases to 189.62963 W. The tests check the two surfaces at every shared face, reversal, zero driving temperature, omitted and explicit ideal resistance, the near-ideal limit, seven joins in series, invalid inputs and isolation from other analyses.

## Changes in shape

The [stepped assembly](../cases/stepped-contact.json) has a copper block, an aluminium channel and a steel tube. Both overlaps occupy 10 of the 16 profile squares, each covering 0.004 m² in total. Resistances are 0.00025 and 0.0007 m²·K/W respectively. Independent checks reconstruct heat flux from the two adjacent cell temperatures and their surface temperatures using Fourier's law, then integrate over the occupied overlap only. At every resolution, each of the three integrated estimates (left, contact and right) agreed with the inlet within a relative tolerance of 10⁻⁹.

| Grid | Heat flow (W) | Join 1 jump (K) | Join 2 jump (K) | Largest relative power imbalance |
| --- | ---: | ---: | ---: | ---: |
| Coarse | 120.38859 | 7.52429 | 21.06800 | 2.10 × 10⁻¹⁴ |
| Medium | 121.14834 | 7.57177 | 21.20096 | 1.19 × 10⁻¹³ |
| Fine | 121.34693 | 7.58418 | 21.23571 | 9.78 × 10⁻¹⁴ |

The change in total power drops from 0.760 W to 0.199 W as the mesh is refined. These observations do not bound the continuum error or certify local flux peaks near corners. Contact resistance and other properties must be supplied independently. The model assumes steady conduction, fixed end temperatures, insulated sides and one uniform resistance per join.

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
