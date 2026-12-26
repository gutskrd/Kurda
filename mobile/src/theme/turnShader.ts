/**
 * A sheet of paper turning, in Skia's shader language: the sheet as it lies and as it rises into a roll, its back with
 * the writing just showing through, and the shadows it throws. `front` is the page's picture in points. Where the page
 * under it shows, only the shadow is drawn. The fold is worked out in pageTurn.ts.
 */
export const TURN_SKSL = `
uniform float2 size;
uniform float2 n;
uniform float c;
uniform float r;
uniform float px;
uniform half4 back;
uniform half4 sheen;
uniform float dark;
uniform float mirrored;
uniform shader front;

const float PI = 3.14159265;

half4 over(half4 a, half4 b) { return a + b * (1.0 - a.a); }

// Turned the other way about, the page still reads as it should.
half4 page(float2 p) { return front.eval(mirrored > 0.5 ? float2(size.x - p.x, p.y) : p); }

half4 main(float2 p) {
  float d = dot(p, n) - c;
  float2 a = p - n * d;
  // How much of the sheet lies past the fold on this line across it: from u0 to its free edge at u1.
  float u1 = (size.x - a.x) / n.x;
  float u0 = -1e6;
  if (n.y > 0.0005) { u1 = min(u1, (size.y - a.y) / n.y); u0 = max(u0, -a.y / n.y); }
  if (n.y < -0.0005) { u1 = min(u1, -a.y / n.y); u0 = max(u0, (size.y - a.y) / n.y); }
  float lifted = clamp(u1 / (0.9 * r), 0.0, 1.0) * step(u0, u1);

  half4 col = half4(0.0);
  float k = clamp(d / r, 0.0, 1.0);
  float th = asin(k);

  // The shadow it throws on the page under it, and on nothing beside that page.
  float gap = d < r ? max(0.0, th * r - u1) : (d - r) + max(0.0, PI * 0.5 * r - u1) * 0.6;
  float soft = 0.05 * size.x + 0.75 * r;
  float shade = lifted * dark * (0.62 * exp(-gap / soft) + 0.38 * exp(-gap / (0.22 * soft)));
  float2 on = step(float2(0.0), p) * step(p, size);
  col = half4(0.0, 0.0, 0.0, shade * on.x * on.y);

  // The sheet as it lies, and as it rises into the roll.
  if (d < r) {
    float u = d > 0.0 ? th * r : d;
    float2 q = a + n * u;
    float cover = clamp((u1 - u) * px + 0.5, 0.0, 1.0) * clamp((u - u0) * px + 0.5, 0.0, 1.0) * (d > 0.0 ? clamp((r - d) * px, 0.0, 1.0) : 1.0);
    half4 f = page(q);
    float rise = smoothstep(0.2, 1.0, k) * lifted;
    f.rgb = mix(f.rgb, sheen.rgb * f.a, rise * 0.9);
    f.rgb *= 1.0 - 0.05 * smoothstep(0.0, 0.3, k) * (1.0 - smoothstep(0.3, 0.75, k)) * lifted;
    // What has rolled over throws its shadow on it.
    float v = d > 0.0 ? (PI - th) * r : PI * r - d;
    float past = max(0.0, v - u1);
    float under = smoothstep(0.5 * PI * r, 1.1 * PI * r, u1);
    f.rgb *= 1.0 - under * dark * 0.75 * exp(-past / (0.035 * size.x + 0.25 * r));
    col = over(f * cover, col);

    // Its back, over the roll and flat again.
    float cov = clamp((u1 - v) * px + 0.5, 0.0, 1.0) * clamp((v - u0) * px + 0.5, 0.0, 1.0) * clamp((r - d) * px, 0.0, 1.0);
    if (cov > 0.0) {
      half4 f2 = page(a + n * v);
      float w = (r - d) / r;
      // Lit from the left: the roll turns away on its far side, and the sheet is brightest where it lies flat again.
      float light = 1.0 - 0.10 * exp(-pow((w - 0.36) / 0.30, 2.0)) - 0.035 * (1.0 - smoothstep(0.0, 0.16, w));
      light -= 0.035 * (1.0 - exp(-max(0.0, -d) / (0.5 * size.x)));
      light -= 0.04 * exp(-(u1 - v) / (0.06 * size.x)) * smoothstep(0.5 * PI * r, 1.3 * PI * r, u1);
      half3 b = mix(back.rgb, f2.a > 0.0 ? f2.rgb / f2.a : back.rgb, 0.07) * light;
      col = over(half4(b, 1.0) * f2.a * cov, col);
    }
  }
  return col;
}
`;
