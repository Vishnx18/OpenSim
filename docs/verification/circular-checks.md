# Circular parts and convective cooling

The 21 tools passed 62 numerical reference comparisons with CPython 3.14.11 on Linux x86-64. The [benchmark output](twenty-one-tools.txt) records numerical library versions, diagnostics, timings and refinement studies. Run `python dev.py bench` to reproduce the measurements. See [assumptions and equations](../theory.md) for the scope of each solution.

## Convection on a sketch

The verification strip is 200 × 100 × 10 mm. With conductivity 10 W/(m·K), the 200 mm conduction path has 20 K/W resistance. At the far end, a 50 W/(m²·K) film over 0.001 m² adds another 20 K/W. A fixed 100 °C end and 20 °C air give 2 W and a surface temperature of 60 °C. Tests check both polygon windings at levels 0 through 4. With the four edges exposed to the same ambient and no other loads the exact solution is constant. Adding 20,000 W/m³ of generation requires 4 W to leave the edges.

The [split-cooling example](../cases/split-cooling.json) divides an 80 mm side of a bracket into two 40 mm lengths. Air at 15 °C and coefficients of 120 and 65 W/(m²·K) remove 3.72821 W and 2.02818 W respectively, a total of 5.75638 W at level 2. The [thermal tests](../../tests/test_thermal2d.py) independently integrate the exported edge temperatures by physical position. They also check oppositely signed heat rates with different ambient temperatures and rejection of invalid coefficients.

## Six analytical models

The [circular model tests](../../tests/test_circular.py) use independent identities and numerical integration in addition to the built-in reference cases.

| Model | Additional check |
| --- | --- |
| Pin fin | Integrate sidewall heat transfer for heating, cooling and equilibrium. Test a large mL to check overflow protection. |
| Insulation | Vary the outer radius on either side of k/h and check conservation of radial power. |
| Shaft torsion | Integrate 2πr²τ across the radius to recover a negative applied torque for solid and bored shafts. |
| Cylinder | Check equal-pressure hydrostatic stress and integrate the circumferential stress under external pressure. |
| Annular disk | Check the centrifugal force on a half-disk against tensile force on the cut. Doubling speed must quadruple stress. |
| Annular flow | Integrate 2πru across three gaps and check opposing shear signs and no slip. |

The [browser tests](../../web/tests/circular.spec.ts) change model fields, verify linked plots, exercise the 3D cutaway and read binary STL files. Exported volume is compared with the analytical volume of the complete part to 0.08% relative tolerance. A regular 96-sided polygon has approximately 0.0714% less area than the ideal circle. The drawings represent the selected analytical fields. No fatigue, instability, failure, manufacturing or safety review has been performed.

## Numerical references

Values below are absolute errors rounded to four significant digits. A unit of 1 denotes a count or dimensionless quantity.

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
