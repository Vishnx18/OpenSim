# Heated multi-material assemblies

All 72 numerical comparisons across 21 tools passed with CPython 3.14.11 on Linux x86-64. Run `python dev.py bench` to repeat the [measurements](assembly-measurements.txt). See the [equations](../theory.md#internal-heating-by-section), [solver tests](../../tests/test_heating.py) and [browser workflows](../../web/tests/heating.spec.ts).

## Analytical checks

A 100 mm steel slab, 80 × 80 mm in cross section, generates 128 W with both ends held at 100 °C. Each end removes 64 W. With conductivity 50 W/(m·K), the continuous maximum is **105 °C** at mid-length. The finite-volume scheme overestimates temperatures at cell centres by 0.3125, 0.078125 and 0.0347222 K for 4, 8 and 12 cells along the slab. The tests check this offset within 10⁻⁹ K and the linear axial flux within 10⁻⁷ W/m². On these even grids, the centre offset happens to cancel the sampling distance from the true peak. Agreement of the maxima alone would miss this error.

For two blocks with insulated sides let R₁ and R₂ be their length divided by conductivity and cross-sectional area. Let R꜀ be contact resistance per unit area divided by area. Integrating the parabolic temperature in each part yields the signed power crossing the join from left to right.

    Q = (Tₗ − Tᵣ + P₁ R₁/2 − P₂ R₂/2) / (R₁ + R꜀ + R₂)

For 100 mm of copper generating 80 W and 200 mm of steel generating 20 W, both ends at 300 K, area 0.0032 m² and R″ = 0.00075 m²·K/W, Q is **−6 W**. The left bath removes 86 W and the right removes 14 W. The tests also reverse the end temperature difference and check the interface jump Q R꜀ on three grids.

## Spatial examples

Each case uses three 20 °C fluid baths and two resistive joins. Axial powers are positive to the right. The final column is the absolute difference between prescribed internal power and the sum of film losses. The thermal model uses constant illustrative properties.

| Case | Grid | Hottest cell (°C) | Join 1 (W) | Join 2 (W) | Imbalance (W) |
| --- | --- | ---: | ---: | ---: | ---: |
| [60 W Nichrome](../cases/nichrome-heater.json) | Coarse | 41.17460 | −34.12351 | 25.87649 | 4.55 × 10⁻¹³ |
| | Medium | 40.68248 | −33.66897 | 26.33103 | 5.76 × 10⁻¹² |
| | Fine | 40.53587 | −33.53625 | 26.46375 | 1.42 × 10⁻¹² |
| [100 W dual](../cases/dual-heater.json) | Coarse | 53.68598 | 8.25430 | −39.82900 | 1.26 × 10⁻¹² |
| | Medium | 53.50943 | 8.26412 | −39.85499 | 6.25 × 10⁻¹³ |
| | Fine | 53.45413 | 8.26580 | −39.86091 | 2.13 × 10⁻¹³ |

For the first assembly the hottest section is Nichrome. The sampled peak changes by 0.147 K from Medium to Fine. In the second assembly the channel runs hottest and the peak changes by 0.055 K. The unheated copper receives heat from both ends and loses it through its top surface. A small conservation residual says little about local discretisation errors or the accuracy of prescribed material constants.

Additional local runs covered the 36 ordered pairs of standard profiles and the 36 ordered pairs of materials using mixed fixed ends and top cooling. The maximum section balance error was 1.80 × 10⁻¹³ W. Eight blocks on Fine with 13,824 occupied cells, seven contact resistances and 360 W total gave a maximum section balance error of 1.43 × 10⁻¹² W.

## All live comparisons

Errors are absolute and rounded to four significant digits. A unit of 1 denotes a count or dimensionless quantity.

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
| thermal3d | Uniform slab peak | 5.684e-14 | 1e-09 | K |
| thermal3d | Two heaters through contact | 3.997e-14 | 1e-09 | W |
| thermal3d | Copper end loss | 4.263e-14 | 1e-09 | W |
| thermal3d | Steel end loss | 3.197e-14 | 1e-09 | W |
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
