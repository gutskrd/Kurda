/**
 * The welcome's glass as a Skia shader (SkSL): a bubble seen head on, drawn over whatever lies under it. Its skin turns
 * to mirror toward the rim, where a soap film colours it by interference, and it holds one soft window of light and a
 * spark. Inside it the view lets through what is behind, a little shaded on its far side, darkened for the bubble the
 * welcome's words stand in, and bent for the opening's great bubble, which carries the name it rises through
 * (`behind`). One shader draws every bubble, so the opening's bubble draws in to exactly the one that stays.
 */
export const GLASS_SKSL = `
uniform shader behind;
uniform float2 centre;
uniform float radius;
uniform float seed;
uniform float dark;
uniform float bends;
uniform float see;

const float FILM_IOR = 1.33;
const float3 KEY = float3(-0.48, -0.68, 0.55);
const half3 DARK = half3(0.188, 0.063, 0.051);

// The evening as the skin reflects it: blue overhead, the dusk's orange at the horizon, the warm dark below, a soft
// window of light high on the left the way a studio lights glass, and a faint warm bounce low on the right.
half3 evening(float3 d, float big) {
  float up = -d.y;
  half3 c = mix(half3(0.16, 0.06, 0.05), half3(0.72, 0.36, 0.22), half(smoothstep(-0.55, 0.05, up)));
  c = mix(c, half3(0.52, 0.66, 0.92), half(smoothstep(0.05, 0.75, up)));
  float3 w = normalize(float3(-0.55, -0.62, 0.56));
  float a = dot(d, w);
  float3 side = normalize(cross(w, float3(0.0, 0.0, 1.0)));
  float across = dot(d - w * a, side);
  // the window is a reflection, so on a bubble wider than the screen it would lie over everything: it fades there
  float window = smoothstep(0.905, 0.925, a + 0.6 * across * across) * (1.0 - 0.85 * big);
  float bounce = smoothstep(0.80, 0.97, dot(d, normalize(float3(0.62, 0.58, 0.52))));
  return c + half3(1.0, 0.98, 0.95) * half(window * 1.9) + half3(1.0, 0.72, 0.5) * half(bounce * 0.3);
}

// How a film nm thick reflects red, green and blue light at the angle whose cosine inside the film is ct.
half3 film(float nm, float ct) {
  float3 phase = 6.2831853 * 2.0 * FILM_IOR * nm * ct / float3(650.0, 532.0, 450.0);
  return half3(0.5 - 0.5 * cos(phase));
}

half4 main(float2 at) {
  float2 p = (at - centre) / radius;
  float r = length(p);
  half4 back = behind.eval(at) * half(see);
  float edge = clamp((1.0 - r) * radius, 0.0, 1.0);
  if (edge <= 0.0) {
    return back;
  }
  // 0 for a bubble, 1 for one as wide as the screen, which keeps its rim thin and its lights small
  float big = smoothstep(220.0, 480.0, radius);
  float rr = min(r, 0.9999);
  float z = sqrt(1.0 - rr * rr);
  float3 n = float3(p, z);
  float3 v = float3(0.0, 0.0, 1.0);
  float fres = 0.04 + 0.96 * pow(1.0 - z, 5.0);

  // Through the glass: a little larger in the middle and gathered in toward the rim, never turned over there.
  float2 q = p * (0.9 + 0.36 * pow(r, 4.0));
  float spread = 0.006 * smoothstep(0.6, 1.0, r);
  half4 seen = half4(0.0);
  if (bends > 0.5) {
    half4 g = behind.eval(centre + q * radius);
    seen = half4(behind.eval(centre + q * (1.0 + spread) * radius).r, g.g, behind.eval(centre + q * (1.0 - spread) * radius).b, g.a) * half(see);
  }

  // The soap film, thinner at the top where it drains, swirling a little, coloured by interference toward the rim.
  float swirl = sin(p.x * 3.1 + seed * 2.3) * sin(p.y * 2.7 - seed * 1.7) + 0.5 * sin((p.x - p.y) * 5.3 + seed * 3.1);
  float nm = (380.0 + 140.0 * swirl) * mix(0.62, 1.25, smoothstep(-1.0, 1.0, p.y));
  float sint = sqrt(max(0.0, 1.0 - z * z)) / FILM_IOR;
  half3 tint = film(nm, sqrt(max(0.0, 1.0 - sint * sint)));
  float band = smoothstep(mix(0.76, 0.86, big), 0.985, r) * (1.0 - smoothstep(0.988, 1.0, r) * 0.4);

  half3 mirror = evening(reflect(-v, n), big) * half(fres) * mix(half3(1.0), tint * 2.0, half(0.65 * band));
  float3 key = normalize(KEY);
  // the spark stays the same few points across however large the bubble grows
  float spark = pow(max(dot(reflect(-key, n), v), 0.0), 220.0 * max(1.0, radius * radius / 10000.0)) * 2.2;
  float rim = smoothstep(1.0 - 4.0 / radius, 1.0 - 0.5 / radius, r) * (0.18 + 0.55 * max(dot(normalize(p + 0.0001), normalize(key.xy)), 0.0));
  // light falls off into the far side of a small ball, so it reads round
  float shade = 1.0 - 0.28 * (1.0 - big) * smoothstep(0.45, 1.0, r) * clamp(0.5 + 0.5 * dot(normalize(p + 0.0001), float2(0.62, 0.78)), 0.0, 1.0);

  // What passes through the skin, and the dark glass's own body where the welcome's words stand.
  float body = dark * 0.5;
  float through = (1.0 - fres) * shade * (1.0 - body);
  half3 light = mirror + tint * half(band * 0.16) + half3(spark + rim) + DARK * half(body * (1.0 - fres) * shade);
  half3 rgb = light + seen.rgb * half(through);
  float alpha = 1.0 - through * (1.0 - float(seen.a));
  alpha = clamp(max(alpha, float(max(rgb.r, max(rgb.g, rgb.b)))), 0.0, 1.0);
  return mix(back, half4(min(rgb, half3(alpha)), half(alpha)), half(edge));
}
`;

/** A turn for the film's swirl from a bubble's picture, so no two bubbles side by side wear the same one. */
export function seedOf(picture: string | undefined): number {
  let h = 7;
  for (const c of picture ?? '') h = (h * 31 + c.charCodeAt(0)) % 9973;
  return (h / 9973) * Math.PI * 2;
}
