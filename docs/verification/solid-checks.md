# Live reference checks · 3D assemblies

The 14 tools passed 38 reference comparisons on Linux x86-64 using CPython 3.14.11. Errors here are absolute and rounded to four significant digits. See [raw measurements](fourteen-tools.txt) for full precision and [theory](../theory.md) for assumptions. A unit of 1 means a dimensionless quantity or count.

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
