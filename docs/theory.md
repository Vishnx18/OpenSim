# Model notes · solver versions 1.0.0

All examples use illustrative properties. Numerical tolerances describe comparison with the ideal equations. They do not quantify uncertainty in materials, environments or manufacturing. Input limits are explicit in the catalog.

## Steady conduction

Let x increase from 0 to L (m). Temperature T is in K. Conductivity k (W/m·K) and volumetric generation g (W/m³) are uniform. Ends have equal area, the sides are insulated and radiation is neglected. Flux q (W/m²) is positive along x. The model gives flux per area, without total power.

Energy conservation and Fourier's law give dq/dx = g and q = −kT′. Prescribe T₀ and either T(L)=Tᵣ or q(L)=h[T(L)−Tᵣ], where h is a film coefficient in W/(m²·K) and Tᵣ is ambient for convection. Positive k and at least one prescribed temperature remove the free constant. Pure Neumann data are unsupported.

With spacing d=L/(N−1), the centered stencil is 2Tᵢ−Tᵢ₋₁−Tᵢ₊₁ = gd²/k. The right half cell uses (1+hd/k)Tₙ−Tₙ₋₁ = gd²/(2k)+(hd/k)Tᵣ. Solve the tridiagonal system for T−T₀ with SciPy, then differentiate with centered and second-order one-sided differences. Check |q(L)−q(0)−gL|. For b=0 (fixed) or b=k/h (convection), the continuous solution is

    q₀ = [k(T₀−Tᵣ) − gL(L/2+b)] / (L+b)
    T(x) = T₀ − (q₀ x + g x²/2)/k

This stencil is exact at nodes for these quadratics in exact arithmetic. Interpolation at cell midpoints has absolute error gd²/(8k). Maxima may lie between nodes. The 10,000 K guard applies to sampled temperatures only. Reassess constant properties at large ΔT. See Bergman, Lavine, Incropera & DeWitt, *Fundamentals of Heat and Mass Transfer*, 7th ed., steady one-dimensional conduction.

## Euler–Bernoulli beam

Take x from the left over span L (m), E in Pa, I in m⁴, downward displacement v (m), rotation v′ (rad), sagging moment M (N·m), and internal shear V=M′ (N). EI v″=−M. Reactions are positive upward and external couples counterclockwise. P is the total downward load (N). The uniform option uses intensity P/L (N/m). There is no additional self-weight.

| Supports | Loading | Moment | Peak v |
| --- | --- | --- | --- |
| Simple | Center point | P min(x,L−x)/2 | PL³/(48EI) |
| Simple | Uniform | Px(L−x)/(2L) | 5PL³/(384EI) |
| Left clamp | Tip point | −P(L−x) | PL³/(3EI) |
| Left clamp | Uniform | −P(L−x)²/(2L) | PL³/(8EI) |

Integrate twice using v(0)=0 and either v(L)=0 or v′(0)=0. Enforce continuity of displacement and slope at midspan. Each simple support carries P/2. The fixed end carries P and a couple P times the distance to the resultant. Shear is interior, with both limits at the center point load. The plot samples exact formulas on 100 intervals. There is no mesh convergence parameter. Verify slenderness independently. The span ratio warning above 1% and rejection above 10% are heuristic guardrails. Exclude large rotations, plasticity, shear flexibility, stability, fatigue and failure predictions. See Gere & Goodno, *Mechanics of Materials*, 8th ed., beam deflections.

## Air-standard Brayton

States 1–4 are compressor inlet, compressor outlet, turbine inlet and turbine outlet. Set p₁ in Pa, r=p₂/p₁>1, p₃=p₂, p₄=p₁. Minimum T₁ and maximum T₃ are absolute K. Use constant cp (J/kg·K), k=cp/cv and gas constant R=cp(k−1)/k in the illustrative air band 280–295 J/(kg·K). With f=r^((k−1)/k), T₂=fT₁, T₄=T₃/f. Require T₃−T₂>10⁻⁶ K to resolve positive heat addition.

    w_c = cp(T₂−T₁)       w_t = cp(T₃−T₄)
    q_in = cp(T₃−T₂)      q_out = cp(T₄−T₁)
    w_net = w_t−w_c = q_in−q_out
    η = w_net/q_in = 1−1/f

These are positive work and heat magnitudes in J/kg. Power needs a mass flow rate. Specific volume v=RT/p (m³/kg). Entropy s=cp ln(T/T₁)−R ln(p/p₁) in J/(kg·K) uses s₁=0. Compression and expansion are isentropic with geometrically spaced pressures. Heat transfer is isobaric with linear temperature sampling. Each path has 40 intervals for display only. Neglect pressure losses and variation in cp. No combustion chemistry, liquid water, phase changes or real turbine efficiencies. See Çengel & Boles, *Thermodynamics: An Engineering Approach*, 8th ed., gas power cycles.

## Transient cooling · transient 1.0.0

The rod has length L (m), density ρ (kg/m³), specific heat cp (J/kg·K), conductivity k (W/m·K) and fixed end temperature Tₑ (K). No generation, radiation or side exchange. Let α=k/(ρcp) and u=T−Tₑ. The initial rise A sin(πx/L) has amplitude A in K. Separation of variables gives

    uₜ = αuₓₓ
    u(x,t) = A sin(πx/L) exp(−απ²t/L²).

With spacing h and step Δt, r=αΔt/h². Solve (1+2r)uᵢⁿ⁺¹−r(uᵢ₋₁ⁿ⁺¹+uᵢ₊₁ⁿ⁺¹)=uᵢⁿ for the interior using one banded Cholesky factorization. Backward Euler is first order in time and centered differences are second order in space. The time limit αΔtπ²/L² ≤ 1 is an accuracy guard. Stability alone gives no error guarantee.

The discrete heat removed per area (J/m²) sums kΔt(u₁+uₙ₋₂)/h at new time levels. Compare with ρcp h times the sum of lost interior temperature rise. The plotted final flux uses second-order derivatives, positive rightward. Eleven field snapshots share the initial color scale. The final maximum error compares all nodes with the analytic solution. See LeVeque, *Finite Difference Methods for Ordinary and Partial Differential Equations*, diffusion equations.

## Linear free vibration · vibration 1.0.0

A single mass m (kg) moves rightward by x (m) from equilibrium against stiffness k (N/m) and viscous damping c (N·s/m). With ω=√(k/m), ζ=c/(2mω) and a=ζω, the solution to mx″+cx′+kx=0 is

    x = x₀ C + (v₀+a x₀) S
    v = v₀ C − (a v₀ + ω² x₀) S.

For ζ<1 take b=ω√(1−ζ²), C=e⁻ᵃᵗ cos(bt), S=e⁻ᵃᵗ sin(bt)/b. At critical damping use C=e⁻ᵃᵗ and S=tC. For ζ>1 take b=ω√(ζ²−1) and use cosh and sinh instead, evaluated via decaying exponentials to avoid overflow. The undamped frequency is ω/(2π) Hz. Mechanical energy (mv²+kx²)/2 has derivative −cv². Curves sample the closed form. The schematic scales displacement by the sampled peak. It does not represent physical clearance. Excludes excitation, friction, nonlinearity and other modes. See Inman, *Engineering Vibration*, free vibration.

## Circular pipe friction · pipe 1.0.0

For mean speed U (m/s), length L, internal diameter D, absolute roughness ε (all m), density ρ (kg/m³) and dynamic viscosity μ (Pa·s), define Re=ρUD/μ. Assume fully developed single-phase incompressible Newtonian flow in a horizontal straight pipe. Darcy friction loss is Δp=f(L/D)ρU²/2 (Pa). Wall shear magnitude is ΔpD/(4L), flow Q=πD²U/4 and hydraulic power ΔpQ (W). The diagram references inlet pressure, without an absolute pressure prediction.

- For Re≤2000 use f=64/Re and u(y)=2U[1−(2y/D)²] on −D/2≤y≤D/2.
- Reject 2000<Re<4000. For 4000≤Re≤10⁷ and ε/D≤0.05 solve y+2 log₁₀[ε/(3.7D)+2.51y/Re]=0 for y=1/√f using Brent's method on [1,30] with absolute tolerance 10⁻¹². The displayed residual measures the equation error. Hydraulic predictions retain empirical correlation uncertainty.

Entrance length warnings are heuristics. Excludes fittings, elevation head, cavitation, pump efficiency and compressibility. See Colebrook (1939), *Turbulent Flow in Pipes, with Particular Reference to the Transition Region between the Smooth and Rough Pipe Laws*, and White, *Fluid Mechanics*, viscous flow in ducts.

## Harmonic excitation · forced 1.0.0

Let ωₙ=√(k/m), fₙ=ωₙ/(2π), r=f/fₙ and θ=ωₙt. For the same linear spring, mass and viscous damper used in free vibration, apply F cos(2πft) newtons from t=0. Rightward is positive. Write u=(F/k)cos(rθ) and w=(F/k)sin(rθ). With derivatives taken with respect to θ the four-state equation is

    x′ = v/ωₙ
    (v/ωₙ)′ = −x − 2ζ(v/ωₙ) + u
    u′ = −r w
    w′ = r u.

Advance by the matrix exponential of this constant generator times Δθ. This includes the specified initial displacement and velocity even at exact resonance. The drive diagnostic compares ku with the direct cosine evaluation. Sampling uses at least 40 intervals per natural and forcing period, subject to the time-window limit. A sampled peak can miss an extremum between samples.

For positive damping the limiting response is X cos(2πft−φ). Substitution into the equation of motion gives

    X = (F/k) / hypot(1−r², 2ζr)
    φ = atan2(2ζr, 1−r²).

Differentiating the squared denominator gives a positive-frequency maximum at r=√(1−2ζ²) only when ζ<1/√2. The sweep includes this peak and r=1. It covers 0≤r≤3 even when the chosen drive lies outside the sweep. Near-zero positive damping below 10⁻⁸ is excluded to limit numerical sensitivity. At zero damping the initial motion persists. At r=1 the response from rest is F t sin(ωₙt)/(2mωₙ). The time trace remains finite over any finite interval, and the long-time amplitude diverges. See Inman, *Engineering Vibration*, harmonic excitation.

## Rectangular plate · plate 1.0.0

Use width W and height H in metres with a lower-left origin, constant conductivity k and no loss through the broad faces. Prescribe left and right temperatures. The top and bottom have a common fixed temperature or zero normal flux. Steady conservation with volumetric generation g in W/m³ gives −k∇²T=g and q=−k∇T. Choose g=G or g=G sin(πx/W)sin(πy/H).

Integrate over one rectangular cell per unit thickness. Across a vertical interior face the outward rate is k Δy (T_cell−T_neighbor)/Δx. For a prescribed face replace the neighbor temperature by the boundary value and use Δx/2. Insulated faces contribute zero. Swap x and y for horizontal faces. The four outward rates sum to g_center Δx Δy. A sparse direct solve gives the temperature rise above the left boundary.

Summing all cells cancels internal face fluxes. Compare net outward boundary heat with the discrete source integral in W/m. This balance tests conservation separately from spatial accuracy. Flux maps average the two signed faces for each component. Discontinuous corner data can give mesh-dependent local fluxes. Extrema exclude boundary faces. Profiles use the central cell row or column, choosing the higher coordinate for even counts.

For equal fixed edges T₀ and the sine source, direct differentiation gives

    T = T₀ + G sin(πx/W) sin(πy/H) / [kπ²(W⁻² + H⁻²)].

For a source-free plate with insulated top and bottom, T=T_left+(T_right−T_left)x/W. See Versteeg and Malalasekera, *An Introduction to Computational Fluid Dynamics: The Finite Volume Method*, diffusion problems.

## 2D plane stress · elastic 1.0.0

For a thin flat rectangle of length L, height H and thickness t, neglect through-thickness stress. Assume static in-plane loading, isotropic linear elasticity, Young's modulus E and Poisson ratio ν. All faces normal to z are traction-free. The weak form uses the integral of t ε(v)ᵀDε(u) over the area, with test displacement v. Using engineering shear, the small-strain relations are

    εₓ = ∂uₓ/∂x,   εᵧ = ∂uᵧ/∂y,   γₓᵧ = ∂uₓ/∂y + ∂uᵧ/∂x
    σₓ = E(εₓ + νεᵧ)/(1−ν²),    σᵧ = E(εᵧ + νεₓ)/(1−ν²)
    τ = Eγₓᵧ/[2(1+ν)],   σᵥ = √(σₓ² − σₓσᵧ + σᵧ² + 3τ²).

The left clamp fixes both displacement components. The guided option fixes horizontal motion along the left edge and vertical motion at its bottom corner. It permits transverse contraction. A guided edge with a net vertical force would concentrate reaction at a single point, so that combination is excluded.

On the right edge, an axial force N, vertical force V and counterclockwise couple M give line loads in N/m of

    qₓ(y) = N/H − 12 M (y−H/2)/H³,   qᵧ = V/H.

Their moment about the left midpoint is LV + M. On an edge of length h with endpoint intensities a and b, consistent nodal forces are h(2a+b)/6 and h(a+2b)/6. scikit-fem assembles fully integrated bilinear four-node quadrilaterals with two translational degrees per node. SciPy solves the sparse free system. The constrained components of Ku−f give reactions. The free residual, global balances and strain energy uᵀKu/2 provide diagnostics.

Displacements are nodal. The centerline profile interpolates the two adjacent rows if necessary. Center strains use differences of opposite edge averages divided by their spacing. Center stresses can underresolve gradients. A fully clamped corner can give a mesh-dependent peak. The magnitude is a stress measure, without a yield criterion or allowable stress. Check refinement and material data independently. Buckling, plastic deformation, contact, out-of-plane bending and finite strains are excluded.

**Analytical checks.** With the guide and axial load alone, σₓ=N/(Ht), uₓ=xσₓ/E, uᵧ=−νyσₓ/E. Under pure moment, write I=tH³/12, κ=M/(EI). The solution uₓ=−κx(y−H/2), uᵧ=κ[x²+ν((y−H/2)²−H²/4)]/2 satisfies the supports and imposes σₓ=−M(y−H/2)/I. In particular the bottom right moves vertically by ML²/(2EI). The first field lies in the discrete displacement space. The second tests refinement of a quadratic field.

References include Timoshenko and Goodier, *Theory of Elasticity*, two-dimensional problems, and [Gustafsson and McBain, scikit-fem, JOSS 5(52), 2369](https://doi.org/10.21105/joss.02369). The tests derive expected values directly from the fields above.

## Pressure-driven network · network 1.0.0

Assume steady incompressible flow of a Newtonian fluid through horizontal full circular pipes, constant density ρ and viscosity μ, common absolute roughness ε and ideal junctions. S and T have specified **total** pressures relative to T. A change in speed can change static pressure. This model cannot determine absolute pressure, cavitation, local fitting losses, surge or pump behavior.

For an entered edge from i to j, define Δp=pᵢ−pⱼ, h=|Δp|, area A=πD²/4 and Q=AU. Use the signed Darcy–Weisbach equation Δp=f(L/D)ρU|U|/2. Re=ρ|U|D/μ. The laminar solution is Q=πD⁴Δp/(128μL). For turbulent flow write w=√[2hD/(ρL)]=|U|√f, b=2.51μ/(ρD). Substitution into the Colebrook equation gives

    z = ε/(3.7D) + b/w
    y = −2 log₁₀(z)
    Q = sign(Δp) A w y
    dQ/dΔp = A [w y + 2b/(z ln(10))] / (2h).

The solver evaluates the pressure losses at Re=2,000 and 4,000 and connects the two flow values linearly during iteration. It rejects final flows in this transition interval, with relative tolerance 10⁻¹⁰ at its boundaries. A stagnant edge has zero speed and a null friction factor. The existing single-pipe Colebrook routine supplies the turbulent boundary and independently recovers the final friction factor from Re. See the [single-pipe references](#circular-pipe-friction--pipe-100).

NetworkX assembles an incidence matrix B with each column positive at the entered start and negative at the end after sign reversal. Let C contain its internal rows. With pressure vector p the conservation equation is C Q(Bᵀp)=0. Start with the linear network using conductances Q(Δp_supply)/Δp_supply. The Newton matrix C diag(dQ/dΔp) Cᵀ is positive definite for connected networks with fixed boundary pressures and positive slopes. Halve the step until the residual norm decreases, with at most 20 trial steps per iteration and 40 updates. The stopping tolerance is 10⁻¹¹ times the largest absolute pipe flow. Suppress roundoff only when the loss is within eight floating-point spacings of the supply scale and the flow is within 10⁻¹³ of the largest flow.

The diagnostics report maximum absolute internal flow residual, inlet/outlet flow mismatch, absolute difference between supply power and Σ Q Δp, and Newton updates. With linear friction the starting solution can require zero updates. The plot samples the linear total-pressure change over each uniform pipe in the entered direction. Pipe crossings without a node are separate connections. The schematic is independent of geometric length.

Reference for the nodal formulation and matrix conventions is the [NetworkX incidence matrix documentation](https://networkx.org/documentation/stable/reference/generated/networkx.linalg.graphmatrix.incidence_matrix.html). The analytical reference flows follow from Hagen–Poiseuille resistance and the manufactured Colebrook case described in the verification record.

## 2D polygon mesh

A simple polygon encloses one connected planar region with straight sides. Use either winding and positive y up. The [constrained Delaunay triangulation](https://shapely.readthedocs.io/en/stable/reference/shapely.constrained_delaunay_triangles.html) respects the boundary, including concave notches. All returned elements are reordered counterclockwise. Coordinates are in metres internally. Multiplying a length by 1,000 gives mm. Multiply an area by 10⁶ to get mm².

Refinement splits each edge once at its midpoint and joins the three midpoints in each parent. Caching an undirected node pair shares the new node between adjacent triangles. Each child is similar to its parent and has a quarter of its area. With n input vertices and r levels, the triangle count is T = (n − 2)4ʳ and the boundary has B = n·2ʳ edges. Counting triangle sides and applying Euler's formula for a disk gives V = (T + B + 2)/2 nodes.

For vertices u, v, w the signed area is A = det(v − u, w − u)/2. Every A must be positive. The sum of areas and the symmetric difference of the union against the original outline must agree with the domain within 10⁻⁹ of the outline area. GEOS also checks matching edges and overlap. The polygon heat solver uses the validated mesh with additional material and boundary data.

Shape quality q = 4√3 A/(a² + b² + c²) uses side lengths a, b and c. A regular triangle scores 1. Thin elements approach 0. The warning below 0.30 is a heuristic. A high score alone cannot establish a sufficient mesh resolution. See [verification](verification/README.md) for the L-bracket comparison.

## Steady conduction on a polygon

For constant conductivity k, thickness t and volumetric generation Q, the planar equation is −∇·(k∇T) = Q. The front and back are insulated. Each original boundary segment becomes an ordered chain of mesh edges when refined. The sign of a specified inward heat flux f is independent of vertex winding.

Each triangle has three linear shape functions Nᵢ with constant gradients. For area A the local stiffness entry is k t A ∇Nᵢ·∇Nⱼ. Each node receives Q t A / 3 from generation. A prescribed inward flux f on a segment of length L adds f t L / 2 to each endpoint. Insulation contributes zero. A convection segment obeys q·n = h(T − T∞) with outward normal n. Integrating the two linear boundary functions adds h t L / 6 times the matrix [[2, 1], [1, 2]] to the local stiffness and h t L T∞ / 2 at each load entry. Eliminate prescribed temperatures and solve for offsets from the first fixed or ambient value. A positive coefficient on an edge anchors the absolute temperature even without fixed nodes.

The exported Fourier vector is −k∇T in W/m². It is constant on each triangle and can jump between elements. The mean over a triangle equals the mean of its nodal temperatures. Weight these means by area for the panel mean. The extruded view repeats each triangle value through the specified thickness.

At constrained nodes the entries of K T − F are the powers supplied by the temperature boundaries. The positive and negative sums give incoming and outgoing watts. Each convective segment removes h t L [(T₁ + T₂)/2 − T∞] watts. Total reaction plus applied flux power plus generation must equal total convective power. Both the maximum free-node residual and balance error must be within 10⁻⁸ of the larger of 1 W and the sum of absolute reactions, absolute edge film powers, generation and absolute net prescribed flux power. Check convergence separately, especially at reentrant corners. See the [linear patch and heated strip](verification/polygon-checks.md).

## Configurable 3D assemblies

A section is a straight extrusion along +X of a binary Y–Z profile. Read a mask from the bottom row up, increasing Z within each row. Width and height define a common envelope. Every filled profile square must be reachable from any other filled square in that section via shared edges. Neighbouring sections must overlap through at least one filled square. Only shared area transmits heat or current. The remaining step faces are insulated unless assigned thermal convection.

A coarse, medium or fine mesh has n = 4, 8 or 12 subdivisions per section on each axis. Each occupied cell has length Lᵢ/n, height H/n and width W/n. The grid conforms exactly to the 4 × 4 profiles, including holes. Different lengths give nonuniform X spacing. The cross-section mean at a given X is the arithmetic mean over occupied cells there because those cells have equal area.

### Heat flow and direct current

With no internal generation solve ∇·(a∇u) = 0. In the thermal model u is temperature in K and a is conductivity k in W/(m·K). In the electrical model u is potential in V and a is conductivity σ in S/m. Properties are constant in each section. By default the left and right ends have prescribed values. The electrical right end is 0 V. Unassigned sides have zero normal flux. DC conduction assumes ideal contacts. The thermal solver accepts finite contact resistance and convection on exposed surfaces. Thermal sections may generate heat. DC losses can drive a steady thermal solve. Both models omit radiation and temperature dependence of material properties.

Each internal face with area A connects cell centres at half-cell distances dᵢ and dⱼ from the face. Its conductance is G = A/(dᵢ/aᵢ + R″ + dⱼ/aⱼ). R″ is zero inside each section and for all DC faces. The signed flow from i to j is G(uᵢ − uⱼ). A prescribed boundary contributes G = A aᵢ/dᵢ. Each interior flux enters the two neighbours with opposite signs. Without convection or internal heating the solver assembles a sparse symmetric system and solves for a unit drop before scaling to the requested end values. This retains a finite resistance for equal end values. The relative end-flow imbalance and largest absolute algebraic residual, both normalized by the unit-drop inlet flow, must be below or equal to 10⁻⁷.

The net heat rate or current is positive toward +X. Resistance is the reciprocal of the unit-drop flow. Electrical power is I ΔV. Face flux densities along positive coordinate axes are averaged in opposite pairs to estimate cell vectors. Inspect the vector components for direction. The magnitude field is nonnegative. The conservative boundary integral determines net flow. The example electrical current is an ideal calculation, with no safety or ampacity check.

### Thermal contact

R″ is the prescribed area-specific resistance of one join in m²·K/W. A zero value means ideal contact. The resistance applies only to shared faces normal to X. The unpaired ledges can exchange heat through a film. Each interface has zero thickness and heat capacity. The model does not predict resistance from clamping pressure, roughness, temperature, an air gap or a bond layer. Use a separate material section for a layer with finite thickness.

For a face between left cell i and right cell j, qₓ = G(Tᵢ − Tⱼ)/A. Extrapolating through each half cell gives Tₗ = Tᵢ − qₓdᵢ/kᵢ and Tᵣ = Tⱼ + qₓdⱼ/kⱼ. Their jump is qₓR″. Computing the jump directly preserves small values near ideal contact. Temperatures and jumps in the summary are area averages over the shared faces only. Total power is ΣqₓA. Without convection or generation, compare each join's signed unit-drop power with the inlet and divide the absolute difference by the positive unit-drop inlet power. The tolerance is 10⁻⁷ even at equal applied temperatures.

For two unheated blocks with insulated sides and uniform area A, Q = (T₀ − T₁)A/(L₁/k₁ + R″ + L₂/k₂). At a change in shape the flux varies over the shared patch. Refine the mesh when interpreting local results near a corner. The [verification report](verification/contact-checks.md) compares integrated power and both surface temperatures.

### Surface convection

A surface group contains the exposed cell faces with a specified outward normal in one section. Determine exposure using the complete occupied grid. Each absent neighbour contributes a face. In particular, a hollow profile includes its inner walls. The idealised fluid bath is assumed to reach all assigned faces, including any enclosed voids. For a face of area A, half-cell distance d and conductivity k, a film coefficient h and fluid temperature T∞ give

- Conductance G = A/(d/k + 1/h) in W/K.
- Outward power Q = G(Tᵢ − T∞) in W, where Tᵢ is the cell centre temperature.
- Surface temperature Tₛ = T∞ + Q/(Ah) and outward flux qₙ = Q/A.

Add G to the cell diagonal and G T∞ to the load, once per face. An end film replaces its prescribed temperature. Opposite boundary fluxes use the outward normal sign when constructing Cartesian cell vectors. Each surface mean weights temperatures by area. A negative Q means heat enters from the fluid.

With convection and no internal generation the solver scales all prescribed temperatures together between their minimum and maximum. If they are identical the field is uniform and all rates are zero. Otherwise the balance scale is half the sum of the absolute boundary face powers, including fixed ends. The net power imbalance, maximum cell residual and each interface error divided by this scale must be at most 10⁻⁷. The expected axial power through a join equals the total external power entering every section to its left, including losses and gains on ledges. This allows different power at successive joins. The result reports fixed-end inputs and net outward film power separately. There is no single two-terminal resistance for multiple fluid baths.

The coefficients and fluid temperatures are prescribed independently of the solid. No airflow, radiation, evaporation or temperature-dependent material behaviour is solved. Use the [refinement study](verification/cooling-checks.md) before interpreting local gradients near corners.

### Internal heating by section

A section with prescribed power P and occupied volume V satisfies ∇·(k∇T) + P/V = 0. Each cell contributes (P/V) Vᵢ to the load vector in W. A hollow profile excludes the void from V. The solver subtracts the coldest prescribed or ambient temperature and solves for the temperature rise in K. Equal bath temperatures can now produce a nonuniform field. The coolest bath bounds the solution below. Computed cell temperatures above 3000 K are outside this tool's range. This numerical limit gives no assurance that a material can withstand a computed temperature.

For each section, power heading right equals power arriving from the left plus internal generation and fixed-end inputs, less signed outward convection. At the final boundary the remainder must vanish. The scale for relative errors is half the sum of generated power and all absolute boundary face powers. The maximum accepted relative imbalance at each join and globally is 10⁻⁷. The same threshold applies to the maximum relative cell residual.

For a uniform slab with equal fixed end temperatures T₀ and insulated sides the exact solution is T(x) = T₀ + (P/V)x(L−x)/(2k). The cell-centred approximation has an offset of (P/V)Δx²/(8k) on this grid. Refining halves the cell size from Coarse to Medium and quarters that error. A maximum sampled cell temperature depends on the grid, especially near a change of material or an exposed ledge. See the [heated assembly study](verification/assembly-checks.md).

### DC losses as a heat source

Each electrical face carries current I_f. With E denoting the voltage drop across a resistive half cell, its dissipation I_f E is I_f² dᵢ/(σᵢ A_f). Here dᵢ is half the cell length along the face normal. Divide by the occupied cell volume 2 dᵢ A_f and sum over the six faces to get qᵥ,ᵢ = Σ_f (I_f/A_f)²/(2σᵢ) in W/m³. Include each electrode half cell. Insulated faces carry zero current. Squaring each face current before averaging retains the loss from gradients where the path changes cross-section. Squaring the plotted cell-average current density would lose this information.

The sum of qᵥ,ᵢ Vᵢ over the grid must equal the terminal power I ΔV to relative error at most 10⁻⁷. At zero voltage both sides vanish and the reported error is zero. Reversing the voltage reverses current and preserves heating. Each thermal right-hand side entry receives the corresponding cell watts. Geometry, ordering and material assignments must match. Thermal films and contact resistances affect only the resulting temperature and heat flux. The manual copy spreads each section total uniformly over that section's occupied volume.

For a uniform bar with fixed equal end temperatures the source is σ(ΔV/L)². The analytical peak rise is σΔV²/(8k). See the [DC heating checks](verification/joule-checks.md) for a uniform bar, a two-material conductor and a stepped bridge.

### Heat capacity and time stepping

With K the steady conductance matrix and diagonal Cᵢ = ρᵢ cₚᵢ Vᵢ, the shift θ = T − T₀ gives (K + C/Δt) θⁿ = (C/Δt)θⁿ⁻¹ + b + Pⁿ. Each bath contributes G(T_bath − T₀) to b. Time steps divide each stage exactly. A manual fraction f multiplies the cell watts and a voltage fraction f multiplies DC watts by f². The source starts after the initial frame. Material constants, ideal electrical contacts, heat sinks and thermal contact resistances remain fixed.

Each cell stores Cᵢθᵢ J relative to its initial state. Summing at each step gives ΔU = Δt (ΣPᵢ − ΣG(Tᵢ − T_bath)). The reported balance scales the absolute power discrepancy by total absolute generation, boundary and storage rates, with a 1 W floor. The algebraic residual uses the same scale. Both must be within 10⁻⁷. The cumulative balance uses the largest absolute energy term with a 1 J floor. Backward Euler is first order in time. Compare smaller time steps for fast load changes. Motion playback changes only the displayed frame.

### Linear elastic hexahedra

The occupied cells share corner nodes. Each brick uses trilinear shape functions, engineering shear strains and a 2 × 2 × 2 Gauss rule. With B the symmetric gradient and D the isotropic constitutive matrix, assemble ∫ BᵀDB dV. The thermal load is ∫ BᵀD εₜ dV with the three normal components of εₜ equal to α(T_cell − T_free) and zero shear. The cell temperature is constant within each brick. Thermal contact resistance permits temperature jumps while mechanical bonding enforces displacement continuity. The strain does not change the geometry used by the thermal calculation.

The clamped option fixes all left-face displacement components. Sliding fixes left X, two transverse translations at one left corner and one Z translation at a second corner at the same Z. Restrained also fixes right X. Uniform end load divides among occupied right faces in proportion to their area and equally among each face's corners. Reaction forces come from the full residual after enforcing supports. Global imbalance and free residuals are checked against 10⁻⁷ times the summed absolute assembled load with a 1 N floor.

Stress components shown per cell are the average of the eight samples. Von Mises uses the largest sample, computed as √(((σₓ−σᵧ)²+(σᵧ−σ_z)²+(σ_z−σₓ)²)/2 + 3(τₓᵧ²+τᵧz²+τ_zₓ²)). Utilization is the local equivalent stress divided by section yield strength. The minimum yield factor is the reciprocal of the largest utilization and is omitted for peaks of 1 Pa or less. Cell displacement is the magnitude of the mean nodal vector. Maximum displacement is evaluated on nodes.

The model rejects total or elastic engineering strain components beyond 2%, motion beyond 5% of the largest envelope dimension, and joins that would introduce isolated shared edges or corners. These are numerical guards. First-order bricks can be too stiff in bending. Local peaks at support and interface corners can remain mesh dependent. See the [convergence checks](verification/study-checks.md).

### Mass properties

Integrate density ρ over occupied rectangular cells. Mass M = Σmᵢ with mᵢ = ρᵢVᵢ. The centre of mass c = Σmᵢrᵢ/M uses cell centres rᵢ. About the axis through c parallel to X,

    Ixx = Σ mᵢ [(yᵢ − cᵧ)² + (zᵢ − c_z)² + (Δyᵢ² + Δzᵢ²)/12].

Permute coordinates for Iyy and Izz. Including the within-cell term makes the volume integral exact up to floating-point rounding for this piecewise constant geometry. The three moments use axes parallel to the global frame. They can differ from the principal moments.

### Illustrative material presets

These rounded constants define the supplied teaching cases. They have no specified alloy grade, heat treatment or reference temperature. Use measured constants for an actual specimen. The case records every value.

| Material | Density (kg/m³) | Thermal conductivity (W/(m·K)) | Electrical conductivity (S/m) |
| --- | ---: | ---: | ---: |
| Copper | 8960 | 400 | 58,000,000 |
| Aluminium | 2700 | 205 | 35,000,000 |
| Steel | 7850 | 50 | 6,000,000 |
| Brass | 8500 | 110 | 15,000,000 |
| Titanium | 4500 | 22 | 2,400,000 |
| Nichrome | 8400 | 11 | 909,000 |

The earlier ten physics examples keep their original equations. Their spatial views use illustrative diameters, thicknesses, supports, component placement or magnified motion as labeled. A 3D view of a scalar field on the existing plate still assumes no thickness variation. Extruding a sketch draws a surface for STL export and adds no boundary conditions.

## Analytical circular parts

Each solver evaluates a closed-form solution at 101 positions. The section and 3D views show the same profile. No volume discretisation is used for these models. Let a and b be inner and outer radii, L the axial length and r the current radius. The wall or gap must be at least 0.1% of b. All quantities are in SI. The STL renderer uses 96 sectors and the actual dimensions. Display cutaways and length shortening do not change the geometry exported.

### Pin fin and insulated pipe

For a solid cylindrical pin, A = πb², P = 2πb and m² = hP/(kA). With a fixed base and insulated tip, the excess over ambient is θ(x) = θ₀ cosh(m(L−x))/cosh(mL). Axial power is −kA dθ/dx. Efficiency tanh(mL)/(mL) is relative to an isothermal pin and uses the limiting ratio at ambient equilibrium. Exponentials are scaled to avoid overflow. The 1D approximation requires Bi = hb/(2k) ≤ 0.1. Radiation and base contact resistance are excluded.

For the jacket, radial conduction and an external film act in series. R = ln(b/a)/(2πkL) + 1/(2πbhL). Outward heat rate Q = (Tw−T∞)/R gives T(r) = Tw−Q ln(r/a)/(2πkL) and qᵣ = Q/(2πrL). The heat transfer magnitude peaks at b = k/h when accessible. The reference bare pipe has the same surface temperature at a. Both models use constant properties and convective coefficients.

### Shaft, pressure cylinder and rotating disk

A solid or hollow shaft under torque M has J = π(b⁴−a⁴)/2, shear stress τ = Mr/J and twist θ(x) = Mx/(GJ). Strain is τ/G. Energy is Mθ(L)/2. Use this away from joints in a uniform, linearly elastic shaft. High shear strain triggers a warning above 0.2% and rejection above 5%. These numerical limits cannot determine material yield.

For a thick cylinder, A = (pᵢa²−pₒb²)/(b²−a²) and B = (pᵢ−pₒ)a²b²/(b²−a²). Radial stress A−B/r² meets the compressive boundary pressures, and hoop stress is A+B/r². Axial stress S is A for closed ends and zero for open ends. The equivalent von Mises stress is √(3B²/r⁴ + (A−S)²). Local end stresses and external-pressure instability are excluded.

For a thin annular disk with two traction-free rims, let C = ρω²/8. Under plane stress, σᵣ = C(3+ν)(b²−r²)(1−a²/r²) and σθ = C[(3+ν)(a²+b²+a²b²/r²)−(1+3ν)r²]. The radial stress peaks at √(ab). With mass m the axial inertia is m(a²+b²)/2. The thickness is limited to 20% of radial width for this thin-disk approximation. There is no model for a press fit, residual stress, fatigue or burst speed.

### Annular laminar flow

For a steady Newtonian fluid between two stationary cylinders, G = Δp/L and S = (b²−a²)/ln(b/a). Integrating the axial momentum equation with no slip gives u = G[b²−r²−S ln(b/r)]/(4μ), μ du/dr = G(−2r+S/r)/4 and mean speed G(a²+b²−S)/(8μ). Peak velocity occurs at r = √(S/2). Volume flow is the cross-sectional area times mean speed. Pressure force must equal wall drag. The model restricts hydraulic-diameter Reynolds number to 2000. Actual transition depends on inlet conditions. An entrance-length estimate 0.05 Re · 2(b−a) flags short passages. Only fully developed flow is solved.

See the [reference checks](verification/circular-checks.md) for direct comparisons, balance tests and numerical tolerances.

## Straight extrusion of a polygon

Triangulate one simple polygon in the XY plane. Each positive triangle of area Aᵢ forms a right triangular prism per layer of height h. Volume is the sum of Aᵢ h over all layers. The XY centroid is the area-weighted average of triangle centroids. Its Z coordinate is half the extrusion depth. Exterior area is twice the base area plus the perimeter times depth.

Follow each side in the counterclockwise boundary direction. For an edge vector (dx, dy), the outward normal is (dy, −dx, 0) divided by edge length. End normals are −Z and +Z. The solver checks the net area vector and the volume from the flux of position relative to the centroid. It also compares the XY centroid with the polygon centroid. Relative discrepancies above 10⁻⁸ are rejected, with centroid error scaled by perimeter.

For a triangle with longest edge L, its shortest altitude is a = 2 Aᵢ / L. The reported aspect ratio is max(L, h) / min(a, h). Ratios above 20 trigger a warning and ratios above 10⁶ are rejected. Refining only the outline can increase the ratio if layers are too tall. Inspect the wedge mesh in ParaView. This geometry check does not qualify elements for a particular physical analysis.

## Steady heat flow through an extrusion

Use a single isotropic conductivity k, fixed temperatures on the two ends and a uniform volumetric heat source Q. With q = −k∇T the steady equation is ∇·q = Q. On every side, q·n = h(T − Tₐ). Set h = 0 for insulation. Positive flux points out along the indicated normal. An ambient temperature above the surface temperature drives heat in.

Each wedge uses the three linear triangle basis functions multiplied by the two linear line functions. Let M and K be the triangle mass and stiffness matrices, B the perimeter mass matrix and Mz and Kz their line counterparts. The assembled operator is Mz ⊗ (kK + hB) + kKz ⊗ M. Subtract the linear interpolation of the two end temperatures. The remaining unknowns vanish at the ends. For N equal layers of height d, the interior line matrices share the discrete sine basis. Mode j, with c = cos(jπ/N), has mass d(2 + c)/3 and stiffness 2(1 − c)/d. Solve N − 1 sparse profile systems, transform back and evaluate the original coupled residual.

The exported flux is −k∇T at each wedge centre, also the volume mean for a straight wedge. The plane temperature is an area-weighted mean. A slice at the top of layer j shows the through power at the centre of that layer, integrated in the positive Z direction. The face inspector always refers to the full physical boundary. Side power is the integrated film loss. End power is the outward reaction at prescribed nodes. It includes the load from half a layer of generation and subtracts the side film load assigned to the end nodes. Check that all outward powers sum to Q times the volume.

With insulated sides and end temperatures T₀ and T₁ separated by D, the exact solution is T₀ + (T₁ − T₀)z/D + Qz(D − z)/(2k). The linear elements reproduce this solution at the nodes. Peaks between planes can be missed, particularly with odd layer counts. Resolve gradients by refining both directions. Sharp corners and incompatible boundary conditions can produce mesh-dependent flux peaks.
