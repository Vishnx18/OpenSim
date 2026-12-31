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
