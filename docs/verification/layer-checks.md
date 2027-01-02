# Two-material heat and workspace checks

Run `python dev.py bench` to reproduce the 100 comparisons for 24 tools below. Measurements used Linux x86-64 and Python 3.14.11.

For a perfectly bonded profile of area A, resistance is (L₁/k₁ + L₂/k₂)/A. Heat rate P equals the end temperature difference divided by resistance. The interface temperature equals the base temperature minus P L₁/(k₁ A). This solution assumes uniform end temperatures, constant properties and insulated sides.

The reference bracket uses A = 0.0292 m², two lengths of 40 mm, conductivities of 20 and 10 W/(m·K) and end temperatures of 360 and 300 K. The drops are 20 and 40 K. Both sections carry 10,000 W/m², giving 292 W and a join at 340 K. The [interactive case](../../examples/layerheat.json) uses copper and steel with different dimensions and temperatures.

[Python tests](../../tests/test_layer_heat.py) recover flux from temperature differences on both sides of the join for equal, forward and reversed temperatures across four splits. They also check exported wedge ownership and conductivity. [Browser tests](../../web/tests/wedge-heat.spec.ts) convert an existing solid, choose a metal, enter a custom value, inspect the interface and reload the case. These mathematical checks do not validate real contact conditions.

| Solver | Reference | Error | Tolerance | Unit |
| --- | --- | --- | --- | --- |
| heat | Linear midpoint | 0 | 1e-09 | K |
| heat | Quadratic midpoint | 0 | 1e-09 | K |
| heat | Robin surface | 5.68434e-14 | 1e-09 | K |
| plate | Insulated strip | 0 | 1e-09 | K |
| plate | Sine source, 21 × 21 | 0.00186709 | 0.002 | K |
| beam | Simply supported · Point | 0 | 1e-12 | m |
| beam | Simply supported · Uniform | 0 | 1e-12 | m |
| beam | Cantilever · Point | 0 | 1e-12 | m |
| beam | Cantilever · Uniform | 0 | 1e-12 | m |
| elastic | Axial extension | 2.71051e-20 | 1e-13 | m |
| elastic | Uniform X stress | 1.76951e-08 | 1e-05 | Pa |
| elastic | Pure bending, 32 × 8 | 1.4649e-06 | 1.92e-06 | m |
| brayton | 2× compression temperature | 7.10543e-15 | 1e-09 | % |
| brayton | Net work at 50% efficiency | 0 | 1e-06 | J/kg |
| transient | Isothermal limit | 0 | 1e-10 | K |
| transient | Sine decay at 40 s | 0.0748745 | 0.08 | K |
| vibration | Quarter period | 6.12323e-17 | 1e-12 | m |
| vibration | Critical decay | 0 | 1e-12 | m |
| vibration | Overdamped decay | 1.11022e-16 | 1e-12 | m |
| forced | Undamped resonance | 3.13083e-14 | 1e-11 | m |
| forced | Off-resonance from rest | 1.34337e-14 | 1e-11 | m |
| forced | Damped harmonic amplitude | 0 | 1e-11 | m |
| pipe | Laminar at Re 1,000 | 0 | 1e-11 | 1 |
| pipe | Smooth at Re 100,000 | 0 | 1e-11 | 1 |
| network | Series | 1.69407e-21 | 1e-14 | m³/s |
| network | Parallel | 6.77626e-21 | 1e-14 | m³/s |
| network | Bridge | 3.38813e-21 | 1e-14 | m³/s |
| network | Turbulent pair | 2.1684e-19 | 1e-13 | m³/s |
| mesh | L-bracket area by rectangle subtraction | 6.93889e-18 | 1e-12 | m² |
| mesh | L-bracket shared nodes at level 2 | 0 | 0 | 1 |
| mesh | Equilateral triangle quality | 1.11022e-16 | 1e-12 | 1 |
| extrude | L-bracket volume | 2.1684e-19 | 1e-12 | m³ |
| extrude | L-bracket surface | 1.38778e-17 | 1e-12 | m² |
| extrude | L-bracket centroid X | 1.38778e-17 | 1e-12 | m |
| extrude | L-bracket centroid Y | 1.38778e-17 | 1e-12 | m |
| extrude | L-bracket centroid Z | 0 | 1e-12 | m |
| extrude | Outward face normals | 0 | 1e-12 | 1 |
| thermal3d | Brick tensile stress | 4.28408e-08 | 0.01 | Pa |
| thermal3d | Brick axial elongation | 2.04982e-19 | 1e-12 | m |
| thermal3d | Free thermal expansion | 2.31748e-18 | 1e-11 | m |
| thermal3d | Restrained thermal stress | 6.67572e-06 | 0.01 | Pa |
| thermal3d | Cooling slab mean at 60 s | 0.565278 | 0.65 | K |
| thermal3d | Two-stage DC energy | 0 | 1e-07 | J |
| thermal3d | Stored plus removed heat | 1.81899e-12 | 1e-07 | J |
| thermal3d | DC to heat transfer | 0 | 1e-08 | W |
| thermal3d | DC heated slab peak | 0 | 1e-09 | K |
| thermal3d | Two layers in series | 7.88702e-12 | 1e-09 | W |
| thermal3d | First slice temperature | 1.7053e-13 | 1e-09 | K |
| thermal3d | Two layers with contact | 5.20828e-12 | 1e-09 | W |
| thermal3d | Surface temperature jump | 1.7053e-13 | 1e-09 | K |
| thermal3d | Interface power balance | 4.66827e-12 | 1e-09 | W |
| thermal3d | End film heat loss | 1.42109e-13 | 1e-09 | W |
| thermal3d | End film surface temperature | 5.68434e-14 | 1e-09 | K |
| thermal3d | Film power balance | 8.10019e-13 | 1e-09 | W |
| thermal3d | Uniform slab peak | 5.68434e-14 | 1e-09 | K |
| thermal3d | Two heaters through contact | 3.9968e-14 | 1e-09 | W |
| thermal3d | Copper end loss | 4.26326e-14 | 1e-09 | W |
| thermal3d | Steel end loss | 3.19744e-14 | 1e-09 | W |
| electric3d | Series current | 7.95808e-12 | 1e-08 | A |
| electric3d | Steel Joule loss | 5.25802e-13 | 1e-09 | W |
| electric3d | Brass Joule loss | 5.31131e-13 | 1e-09 | W |
| electric3d | Hollow steel conductor | 2.84217e-14 | 1e-08 | A |
| electric3d | Ohmic dissipation | 4.16334e-17 | 1e-10 | W |
| mass3d | Solid prism mass | 2.22045e-16 | 1e-12 | kg |
| mass3d | Prism centre X | 4.16334e-17 | 1e-12 | m |
| mass3d | Centroidal inertia X | 2.1684e-19 | 1e-12 | kg·m² |
| thermal2d | Conduction and film in series | 3.9968e-15 | 1e-09 | W |
| thermal2d | Ambient equilibrium | 0 | 1e-09 | K |
| thermal2d | Generated heat removed by films | 6.21725e-15 | 1e-09 | W |
| thermal2d | Linear temperature patch | 1.7053e-13 | 1e-09 | K |
| thermal2d | Fourier flux vector | 1.18234e-11 | 1e-07 | W/m² |
| thermal2d | Cold edge removes 4 W | 9.76996e-15 | 1e-10 | W |
| fin | Adiabatic tip at mL = ln 2 | 0 | 1e-10 | K |
| fin | Pin base heat rate | 0 | 1e-10 | W |
| fin | Zero tip heat rate | 0 | 1e-12 | W |
| insulation | Equal resistances, surface | 0 | 1e-10 | K |
| insulation | Equal resistances, rate | 5.68434e-14 | 1e-10 | W |
| insulation | Flux at inner radius | 1.13687e-13 | 1e-10 | W/m² |
| torsion | Solid shaft outer shear | 2.32831e-10 | 1e-07 | Pa |
| torsion | Solid shaft twist | 0 | 1e-12 | rad |
| torsion | Shear at half radius | 1.16415e-10 | 1e-07 | Pa |
| cylinder | Bore hoop for b/a = 2 | 1.86265e-09 | 1e-07 | Pa |
| cylinder | Closed-end equilibrium | 2.32831e-10 | 1e-07 | Pa |
| cylinder | Inner radial traction | 9.31323e-10 | 1e-07 | Pa |
| disk | Annulus bore stress | 2.32831e-10 | 1e-07 | Pa |
| disk | Free outer rim | 0 | 1e-08 | Pa |
| disk | Rim speed | 0 | 1e-12 | m/s |
| annulus | Annular flow integral | 8.13152e-20 | 1e-14 | m³/s |
| annulus | Velocity at r = 15 mm | 1.66533e-16 | 1e-12 | m/s |
| annulus | Pressure and wall drag | 0 | 1e-11 | N |
| wedgeheat | Linear depth field | 0 | 1e-09 | K |
| wedgeheat | Fourier vector | 0 | 1e-07 | W/m² |
| wedgeheat | Signed end powers | 0 | 1e-08 | W |
| wedgeheat | Uniform source midplane | 0 | 1e-08 | K |
| wedgeheat | Uniform source exit powers | 0 | 1e-07 | W |
| wedgeheat | Cooled cube midplane mean | 0.425803 | 0.45 | K |
| wedgeheat | Side convection and reactions | 2.84217e-13 | 1e-08 | W |
| layerheat | Bond temperature | 0 | 1e-09 | K |
| layerheat | Series heat rate | 5.68434e-14 | 1e-09 | W |
| layerheat | Total resistance | 2.77556e-17 | 1e-09 | K/W |
