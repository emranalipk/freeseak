/*
 * FreeSeak smart enhance engine (v1.16.0) — loaded by enhance-worker.js.
 * 100% client-side: every measurement and every pixel is computed in the
 * visitor's own browser. No servers, no uploads, no accounts, no paid API.
 *
 * The auto effects are recreated from published techniques:
 *  - tone anchoring on measured percentiles, same curve on R, G and B
 *    (the Photoshop "Auto Contrast" family);
 *  - white balance on a saturation-weighted gray point in linear light (the
 *    gray-world family), gains bounded and trusted only as far as the
 *    picture has neutral surface, so a scene colour is never "corrected";
 *  - vibrance as a weighted lift (muted colours most, skin about a quarter);
 *  - dehaze from the dark channel prior (He, Sun, Tang 2009): transmission
 *    from the dark channel, atmospheric light from its brightest pixels,
 *    recovery J = (I - A) / t + A with a t floor;
 *  - unsharp masking with a noise-scaled threshold, and a contrast stretch
 *    whose amplification is capped like a histogram clip limit.
 * Strength 0..100 is a pixel-space blend between the input and the fully
 * processed result: 50 really is half of the effect.
 *
 * Tone and colour are measured on a fixed 192 x 192 area-averaged thumbnail,
 * so preview and export compute the same parameters. Noise and softness are
 * measured at the working resolution because both are scale dependent.
 */
'use strict';

var FreeSeakAuto = (function () {

  var THUMB = 192;
  var DARK_R = 3;
  var LR = 0.299, LG = 0.587, LB = 0.114;
  var YR = 0.2126, YG = 0.7152, YB = 0.0722;
  var HUE_CENTRES = [0, 30, 60, 120, 180, 240, 270, 300];
  var LOOKS = ['vivid', 'warm', 'cool', 'vintage', 'dramatic', 'mono'];

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function toLin(v) {
    v /= 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }

  function toSrgb(v) {
    v = v < 0 ? 0 : v > 1 ? 1 : v;
    return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
  }

  /* ------------------------------------------------------------------ */
  /* Fixed-size area-averaged thumbnail (exact fractional coverage)     */
  /* ------------------------------------------------------------------ */

  function boxAverage(data, w, h, tw, th) {
    var n = tw * th;
    var r = new Float32Array(n), g = new Float32Array(n), b = new Float32Array(n);
    var ty, tx, y, x, sy0, sy1, sx0, sx1, wy, wx, ww, wsum, rr, gg, bb, si, sy, sx, yEnd, xEnd;
    for (ty = 0; ty < th; ty++) {
      sy0 = ty * h / th;
      sy1 = (ty + 1) * h / th;
      for (tx = 0; tx < tw; tx++) {
        sx0 = tx * w / tw;
        sx1 = (tx + 1) * w / tw;
        wsum = 0; rr = 0; gg = 0; bb = 0;
        y = Math.floor(sy0);
        yEnd = Math.ceil(sy1);
        for (; y < yEnd; y++) {
          wy = Math.min(sy1, y + 1) - Math.max(sy0, y);
          if (wy <= 0) continue;
          sy = y < 0 ? 0 : y >= h ? h - 1 : y;
          x = Math.floor(sx0);
          xEnd = Math.ceil(sx1);
          for (; x < xEnd; x++) {
            wx = Math.min(sx1, x + 1) - Math.max(sx0, x);
            if (wx <= 0) continue;
            ww = wx * wy;
            si = (sy * w + (x < 0 ? 0 : x >= w ? w - 1 : x)) * 4;
            rr += data[si] * ww;
            gg += data[si + 1] * ww;
            bb += data[si + 2] * ww;
            wsum += ww;
          }
        }
        var o = ty * tw + tx;
        r[o] = rr / wsum;
        g[o] = gg / wsum;
        b[o] = bb / wsum;
      }
    }
    return { r: r, g: g, b: b, w: tw, h: th, n: n };
  }

  /* separable min filter / box mean on the square thumb grid */
  function minFilter(src, r) {
    var w = THUMB, h = THUMB;
    var tmp = new Float32Array(src.length), out = new Float32Array(src.length);
    var x, y, k, m, idx, j;
    for (y = 0; y < h; y++) {
      for (x = 0; x < w; x++) {
        idx = y * w + x;
        m = src[idx];
        for (k = 1; k <= r; k++) {
          j = y * w + (x - k < 0 ? 0 : x - k);
          if (src[j] < m) m = src[j];
          j = y * w + (x + k >= w ? w - 1 : x + k);
          if (src[j] < m) m = src[j];
        }
        tmp[idx] = m;
      }
    }
    for (x = 0; x < w; x++) {
      for (y = 0; y < h; y++) {
        idx = y * w + x;
        m = tmp[idx];
        for (k = 1; k <= r; k++) {
          j = (y - k < 0 ? 0 : y - k) * w + x;
          if (tmp[j] < m) m = tmp[j];
          j = (y + k >= h ? h - 1 : y + k) * w + x;
          if (tmp[j] < m) m = tmp[j];
        }
        out[idx] = m;
      }
    }
    return out;
  }

  function boxMean(src, r) {
    var w = THUMB, h = THUMB;
    var tmp = new Float32Array(src.length), out = new Float32Array(src.length);
    var x, y, k, s, cnt, idx, j;
    for (y = 0; y < h; y++) {
      for (x = 0; x < w; x++) {
        s = 0; cnt = 0;
        for (k = -r; k <= r; k++) {
          j = y * w + (x + k < 0 ? 0 : x + k >= w ? w - 1 : x + k);
          s += src[j]; cnt++;
        }
        tmp[y * w + x] = s / cnt;
      }
    }
    for (x = 0; x < w; x++) {
      for (y = 0; y < h; y++) {
        s = 0; cnt = 0;
        for (k = -r; k <= r; k++) {
          j = (y + k < 0 ? 0 : y + k >= h ? h - 1 : y + k) * w + x;
          s += tmp[j]; cnt++;
        }
        out[y * w + x] = s / cnt;
      }
    }
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* Tone, colour and haze measurements on the thumbnail                 */
  /* ------------------------------------------------------------------ */

  function measure(t) {
    var n = t.n, r = t.r, g = t.g, b = t.b;
    var hist = new Uint32Array(1024);
    var sumY = 0, sumS = 0, skin = 0;
    var wR = 0, wG = 0, wB = 0, wsum = 0, neutral = 0;
    var xR = 0, xG = 0, xB = 0, xsum = 0, loose = 0;
    var dark = new Float32Array(n);
    var i, R, G, B, y, bin, mx, mn, s, lr, lg, lb, wgt, clipped;
    for (i = 0; i < n; i++) {
      R = r[i]; G = g[i]; B = b[i];
      y = LR * R + LG * G + LB * B;
      bin = (y * 4.0118) | 0;
      hist[bin > 1023 ? 1023 : bin]++;
      sumY += y;
      mx = R > G ? (R > B ? R : B) : (G > B ? G : B);
      mn = R < G ? (R < B ? R : B) : (G < B ? G : B);
      s = mx > 0 ? (mx - mn) / mx : 0;
      sumS += s;
      if (R > G && G > B * 0.9 && R - B > 14 && R - B < 110 && R > 55 && y > 40 && y < 235 && s > 0.12 && s < 0.62) skin++;
      lr = toLin(R); lg = toLin(G); lb = toLin(B);
      dark[i] = mn;
      wgt = (1 - s) * (1 - s);
      clipped = R < 1 || G < 1 || B < 1 || R > 254 || G > 254 || B > 254;
      if (clipped || s >= 0.45) wgt = 0; else loose++;
      xR += lr * wgt; xG += lg * wgt; xB += lb * wgt; xsum += wgt;
      if (clipped || s >= 0.25) wgt = 0; else neutral++;
      wR += lr * wgt; wG += lg * wgt; wB += lb * wgt; wsum += wgt;
    }
    var mean = sumY / n, satMean = sumS / n, skinFrac = skin / n;
    var pct = function (q) {
      var target = q * n, acc = 0, v;
      for (v = 0; v < 1024; v++) {
        acc += hist[v];
        if (acc >= target) return (v + 0.5) * 0.24926;
      }
      return 255;
    };
    var median = pct(0.5), p005 = pct(0.005), p995 = pct(0.995);
    var darkM = minFilter(dark, DARK_R);
    var haze = 0;
    for (i = 0; i < n; i++) haze += darkM[i];
    haze /= n;
    /* white balance on the "gray point" (own engineering choice, in the
       spirit of the classic gray-point methods): only pixels that carry no
       strong colour of their own are averaged (saturation-squared weights),
       never a clipped one. A brown table or a green meadow is a scene
       colour, not a cast. In linear light, because a cast is multiplicative.
       Gains stay bounded, and how much neutral surface the picture has
       tells the recommendation how far to trust them: a strong cast pushes
       grey surfaces over the strict limit (saturation 0.25), so a second,
       wider set (under 0.45) is read when the strict one is too small,
       and trusted at 40 percent. */
    var neutralFrac = neutral / n, looseFrac = loose / n, conf;
    var mR = 1 / 3, mG = 1 / 3, mB = 1 / 3;
    if (neutralFrac >= 0.03 && wsum > 0) {
      mR = wR / wsum; mG = wG / wsum; mB = wB / wsum; conf = 1;
    } else if (looseFrac >= 0.03 && xsum > 0) {
      mR = xR / xsum; mG = xG / xsum; mB = xB / xsum; conf = 0.4;
    } else {
      conf = 0;
    }
    var grey = (mR + mG + mB) / 3;
    var gR = conf > 0 ? clamp(grey / Math.max(mR, 1e-6), 0.6, 1.65) : 1;
    var gG = conf > 0 ? clamp(grey / Math.max(mG, 1e-6), 0.6, 1.65) : 1;
    var gB = conf > 0 ? clamp(grey / Math.max(mB, 1e-6), 0.6, 1.65) : 1;
    var k = (YR * mR + YG * mG + YB * mB) / (YR * gR * mR + YG * gG * mG + YB * gB * mB);
    /* the colour that is left once the cast is taken off: a grey picture with
       a cast is not a colourful one */
    var gkR = gR * k, gkG = gG * k, gkB = gB * k, sumS2 = 0;
    for (i = 0; i < n; i++) {
      lr = toLin(r[i]) * gkR; lg = toLin(g[i]) * gkG; lb = toLin(b[i]) * gkB;
      mx = lr > lg ? (lr > lb ? lr : lb) : (lg > lb ? lg : lb);
      mn = lr < lg ? (lr < lb ? lr : lb) : (lg < lb ? lg : lb);
      sumS2 += mx > 0 ? (mx - mn) / mx : 0;
    }
    return {
      mean: mean,
      median: median,
      p005: p005,
      p995: p995,
      range: p995 - p005,
      satMean: satMean,
      satNeutral: sumS2 / n,
      skinFrac: skinFrac,
      haze: haze,
      wb: [gkR, gkG, gkB],
      wbConf: conf * clamp((conf === 1 ? neutralFrac : looseFrac) - 0.03, 0, 0.06) / 0.06,
      neutralFrac: neutralFrac,
    };
  }

  /* ------------------------------------------------------------------ */
  /* Dehaze plan: dark channel prior on the thumbnail                    */
  /* ------------------------------------------------------------------ */

  function dehazePlan(t, omega) {
    var n = t.n, r = t.r, g = t.g, b = t.b;
    var dark = new Float32Array(n), grey = new Float32Array(n);
    var i, R, G, B;
    for (i = 0; i < n; i++) {
      R = r[i]; G = g[i]; B = b[i];
      dark[i] = R < G ? (R < B ? R : B) : (G < B ? G : B);
      grey[i] = (LR * R + LG * G + LB * B) / 255;
    }
    var dm = minFilter(dark, DARK_R);
    var count = Math.max(16, Math.round(n * 0.001));
    var sorted = Array.prototype.slice.call(dm).sort(function (a, b) { return b - a; });
    var threshold = sorted[count];
    var bestI = 0, bestSum = -1;
    for (i = 0; i < n; i++) {
      if (dm[i] >= threshold) {
        var sum = r[i] + g[i] + b[i];
        if (sum > bestSum) { bestSum = sum; bestI = i; }
      }
    }
    var A = [Math.max(1, r[bestI]), Math.max(1, g[bestI]), Math.max(1, b[bestI])];
    var m = new Float32Array(n);
    var mr, mg, mb;
    for (i = 0; i < n; i++) {
      mr = r[i] / A[0]; mg = g[i] / A[1]; mb = b[i] / A[2];
      m[i] = mr < mg ? (mr < mb ? mr : mb) : (mg < mb ? mg : mb);
    }
    var mm = minFilter(m, DARK_R);
    var tRaw = new Float32Array(n);
    var tv, protect;
    for (i = 0; i < n; i++) {
      tv = 1 - omega * mm[i];
      /* near-atmospheric pixels (sky, white objects) keep their veil: the
         prior does not hold for them (the paper's own stated limit) */
      protect = (m[i] - 0.78) / 0.18;
      if (protect < 0) protect = 0; else if (protect > 1) protect = 1;
      if (tv < protect) tv = protect;
      tRaw[i] = clamp(tv, 0, 1);
    }
    /* edge-aware refinement in place of the paper's soft matting (own
       engineering choice: box statistics against the grey guide) */
    var rad = 4, eps = 1e-3;
    var meanI = boxMean(grey, rad), meanP = boxMean(tRaw, rad);
    var ip = new Float32Array(n), ii = new Float32Array(n);
    for (i = 0; i < n; i++) { ip[i] = grey[i] * tRaw[i]; ii[i] = grey[i] * grey[i]; }
    var corrIp = boxMean(ip, rad), corrII = boxMean(ii, rad);
    var a = new Float32Array(n), bb = new Float32Array(n);
    for (i = 0; i < n; i++) {
      a[i] = (corrIp[i] - meanI[i] * meanP[i]) / (corrII[i] - meanI[i] * meanI[i] + eps);
      bb[i] = meanP[i] - a[i] * meanI[i];
    }
    var meanA = boxMean(a, rad), meanB = boxMean(bb, rad);
    var tRef = new Float32Array(n);
    for (i = 0; i < n; i++) tRef[i] = clamp(meanA[i] * grey[i] + meanB[i], 0, 1);
    return { t: tRef, A: A };
  }

  /* the same recovery applied on the thumbnail itself, for the simulation
     that decides the recommended amounts */
  function dehazeThumb(t, plan, s) {
    var n = t.n, r = t.r, g = t.g, b = t.b, tt = plan.t, A = plan.A;
    var or = new Float32Array(n), og = new Float32Array(n), ob = new Float32Array(n);
    var i, tv;
    for (i = 0; i < n; i++) {
      tv = Math.max(tt[i], 0.1);
      or[i] = r[i] + s * (clamp((r[i] - A[0]) / tv + A[0], 0, 255) - r[i]);
      og[i] = g[i] + s * (clamp((g[i] - A[1]) / tv + A[1], 0, 255) - g[i]);
      ob[i] = b[i] + s * (clamp((b[i] - A[2]) / tv + A[2], 0, 255) - b[i]);
    }
    return { r: or, g: og, b: ob, w: t.w, h: t.h, n: n };
  }

  /* ------------------------------------------------------------------ */
  /* Noise and softness at the working resolution                        */
  /* ------------------------------------------------------------------ */
  /* 16 x 16 blocks on a regular grid. The flatter quartile of the blocks
     gives the noise level (Laplacian variance / 20: sigma 1 on one channel
     reads about 1).

     Softness: the blur width of a typical edge, in pixels, independent of
     contrast. A step edge blurred with sigma has known gradient profiles,
     so the 2 px gradient set against the 8 px gradient (what noise adds is
     taken back out first) gives sigma for every sampled edge; the median over
     the edges stands for the picture. sigma 0.8 or less is crisp, 3 and more
     is clearly out of focus; `soft` maps that to 0..1. */
  function blockMetrics(data, w, h) {
    var nbx = Math.min(16, Math.max(1, Math.floor(w / 16)));
    var nby = Math.min(16, Math.max(1, Math.floor(h / 16)));
    var bw = Math.floor(w / nbx), bh = Math.floor(h / nby);
    if (bw < 11 || bh < 3) return { noise: 0, sigma: 0.8, soft: 0, quantiles: null };
    var lam = new Float32Array(bw * bh);
    var sigmas = [], widths = [];

    function fill(cx, cy) {
      var x0 = cx * bw, y0 = cy * bh, p, fx, fy;
      for (fy = 0; fy < bh; fy++) {
        for (fx = 0; fx < bw; fx++) {
          p = ((y0 + fy) * w + (x0 + fx)) * 4;
          lam[fy * bw + fx] = LR * data[p] + LG * data[p + 1] + LB * data[p + 2];
        }
      }
    }

    var bx, by, x, y, c, lap, acc, cnt, g2, g4, g8, sigma, stride, step;
    for (by = 0; by < nby; by++) {
      for (bx = 0; bx < nbx; bx++) {
        fill(bx, by);
        acc = 0; cnt = 0;
        for (y = 1; y < bh - 1; y++) {
          for (x = 1; x < bw - 1; x++) {
            c = lam[y * bw + x];
            lap = 4 * c - lam[y * bw + x - 1] - lam[y * bw + x + 1] - lam[(y - 1) * bw + x] - lam[(y + 1) * bw + x];
            acc += lap * lap;
            cnt++;
          }
        }
        sigma = Math.sqrt(acc / cnt / 20);
        if (sigma < 40) sigmas.push(sigma);
      }
    }
    sigmas.sort(function (a, b) { return a - b; });
    var noise = sigmas.length ? sigmas[Math.floor(sigmas.length * 0.25)] : 0;
    var nv = noise * noise;
    var lut = sigmaLut();
    stride = Math.max(1, Math.ceil(Math.sqrt((w * h) / 300000)));
    for (by = 0; by < nby; by++) {
      for (bx = 0; bx < nbx; bx++) {
        fill(bx, by);
        step = (by * nbx + bx) % stride;
        for (y = step; y < bh; y += stride) {
          for (x = 4 + step; x < bw - 4; x += stride) {
            g2 = Math.abs(lam[y * bw + x + 1] - lam[y * bw + x - 1]) * 0.5;
            g4 = Math.abs(lam[y * bw + x + 2] - lam[y * bw + x - 2]) * 0.25;
            g8 = Math.abs(lam[y * bw + x + 4] - lam[y * bw + x - 4]) * 0.125;
            g2 = Math.sqrt(Math.max(g2 * g2 - 0.5 * nv, 0));
            g4 = Math.sqrt(Math.max(g4 * g4 - 0.25 * nv, 0));
            g8 = Math.sqrt(Math.max(g8 * g8 - 0.125 * nv, 0));
            /* a real slope, not shading; and a step-like one (a blurred step
               has g2 >= g4 >= g8): lines and bumps narrower than the 8 px
               window would read as very wide */
            if (g2 > 3 * noise && g2 > 1.5 && g8 > 1e-4 && g2 >= 0.9 * g4 && g4 >= 0.9 * g8) {
              var rho = g2 / g8;
              if (rho < 0.6) rho = 0.6;
              if (rho > 4.6) rho = 4.6;
              var sg = lut[Math.round((4.6 - rho) * 26)];
              widths.push(sg < 0.2 ? 0.2 : sg > 12 ? 12 : sg);
            }
          }
        }
      }
    }
    widths.sort(function (a, b) { return a - b; });
    var nw = widths.length, q = [0.25, 0.4, 0.6, 0.75], out = [], i;
    var sig50 = 0.8, quants = null;
    if (nw >= 40) {
      for (i = 0; i < 4; i++) out.push(widths[Math.min(nw - 1, Math.floor(nw * q[i]))]);
      sig50 = out[1];
      quants = out;
    }
    return { noise: noise, sigma: sig50, soft: clamp((sig50 - 1.2) / 2.2, 0, 1), quantiles: quants };
  }

  /* normal CDF (Abramowitz-Stegun 7.1.26) */
  function normCdf(z) {
    var t = 1 / (1 + 0.2316419 * Math.abs(z));
    var poly = t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
    var e = Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI);
    return z > 0 ? 1 - e * poly : e * poly;
  }

  /* relative gradient of a step edge blurred with sigma, read with a central
     difference over b pixels */
  function edgeGrad(sigma, b) {
    return (2 * normCdf(b / (2 * sigma)) - 1) / b;
  }

  /* sigma from the ratio g(2) / g(8): 4 for a perfect step, 1 for a very
     wide one. Table index i holds sigma for ratio 4.6 - i / 26 */
  var SIGMA_TABLE = null;
  function sigmaLut() {
    if (SIGMA_TABLE) return SIGMA_TABLE;
    var table = [];
    for (var i = 0; i <= Math.round((4.6 - 0.6) * 26); i++) {
      var rho = 4.6 - i / 26;
      var lo = 0.02, hi = 40;
      for (var it = 0; it < 40; it++) {
        var mid = Math.sqrt(lo * hi);
        if (edgeGrad(mid, 2) / edgeGrad(mid, 8) > rho) lo = mid; else hi = mid;
      }
      table.push(Math.sqrt(lo * hi));
    }
    SIGMA_TABLE = table;
    return table;
  }

  /* what a strength of 1 applies for tone */
  function toneTargets(st, noise) {
    /* 18% grey for the median pixel; bright scenes keep their high key,
       dark scenes their low key (own engineering choice) */
    var target = st.mean > 184 ? 0.30 : st.mean < 72 ? 0.12 : 0.18;
    /* a very dark file is lifted less when it is noisy, because the noise
       is lifted with it */
    var lim = noise > 6 ? 1.6 : 2.2;
    /* a picture that is half black or half white (night sky, document scan,
       object on white) keeps its key: at most 3/4 stop either way, and a
       quarter stop when the half is pure black or pure white */
    var m = st.median;
    var reach = m <= 4 || m >= 252 ? 0.25 : m <= 8 || m >= 250 ? 0.75 : m < 30 ? 0.75 + (lim - 0.75) * (m - 8) / 22
      : m > 225 ? 0.75 + (lim - 0.75) * (250 - m) / 25 : lim;
    var ev = clamp(Math.log(target / Math.max(0.002, toLin(st.median))) / Math.LN2, -reach, reach);
    if (Math.abs(ev) < 0.08) ev = 0;
    /* where the two ends of the histogram land after that exposure: the
       contrast stretch is judged on them, never counted twice with it */
    var gain = Math.pow(2, ev);
    var lo = toSrgb(Math.min(1, toLin(st.p005) * gain)), hi = toSrgb(Math.min(1, toLin(st.p995) * gain));
    var stretch = 238 / Math.max(40, hi - lo);
    if (stretch < 1.12) stretch = 1;
    /* amplification cap, like a histogram clip limit; stricter when noisy */
    return { ev: ev, stretch: Math.min(stretch, noise > 5 ? 2.2 : 3.0), lo: lo, hi: hi };
  }

  function recommend(an) {
    var st = an.post;
    var tone = toneTargets(st, an.noise);
    var satFactor = clamp((0.60 - st.satMean) / 0.40, 0.5, 1);
    var wb = st.wb;
    var maxDev = Math.max(Math.abs(wb[0] - 1), Math.abs(wb[1] - 1), Math.abs(wb[2] - 1));
    /* only as far as the neutral surface in the picture can be trusted */
    var neutral = st.wbConf;
    /* warm casts stay on faces: skin should not turn grey */
    var skinFactor = wb[0] < 0.995 ? 1 - 0.5 * clamp(st.skinFrac / 0.25, 0, 1) : 1;
    var calm = clamp((9 - an.noise) / 5, 0.3, 1);
    /* a black-and-white picture has nothing to make more vivid */
    var colourful = clamp((st.satNeutral - 0.04) / 0.06, 0, 1);
    return {
      light: Math.round(clamp(Math.abs(tone.ev) * 45, 0, 100) * (tone.ev > 0 ? calm : 1)),
      contrast: Math.round(clamp((tone.stretch - 1) * 62, 0, 100)),
      color: Math.round(maxDev < 0.03 ? 0 : clamp(maxDev * 450 * satFactor * skinFactor * neutral, 0, 100)),
      vibrance: Math.round(clamp((0.21 - st.satNeutral) * 400, 0, 100) * (1 - 0.6 * clamp(st.skinFrac / 0.3, 0, 1)) * colourful),
      dehaze: Math.round(an.hazeScore),
      sharpness: Math.round(clamp((an.soft - 0.08) / 0.8, 0, 1) * 100 * calm),
      denoise: Math.round(clamp((an.noise * Math.pow(2, tone.ev * calm / 2) - 1.6) * 11, 0, 100)),
    };
  }

  function analyze(data, w, h) {
    var thumb = boxAverage(data, w, h, THUMB, THUMB);
    var base = measure(thumb);
    var bm = blockMetrics(data, w, h);
    /* haze = a dark channel that never gets dark, together with lifted
       blacks and a compressed range; a picture with true blacks is clear,
       and so is a grey scene (a moon on a grey sky has no blacks either,
       but its darkest pixels are far from the veil) */
    var flat = clamp((200 - base.range) / 90, 0, 1);
    var lifted = clamp((base.p005 - 30) / 50, 0, 1);
    var hazeScore = clamp((base.haze - 40) * 1.7, 0, 100) * (0.25 + 0.75 * flat) * lifted;
    var an = {
      mean: base.mean,
      median: base.median,
      p005: base.p005,
      p995: base.p995,
      range: base.range,
      satMean: base.satMean,
      skinFrac: base.skinFrac,
      haze: base.haze,
      hazeScore: Math.round(hazeScore),
      noise: bm.noise,
      sigma: bm.sigma,
      soft: bm.soft,
      sigmaQ: bm.quantiles,
      wb: base.wb,
      base: base,
    };
    var plan = null, post = base;
    an.thumb = thumb;
    if (hazeScore >= 5) {
      plan = dehazePlan(thumb, 0.95);
      post = measure(dehazeThumb(thumb, plan, hazeScore / 100));
    }
    an.plan = plan;
    an.post = post;
    an.rec = recommend(an);
    return an;
  }
  /* ------------------------------------------------------------------ */
  /* Pixel engines (all keep the alpha channel untouched)                 */
  /* ------------------------------------------------------------------ */

  var MIX_KEYS = ['reds', 'oranges', 'yellows', 'greens', 'aquas', 'blues', 'purples', 'magentas'];

  /* separable [1 2 1] / 4 blur between two buffers */
  function blurPass(src, dst, w, h, horizontal) {
    var x, y, k, o;
    if (horizontal) {
      for (y = 0; y < h; y++) {
        var row = y * w * 4;
        for (x = 0; x < w; x++) {
          var xa = (x > 0 ? x - 1 : 0) * 4 + row;
          var xb = x * 4 + row;
          var xc = (x < w - 1 ? x + 1 : w - 1) * 4 + row;
          o = xb;
          for (k = 0; k < 4; k++) dst[o + k] = (src[xa + k] + 2 * src[xb + k] + src[xc + k]) / 4;
        }
      }
    } else {
      var rl = w * 4;
      for (y = 0; y < h; y++) {
        var ya = (y > 0 ? y - 1 : 0) * rl;
        var yb = y * rl;
        var yc = (y < h - 1 ? y + 1 : h - 1) * rl;
        for (x = 0; x < w; x++) {
          var xo = x * 4;
          o = yb + xo;
          for (k = 0; k < 4; k++) dst[o + k] = (src[ya + xo + k] + 2 * src[yb + xo + k] + src[yc + xo + k]) / 4;
        }
      }
    }
  }

  /* blurred COPY of an image: one pass is a sigma of about 0.5 px */
  function blurCopy(data, w, h, passes) {
    var a = new Uint8ClampedArray(data.length), b = new Uint8ClampedArray(data.length);
    var src = data, i;
    for (i = 0; i < passes; i++) {
      blurPass(src, a, w, h, true);
      blurPass(a, b, w, h, false);
      src = b;
    }
    return b;
  }

  /* single-channel box blur with running sums (any radius, same cost) */
  function boxBlurPlane(src, w, h, r) {
    var tmp = new Float32Array(w * h), out = new Float32Array(w * h);
    var win = 2 * r + 1, x, y, k, s;
    for (y = 0; y < h; y++) {
      s = 0;
      for (k = -r; k <= r; k++) s += src[y * w + (k < 0 ? 0 : k >= w ? w - 1 : k)];
      for (x = 0; x < w; x++) {
        tmp[y * w + x] = s / win;
        s += src[y * w + (x + r + 1 >= w ? w - 1 : x + r + 1)] - src[y * w + (x - r < 0 ? 0 : x - r)];
      }
    }
    for (x = 0; x < w; x++) {
      s = 0;
      for (k = -r; k <= r; k++) s += tmp[(k < 0 ? 0 : k >= h ? h - 1 : k) * w + x];
      for (y = 0; y < h; y++) {
        out[y * w + x] = s / win;
        s += tmp[(y + r + 1 >= h ? h - 1 : y + r + 1) * w + x] - tmp[(y - r < 0 ? 0 : y - r) * w + x];
      }
    }
    return out;
  }

  /* edge-preserving denoise: separable bilateral approximation */
  function bilateralPass(src, dst, w, h, radius, lut, horizontal) {
    var n = w * h;
    var lum = new Uint8Array(n);
    var i, p, k, j, wt, idx, lc, wsum, r, g, b, o, x, y, xx, yy, q, dl;
    for (i = 0, p = 0; i < n; i++, p += 4) lum[i] = (src[p] * 77 + src[p + 1] * 150 + src[p + 2] * 29) >> 8;
    if (horizontal) {
      for (y = 0; y < h; y++) {
        var row = y * w;
        for (x = 0; x < w; x++) {
          idx = row + x;
          lc = lum[idx];
          wsum = 0; r = 0; g = 0; b = 0;
          for (k = -radius; k <= radius; k++) {
            xx = x + k;
            if (xx < 0) xx = 0; else if (xx >= w) xx = w - 1;
            j = row + xx;
            dl = lc - lum[j];
            wt = lut[dl < 0 ? -dl : dl];
            q = j * 4;
            r += src[q] * wt; g += src[q + 1] * wt; b += src[q + 2] * wt;
            wsum += wt;
          }
          o = idx * 4;
          dst[o] = r / wsum; dst[o + 1] = g / wsum; dst[o + 2] = b / wsum; dst[o + 3] = src[o + 3];
        }
      }
    } else {
      for (var x2 = 0; x2 < w; x2++) {
        for (var y2 = 0; y2 < h; y2++) {
          idx = y2 * w + x2;
          lc = lum[idx];
          wsum = 0; r = 0; g = 0; b = 0;
          for (k = -radius; k <= radius; k++) {
            yy = y2 + k;
            if (yy < 0) yy = 0; else if (yy >= h) yy = h - 1;
            j = yy * w + x2;
            dl = lc - lum[j];
            wt = lut[dl < 0 ? -dl : dl];
            q = j * 4;
            r += src[q] * wt; g += src[q + 1] * wt; b += src[q + 2] * wt;
            wsum += wt;
          }
          o = idx * 4;
          dst[o] = r / wsum; dst[o + 1] = g / wsum; dst[o + 2] = b / wsum; dst[o + 3] = src[o + 3];
        }
      }
    }
  }

  function denoise(data, w, h, strength) {
    if (strength <= 0) return data;
    var radius = strength < 30 ? 1 : strength < 70 ? 2 : 3;
    var sigma = 3 + strength * 0.37;
    var lut = new Float32Array(256);
    for (var d = 0; d < 256; d++) lut[d] = Math.exp(-(d * d) / (2 * sigma * sigma));
    var tmp = new Uint8ClampedArray(data.length);
    bilateralPass(data, tmp, w, h, radius, lut, true);
    var out = new Uint8ClampedArray(data.length);
    bilateralPass(tmp, out, w, h, radius, lut, false);
    return out;
  }

  function applyLut(data, lut) {
    for (var i = 0; i < data.length; i += 4) {
      data[i] = lut[data[i]];
      data[i + 1] = lut[data[i + 1]];
      data[i + 2] = lut[data[i + 2]];
    }
  }

  function applyLuts3(data, lr, lg, lb) {
    for (var i = 0; i < data.length; i += 4) {
      data[i] = lr[data[i]];
      data[i + 1] = lg[data[i + 1]];
      data[i + 2] = lb[data[i + 2]];
    }
  }

  /* multiplicative gain in linear light, encoded back to sRGB */
  function gainLut(g) {
    var lut = new Uint8ClampedArray(256);
    for (var v = 0; v < 256; v++) lut[v] = toSrgb(toLin(v) * g);
    return lut;
  }

  /* exposure in linear light with a soft shoulder above 80% so a
     brightening move never blows pure white */
  function expose(x, ev) {
    var g = Math.pow(2, ev);
    var y = x * g;
    if (g > 1 && y > 0.8) {
      var u = (y - 0.8) / 0.2, U = (g - 0.8) / 0.2;
      y = 0.8 + 0.2 * Math.tanh(u) / Math.tanh(U);
    }
    return y;
  }

  /* simple sRGB-space curve through a LUT (contrast pivot, black fade) */
  function curveLut(data, fn) {
    var lut = new Uint8ClampedArray(256);
    for (var v = 0; v < 256; v++) lut[v] = clamp(fn(v), 0, 255);
    applyLut(data, lut);
  }

  /* tone: auto light + auto contrast + the advanced light set, composed
     into ONE curve applied to R, G and B alike (neutral stays neutral) */
  function buildToneLut(an, sLight, sContrast, adv) {
    var st = an.post;
    var tone = toneTargets(st, an.noise);
    /* the stretch ends are taken after the auto light, so that the two are
       never counted on top of each other */
    var g = sLight > 0 ? Math.pow(2, tone.ev * sLight) : 1;
    var lo = toSrgb(Math.min(1, toLin(st.p005) * g));
    var hi = Math.max(toSrgb(Math.min(1, toLin(st.p995) * g)), lo + 40);
    var slopeMax = (238 / (hi - lo)) * 1.3;
    if (slopeMax > 3.5) sContrast = Math.min(sContrast, 2.5 / (slopeMax - 1));
    var lut = new Uint8ClampedArray(256);
    var w, z, fz, kc, wp, bp;
    for (var v = 0; v < 256; v++) {
      var lin = toLin(v);
      if (sLight > 0) lin = expose(lin, tone.ev * sLight);
      if (adv && adv.exposure) lin = expose(lin, adv.exposure / 100 * 2);
      var s = toSrgb(lin) / 255;
      if (adv) {
        if (adv.shadows) {
          /* a gamma blend, monotone by construction: opening lifts the
             darkest tones most, deepening darkens them; 60% of it at 100 */
          var ts = Math.abs(adv.shadows) / 100 * 0.6;
          s = adv.shadows > 0 ? s + ts * (Math.sqrt(s) - s) : s - ts * (s - Math.pow(s, 2.5));
        }
        if (adv.highlights) {
          /* the same on the mirror of the tone: pulling highlights down
             lifts the inverted shadows, brightening them deepens those */
          var hm = 1 - s, th = Math.abs(adv.highlights) / 100 * 0.6;
          hm = adv.highlights < 0 ? hm + th * (Math.sqrt(hm) - hm) : hm - th * (hm - Math.pow(hm, 2.5));
          s = 1 - hm;
        }
        if (adv.whites || adv.blacks) {
          wp = 1 - 0.25 * adv.whites / 100;
          bp = 0.25 * adv.blacks / 100;
          if (wp - bp < 0.25) { kc = (wp - bp) / 0.25; wp = 0.5 + (wp - 0.5) * kc; bp = 0.5 + (bp - 0.5) * kc; }
          s = (s - bp) / (wp - bp);
        }
      }
      if (s < 0) s = 0; else if (s > 1) s = 1;
      if (sContrast > 0) {
        /* lo -> 8, hi -> 246 with gentle ends: shadows and highlights
           are pulled toward the ends, nothing is crushed to 0 or 255 */
        z = (s * 255 - lo) / (hi - lo);
        if (z < 0) z = 0; else if (z > 1) z = 1;
        fz = z - 0.3 * Math.sin(2 * Math.PI * z) / (2 * Math.PI);
        s = s + sContrast * ((8 + 238 * fz) / 255 - s);
      }
      if (adv && adv.contrast) {
        kc = adv.contrast > 0 ? 1 + adv.contrast / 100 * 0.9 : 1 + adv.contrast / 100;
        s = 0.5 + (s - 0.5) * kc;
        if (s < 0) s = 0; else if (s > 1) s = 1;
      }
      lut[v] = s * 255;
    }
    return lut;
  }

  /* dark channel prior recovery at working resolution, the transmission
     map sampled bilinearly from the thumbnail grid */
  function dehazeApply(data, w, h, plan, s) {
    var tt = plan.t, A = plan.A, n = THUMB;
    var fx = new Float32Array(w), x0s = new Int32Array(w), x1s = new Int32Array(w);
    var x, gx, y, gy, y0, y1, fy, t, m, c, i;
    for (x = 0; x < w; x++) {
      gx = (x + 0.5) * n / w - 0.5;
      if (gx < 0) gx = 0; else if (gx > n - 1) gx = n - 1;
      x0s[x] = gx | 0;
      x1s[x] = x0s[x] + 1 >= n ? n - 1 : x0s[x] + 1;
      fx[x] = gx - x0s[x];
    }
    var ar = A[0], ag = A[1], ab = A[2];
    for (y = 0; y < h; y++) {
      gy = (y + 0.5) * n / h - 0.5;
      if (gy < 0) gy = 0; else if (gy > n - 1) gy = n - 1;
      y0 = gy | 0;
      y1 = y0 + 1 >= n ? n - 1 : y0 + 1;
      fy = gy - y0;
      var r0 = y0 * n, r1 = y1 * n;
      var row = y * w * 4;
      for (x = 0; x < w; x++) {
        var xa = fx[x], xb = 1 - xa, yb = 1 - fy;
        var xi0 = x0s[x], xi1 = x1s[x];
        t = tt[r0 + xi0] * xb * yb + tt[r0 + xi1] * xa * yb + tt[r1 + xi0] * xb * fy + tt[r1 + xi1] * xa * fy;
        if (t < 0.1) t = 0.1; else if (t > 1) t = 1;
        /* v + s * ((v - A) / t + A - v) */
        m = 1 - s + s / t;
        c = s * (1 - 1 / t);
        i = row + x * 4;
        data[i] = data[i] * m + ar * c;
        data[i + 1] = data[i + 1] * m + ag * c;
        data[i + 2] = data[i + 2] * m + ab * c;
      }
    }
  }

  /* negative dehaze: lay a veil of the atmospheric colour over the frame */
  function hazeApply(data, ar, ag, ab, s) {
    for (var i = 0; i < data.length; i += 4) {
      data[i] = data[i] + s * (ar - data[i]);
      data[i + 1] = data[i + 1] + s * (ag - data[i + 1]);
      data[i + 2] = data[i + 2] + s * (ab - data[i + 2]);
    }
  }

  /* vibrance (weighted lift: muted colours gain most, skin about a
     quarter of it) and plain saturation. Maximum value is preserved. */
  function vibranceSat(data, vibK, satK) {
    for (var i = 0; i < data.length; i += 4) {
      var r = data[i], g = data[i + 1], b = data[i + 2];
      var mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
      var mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
      var c = mx - mn;
      if (c < 2 || mx === 0) continue;
      var s = c / mx;
      var w = (1 - s) * (1 - s);
      if (vibK !== 0) {
        if (r > g && g > b && r - b > 14 && r - b < 110 && r > 95 && s > 0.12 && s < 0.6) w *= 0.25;
        w *= vibK;
      }
      var f = (1 + satK) * (1 + w);
      if (f < 0) f = 0;
      var c2 = c * f;
      if (c2 > mx) c2 = mx;
      var k = c2 / c;
      data[i] = mx - (mx - r) * k;
      data[i + 1] = mx - (mx - g) * k;
      data[i + 2] = mx - (mx - b) * k;
    }
  }

  /* rotation of the chroma about the luma axis: hue shifts, brightness kept */
  function hueMatrix(deg) {
    var th = deg * Math.PI / 180, co = Math.cos(th), si = Math.sin(th);
    var u = [LR, LG, LB], m = [];
    for (var k = 0; k < 3; k++) {
      var c0 = (k === 0 ? 1 : 0) - u[k], c1 = (k === 1 ? 1 : 0) - u[k], c2 = (k === 2 ? 1 : 0) - u[k];
      var x0 = LG * c2 - LB * c1, x1 = LB * c0 - LR * c2, x2 = LR * c1 - LG * c0;
      m.push(u[k] + c0 * co + x0 * si, u[k] + c1 * co + x1 * si, u[k] + c2 * co + x2 * si);
    }
    return m; /* column-major: out[r] = m[r] * in0 + m[3 + r] * in1 + m[6 + r] * in2 */
  }

  function hueApply(data, m) {
    for (var i = 0; i < data.length; i += 4) {
      var r = data[i], g = data[i + 1], b = data[i + 2];
      data[i] = m[0] * r + m[3] * g + m[6] * b;
      data[i + 1] = m[1] * r + m[4] * g + m[7] * b;
      data[i + 2] = m[2] * r + m[5] * g + m[8] * b;
    }
  }

  function hueDeg(r, g, b, mx, mn, c) {
    if (c <= 0) return 0;
    var h = mx === r ? (g - b) / c : mx === g ? (b - r) / c + 2 : (r - g) / c + 4;
    h *= 60;
    if (h < 0) h += 360;
    h |= 0;
    return h > 359 ? 359 : h;
  }

  /* per-degree tables for the eight colour ranges (mixed by the caller) */
  function mixTables(mix) {
    var H = new Float32Array(360), S = new Float32Array(360), L = new Float32Array(360), any = false;
    if (!mix) return { H: H, S: S, L: L, any: false };
    for (var d = 0; d < 360; d++) {
      var hs = 0, ss = 0, ls = 0;
      for (var k = 0; k < 8; k++) {
        var e = mix[k];
        if (!e || (!e.hue && !e.sat && !e.lum)) continue;
        var dist = Math.abs(d - HUE_CENTRES[k]);
        if (dist > 180) dist = 360 - dist;
        var wt = 1 - dist / 45;
        if (wt <= 0) continue;
        hs += e.hue * wt; ss += e.sat * wt; ls += e.lum * wt;
        any = true;
      }
      H[d] = hs * 0.3;
      S[d] = ss / 100 * 0.6;
      L[d] = ls / 100 * 0.4;
    }
    return { H: H, S: S, L: L, any: any };
  }

  function colourMixApply(data, tab) {
    if (!tab.any) return;
    for (var i = 0; i < data.length; i += 4) {
      var r = data[i], g = data[i + 1], b = data[i + 2];
      var mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
      var mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
      var c = mx - mn;
      if (c < 2) continue;
      var hue = hueDeg(r, g, b, mx, mn, c);
      var hs = tab.H[hue], ss = tab.S[hue], ls = tab.L[hue];
      if (hs === 0 && ss === 0 && ls === 0) continue;
      var y = LR * r + LG * g + LB * b;
      var cr = r - y, cg = g - y, cb = b - y;
      if (hs !== 0) {
        var t = hs * Math.PI / 180, co = Math.cos(t), si = Math.sin(t);
        var nr = cr * co + (LG * cb - LB * cg) * si;
        var ng = cg * co + (LB * cr - LR * cb) * si;
        var nb = cb * co + (LR * cg - LG * cr) * si;
        cr = nr; cg = ng; cb = nb;
      }
      var fl = 1 + ls, fc = 1 + ss;
      data[i] = y * fl + cr * fc;
      data[i + 1] = y * fl + cg * fc;
      data[i + 2] = y * fl + cb * fc;
    }
  }

  /* unit chroma of a pure hue (luma removed, biggest component = 1) */
  function tintChroma(hue) {
    var hp = ((hue % 360) + 360) % 360 / 60;
    var x = 1 - Math.abs((hp % 2) - 1);
    var rgb = hp < 1 ? [1, x, 0] : hp < 2 ? [x, 1, 0] : hp < 3 ? [0, 1, x] : hp < 4 ? [0, x, 1] : hp < 5 ? [x, 0, 1] : [1, 0, x];
    var y = LR * rgb[0] + LG * rgb[1] + LB * rgb[2];
    var cr = rgb[0] - y, cg = rgb[1] - y, cb = rgb[2] - y;
    var mx = Math.max(Math.abs(cr), Math.abs(cg), Math.abs(cb)) || 1;
    return [cr / mx, cg / mx, cb / mx];
  }

  /* black & white: luma per hue range (the "mix"), optional toning */
  function monoApply(data, amount, tabB, tint, tintSat) {
    var noMix = !tabB || !tabB.any;
    var toned = tint && tintSat > 0;
    for (var i = 0; i < data.length; i += 4) {
      var r = data[i], g = data[i + 1], b = data[i + 2];
      var y = LR * r + LG * g + LB * b;
      var m = y;
      if (!noMix) {
        var mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
        var mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
        var c = mx - mn;
        m = c < 2 ? y : clamp(y * tabB.B[hueDeg(r, g, b, mx, mn, c)], 0, 255);
      }
      var mr = m, mg = m, mb = m;
      if (toned) {
        var u = m / 255, kk = tintSat * u * (1 - u) * 240;
        mr = m + tint[0] * kk; mg = m + tint[1] * kk; mb = m + tint[2] * kk;
      }
      data[i] = r + amount * (mr - r);
      data[i + 1] = g + amount * (mg - g);
      data[i + 2] = b + amount * (mb - b);
    }
  }

  function mixAmountTables(mix) {
    var B = new Float32Array(360), any = false;
    if (!mix) return { B: B, any: false };
    for (var d = 0; d < 360; d++) {
      var ls = 0;
      for (var k = 0; k < 8; k++) {
        if (!mix[k]) continue;
        var dist = Math.abs(d - HUE_CENTRES[k]);
        if (dist > 180) dist = 360 - dist;
        var wt = 1 - dist / 45;
        if (wt <= 0) continue;
        ls += mix[k] * wt;
        any = true;
      }
      B[d] = 1 + ls / 100 * 0.6;
    }
    return { B: B, any: any };
  }

  /* split toning: one tint in the highlights, another in the shadows */
  function splitToneApply(data, hiHue, hiSat, shHue, shSat, balance) {
    if (hiSat <= 0 && shSat <= 0) return;
    var hc = tintChroma(hiHue), sc = tintChroma(shHue);
    for (var i = 0; i < data.length; i += 4) {
      var r = data[i], g = data[i + 1], b = data[i + 2];
      var u = (LR * r + LG * g + LB * b) / 255;
      var t = (u - 0.5) / 0.25 + 0.5 + balance;
      if (t < 0) t = 0; else if (t > 1) t = 1;
      var wm = 4 * u * (1 - u) * 70;
      var ar = (hc[0] * hiSat * t + sc[0] * shSat * (1 - t)) * wm;
      var ag = (hc[1] * hiSat * t + sc[1] * shSat * (1 - t)) * wm;
      var ab = (hc[2] * hiSat * t + sc[2] * shSat * (1 - t)) * wm;
      data[i] = r + ar; data[i + 1] = g + ag; data[i + 2] = b + ab;
    }
  }

  /* texture: fine unsharp mask (sigma about 0.5 px); negative softens */
  function textureApply(data, w, h, amount) {
    var blur = blurCopy(data, w, h, 1);
    var k = amount * 0.5;
    for (var i = 0; i < data.length; i += 4) {
      data[i] += k * (data[i] - blur[i]);
      data[i + 1] += k * (data[i + 1] - blur[i + 1]);
      data[i + 2] += k * (data[i + 2] - blur[i + 2]);
    }
  }

  /* clarity: local contrast from a large-radius luma blur */
  function clarityApply(data, w, h, amount) {
    var n = w * h;
    var lum = new Float32Array(n);
    var i, p, d;
    for (i = 0, p = 0; i < n; i++, p += 4) lum[i] = LR * data[p] + LG * data[p + 1] + LB * data[p + 2];
    var blur = boxBlurPlane(lum, w, h, Math.max(3, Math.round(Math.min(w, h) / 60)));
    var k = amount * 0.8;
    for (i = 0, p = 0; i < n; i++, p += 4) {
      d = k * (lum[i] - blur[i]);
      data[p] += d;
      data[p + 1] += d;
      data[p + 2] += d;
    }
  }

  /* single-channel [1 2 1] / 4 pass between two planes */
  function planePass(src, dst, w, h, horizontal) {
    var x, y, a, b, c;
    if (horizontal) {
      for (y = 0; y < h; y++) {
        var row = y * w;
        for (x = 0; x < w; x++) {
          a = src[row + (x > 0 ? x - 1 : 0)];
          b = src[row + x];
          c = src[row + (x < w - 1 ? x + 1 : w - 1)];
          dst[row + x] = (a + 2 * b + c) / 4;
        }
      }
    } else {
      for (y = 0; y < h; y++) {
        var up = (y > 0 ? y - 1 : 0) * w, mid = y * w, dn = (y < h - 1 ? y + 1 : h - 1) * w;
        for (x = 0; x < w; x++) dst[mid + x] = (src[up + x] + 2 * src[mid + x] + src[dn + x]) / 4;
      }
    }
  }

  /* a Gaussian-like blurred copy of a plane at any width: three box passes of
     radius r add a variance of r(r + 1), the rest comes from [1 2 1] passes,
     half a variance each. The source is never written */
  function blurPlane(src, w, h, sigma) {
    var r = 0, out = src, i, passes;
    while (r < 2 && Math.sqrt((r + 1) * (r + 2)) <= sigma) r++;
    if (r > 0) for (i = 0; i < 3; i++) out = boxBlurPlane(out, w, h, r);
    passes = Math.round(2 * Math.max(0.25, sigma * sigma - r * (r + 1)));
    if (passes > 12) passes = 12;
    var a = new Float32Array(w * h), b = new Float32Array(w * h);
    for (i = 0; i < passes; i++) {
      planePass(out, a, w, h, true);
      planePass(a, b, w, h, false);
      out = b;
    }
    return out;
  }

  /* unsharp mask on luma (colour noise is not amplified), with a threshold.
     `blur` is the width of the mask in pixels: a mask as wide as the blur
     measured in the picture only adds overshoot beside the edge, a wider one
     (about a pixel more) steepens the edge itself. A change may not exceed a
     quarter of the 5 x 5 range, so a hard edge gets no halo */
  function sharpenApply(data, w, h, amount, blur, threshold) {
    if (amount <= 0) return;
    var n = w * h, i, k, x, y, xx, yy, v, lo, hi;
    var plane = new Float32Array(n);
    for (i = 0, k = 0; i < n; i++, k += 4) plane[i] = LR * data[k] + LG * data[k + 1] + LB * data[k + 2];
    var mask = blurPlane(plane, w, h, blur);
    var tmpLo = new Uint8Array(n), tmpHi = new Uint8Array(n), loA = new Uint8Array(n), hiA = new Uint8Array(n);
    for (y = 0; y < h; y++) {
      var row = y * w;
      for (x = 0; x < w; x++) {
        lo = 255; hi = 0;
        for (xx = x - 2; xx <= x + 2; xx++) {
          v = plane[row + (xx < 0 ? 0 : xx >= w ? w - 1 : xx)] + 0.5;
          v = v | 0;
          if (v < lo) lo = v;
          if (v > hi) hi = v;
        }
        tmpLo[row + x] = lo; tmpHi[row + x] = hi;
      }
    }
    for (x = 0; x < w; x++) {
      for (y = 0; y < h; y++) {
        lo = 255; hi = 0;
        for (yy = y - 2; yy <= y + 2; yy++) {
          var q = (yy < 0 ? 0 : yy >= h ? h - 1 : yy) * w + x;
          if (tmpLo[q] < lo) lo = tmpLo[q];
          if (tmpHi[q] > hi) hi = tmpHi[q];
        }
        loA[y * w + x] = lo; hiA[y * w + x] = hi;
      }
    }
    for (i = 0, k = 0; i < n; i++, k += 4) {
      var d = plane[i] - mask[i];
      if (d > threshold || d < -threshold) {
        var lim = 0.25 * (hiA[i] - loA[i]);
        if (lim > 40) lim = 40;
        d *= amount;
        if (d > lim) d = lim; else if (d < -lim) d = -lim;
        data[k] += d; data[k + 1] += d; data[k + 2] += d;
      }
    }
  }

  /* colour noise: chroma taken from a blurred copy, luma kept */
  function colorNoiseApply(data, w, h, s) {
    var blur = blurCopy(data, w, h, 4);
    for (var i = 0; i < data.length; i += 4) {
      var y = LR * data[i] + LG * data[i + 1] + LB * data[i + 2];
      var yb = LR * blur[i] + LG * blur[i + 1] + LB * blur[i + 2];
      data[i] += s * (blur[i] - yb - data[i] + y);
      data[i + 1] += s * (blur[i + 1] - yb - data[i + 1] + y);
      data[i + 2] += s * (blur[i + 2] - yb - data[i + 2] + y);
    }
  }

  /* radial darkening (negative) or lightening (positive) */
  function vignetteApply(data, w, h, v, mid) {
    var cx = (w - 1) / 2, cy = (h - 1) / 2;
    var midR = 0.3 + 0.6 * clamp(mid, 0, 100) / 100;
    var span = Math.max(0.12, 1.4142 - midR);
    var g = v * 0.75;
    for (var y = 0; y < h; y++) {
      var dy = cy > 0 ? (y - cy) / cy : 0;
      for (var x = 0; x < w; x++) {
        var dx = cx > 0 ? (x - cx) / cx : 0;
        var d = (Math.sqrt(dx * dx + dy * dy) - midR) / span;
        if (d <= 0) continue;
        if (d > 1) d = 1;
        d = d * d * (3 - 2 * d);
        var f = 1 + g * d;
        var i = (y * w + x) * 4;
        data[i] *= f; data[i + 1] *= f; data[i + 2] *= f;
      }
    }
  }

  /* film-like luma grain from a position hash: deterministic, no seed state.
     `size` (v1.16.13b) blocks the hash cells so the specks grow — same seed,
     same bytes, preview and export identical. */
  function grainApply(data, w, h, g, size) {
    var amp = g / 100 * 20;
    var step = Math.max(1, Math.round(size || 1));
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var gx = Math.floor(x / step), gy = Math.floor(y / step);
        var hs = Math.imul(gx + 1, 374761393) + Math.imul(gy + 1, 668265263);
        hs = Math.imul(hs ^ (hs >>> 13), 1274126177);
        var n = ((hs >>> 0) % 2001) / 1000 - 1;
        var i = (y * w + x) * 4;
        var u = data[i] / 255;
        var a = amp * n * (1 - 0.75 * u * u);
        data[i] += a; data[i + 1] += a; data[i + 2] += a;
      }
    }
  }

  var EFFECT_KEYS = ['light', 'contrast', 'color', 'vibrance', 'dehaze', 'sharpness', 'denoise'];
  var ADV_ZERO_KEYS = ['exposure', 'contrast', 'highlights', 'shadows', 'whites', 'blacks', 'temperature', 'tint',
    'vibrance', 'saturation', 'hue', 'texture', 'clarity', 'dehaze', 'sharpenAmount', 'colorNoise', 'vignette',
    'grain', 'monoAmount', 'splitHighlightsSat', 'splitShadowsSat'];

  function advancedIsNeutral(adv) {
    if (!adv) return true;
    var i, k;
    for (i = 0; i < ADV_ZERO_KEYS.length; i++) if (adv[ADV_ZERO_KEYS[i]]) return false;
    var cm = adv.colorMix, mm = adv.monoMix;
    for (k = 0; k < 8; k++) {
      if (cm && cm[MIX_KEYS[k]] && (cm[MIX_KEYS[k]].hue || cm[MIX_KEYS[k]].sat || cm[MIX_KEYS[k]].lum)) return false;
      if (mm && mm[MIX_KEYS[k]]) return false;
    }
    return !(adv.monoTintSat > 0 && adv.monoAmount > 0);
  }

  /* a number as the engine needs it: inside [lo, hi], or the default */
  function numc(v, lo, hi, dflt) {
    return typeof v === 'number' && isFinite(v) ? (v < lo ? lo : v > hi ? hi : v) : dflt;
  }

  /* The advanced block as the engine reads it: every value present, finite
     and inside its range. A value the UI leaves out is a neutral 0 — an
     undefined one used to turn the whole job into NaN (and so into a
     black frame). */
  function advancedFull(adv) {
    if (!adv) return adv;
    var i, k, e;
    var o = {};
    for (i = 0; i < ADV_ZERO_KEYS.length; i++) o[ADV_ZERO_KEYS[i]] = numc(adv[ADV_ZERO_KEYS[i]], -150, 150, 0);
    o.exposure = numc(adv.exposure, -100, 100, 0);
    o.contrast = numc(adv.contrast, -100, 100, 0);
    o.highlights = numc(adv.highlights, -100, 100, 0);
    o.shadows = numc(adv.shadows, -100, 100, 0);
    o.whites = numc(adv.whites, -100, 100, 0);
    o.blacks = numc(adv.blacks, -100, 100, 0);
    o.sharpenAmount = numc(adv.sharpenAmount, 0, 100, 0);
    o.sharpenRadius = numc(adv.sharpenRadius, 0.3, 3, 1);
    o.colorNoise = numc(adv.colorNoise, 0, 100, 0);
    o.vignetteMid = numc(adv.vignetteMid, 0, 100, 50);
    o.grain = numc(adv.grain, 0, 100, 0);
    o.grainSize = numc(adv.grainSize, 1, 4, 1);
    o.splitHighlightsHue = numc(adv.splitHighlightsHue, 0, 360, 45);
    o.splitShadowsHue = numc(adv.splitShadowsHue, 0, 360, 215);
    o.splitBalance = numc(adv.splitBalance, -100, 100, 0);
    o.monoTintHue = numc(adv.monoTintHue, 0, 360, 40);
    o.monoTintSat = numc(adv.monoTintSat, 0, 100, 0);
    o.colorMix = {};
    o.monoMix = {};
    for (k = 0; k < 8; k++) {
      e = adv.colorMix && adv.colorMix[MIX_KEYS[k]];
      if (e) o.colorMix[MIX_KEYS[k]] = { hue: numc(e.hue, -100, 100, 0), sat: numc(e.sat, -100, 100, 0), lum: numc(e.lum, -100, 100, 0) };
      if (adv.monoMix && adv.monoMix[MIX_KEYS[k]] !== undefined) o.monoMix[MIX_KEYS[k]] = numc(adv.monoMix[MIX_KEYS[k]], -100, 100, 0);
    }
    return o;
  }

  /* the analysis as the UI receives it: plain numbers only */
  function publicAnalysis(an) {
    var tone = toneTargets(an.post, an.noise);
    return {
      mean: an.post.mean, median: an.post.median, p005: an.post.p005, p995: an.post.p995, range: an.post.range,
      satMean: an.post.satMean, satNeutral: an.post.satNeutral, skinFrac: an.post.skinFrac, haze: an.haze, hazeScore: an.hazeScore,
      noise: an.noise, blur: an.sigma, soft: an.soft, wb: an.post.wb, wbConf: an.post.wbConf, neutralFrac: an.post.neutralFrac,
      ev: tone.ev, stretch: tone.stretch, rec: an.rec,
    };
  }

  /* the pre-upscale part of the job */
  function apply(input, settings, report) {
    if (!report) report = function () {};
    var auto = settings.auto || null, adv = advancedFull(settings.advanced);
    var data = input.data, w = input.width, h = input.height;
    var s = { light: 0, contrast: 0, color: 0, vibrance: 0, dehaze: 0, sharpness: 0, denoise: 0 };
    var look = auto && auto.look && auto.look.style && auto.look.style !== 'none' ? auto.look : null;
    var lookAmt = look ? clamp(look.amount / 100, 0, 1) : 0;
    var style = look ? look.style : 'none';
    var useRec = !!(auto && auto.fix > 0);
    var i, any = lookAmt > 0 || useRec;
    for (i = 0; i < EFFECT_KEYS.length; i++) {
      var key = EFFECT_KEYS[i];
      if (!useRec && auto && auto[key] > 0) s[key] = clamp(auto[key] / 100, 0, 1);
      if (s[key] > 0) any = true;
    }
    if (!any && advancedIsNeutral(adv)) {
      return { data: data, width: w, height: h, analysis: null, s: s, adv: adv, look: null, lookAmt: 0 };
    }
    report('analyzing');
    var an = analyze(data, w, h);
    if (useRec) {
      for (i = 0; i < EFFECT_KEYS.length; i++) {
        key = EFFECT_KEYS[i];
        s[key] = clamp(auto.fix / 100, 0, 1) * an.rec[key] / 100;
      }
    }
    /* a lift raises the noise with the signal: cleaned as it will be seen */
    var seen = s.light > 0 ? Math.pow(2, toneTargets(an.post, an.noise).ev * s.light / 2) : 1;
    if (s.denoise > 0 && an.noise > 0.4) {
      report('denoise');
      data = denoise(data, w, h, clamp(an.noise * seen * 9, 0, 100) * s.denoise);
    }
    var dehazed = false;
    var wantPlan = s.dehaze > 0 || (adv && adv.dehaze !== 0);
    var plan = an.plan || (wantPlan ? dehazePlan(an.thumb, 0.95) : null);
    if (s.dehaze > 0 && plan) {
      report('dehaze');
      dehazeApply(data, w, h, plan, s.dehaze);
      dehazed = true;
    }
    if (adv && adv.dehaze > 0 && plan) {
      dehazeApply(data, w, h, plan, adv.dehaze / 100);
      dehazed = true;
    }
    if (dehazed) an.post = measure(boxAverage(data, w, h, THUMB, THUMB));
    if (adv && adv.dehaze < 0 && plan) hazeApply(data, plan.A[0], plan.A[1], plan.A[2], -adv.dehaze / 100 * 0.45);

    /* white balance: the measured cast (strength = how much of it), plus
       the manual temperature / tint, all in linear light */
    var gR = 1, gG = 1, gB = 1;
    if (s.color > 0) {
      gR = 1 + (an.post.wb[0] - 1) * s.color;
      gG = 1 + (an.post.wb[1] - 1) * s.color;
      gB = 1 + (an.post.wb[2] - 1) * s.color;
    }
    if (adv && (adv.temperature || adv.tint)) {
      var tt = adv.temperature / 100, tn = adv.tint / 100;
      gR *= Math.pow(2, 0.5 * tt + 0.125 * tn);
      gG *= Math.pow(2, -0.25 * tn);
      gB *= Math.pow(2, -0.5 * tt + 0.125 * tn);
    }
    if (style === 'warm') { gR *= 1 + 0.06 * lookAmt; gB *= 1 - 0.06 * lookAmt; }
    if (style === 'cool') { gR *= 1 - 0.06 * lookAmt; gB *= 1 + 0.08 * lookAmt; }
    if (gR !== 1 || gG !== 1 || gB !== 1) {
      report('white balance');
      applyLuts3(data, gainLut(gR), gainLut(gG), gainLut(gB));
    }

    var lightSet = !!(adv && (adv.exposure || adv.contrast || adv.highlights || adv.shadows || adv.whites || adv.blacks));
    if (s.light > 0 || s.contrast > 0 || lightSet) {
      report('tone');
      applyLut(data, buildToneLut(an, s.light, s.contrast, adv));
    }
    if (style === 'vivid') curveLut(data, function (v) { return (0.5 + (v / 255 - 0.5) * (1 + 0.18 * lookAmt)) * 255; });
    if (style === 'dramatic') curveLut(data, function (v) { return (0.5 + (v / 255 - 0.5) * (1 + 0.42 * lookAmt)) * 255; });
    if (style === 'mono') curveLut(data, function (v) { return (0.5 + (v / 255 - 0.5) * (1 + 0.2 * lookAmt)) * 255; });
    if (style === 'vintage') curveLut(data, function (v) { return (v / 255 * (1 - 0.1 * lookAmt) + 0.1 * lookAmt) * 255; });

    var vib = s.vibrance * 0.6 + (adv ? adv.vibrance / 100 * 0.5 : 0);
    var sat = adv ? adv.saturation / 100 : 0;
    if (style === 'vivid') vib += 0.45 * lookAmt;
    if (style === 'warm') vib += 0.1 * lookAmt;
    if (style === 'dramatic') vib += 0.12 * lookAmt;
    if (style === 'vintage') sat -= 0.22 * lookAmt;
    if (vib !== 0 || sat !== 0) {
      report('colour');
      vibranceSat(data, vib, sat);
    }
    if (adv && adv.hue) hueApply(data, hueMatrix(adv.hue * 0.6));
    if (adv && adv.colorMix) {
      var cm = [];
      for (i = 0; i < 8; i++) cm.push(adv.colorMix[MIX_KEYS[i]] || null);
      colourMixApply(data, mixTables(cm));
    }
    if (style === 'mono') monoApply(data, lookAmt, null, null, 0);
    if (adv && adv.monoAmount > 0) {
      var mm = [];
      for (i = 0; i < 8; i++) mm.push(adv.monoMix ? adv.monoMix[MIX_KEYS[i]] || 0 : 0);
      var toneIt = adv.monoTintSat > 0;
      monoApply(data, adv.monoAmount / 100, mixAmountTables(mm), toneIt ? tintChroma(adv.monoTintHue) : null, toneIt ? adv.monoTintSat / 100 : 0);
    }
    if (adv && (adv.splitHighlightsSat > 0 || adv.splitShadowsSat > 0)) {
      splitToneApply(data, adv.splitHighlightsHue, adv.splitHighlightsSat / 100, adv.splitShadowsHue, adv.splitShadowsSat / 100, adv.splitBalance / 100 * 0.3);
    }
    if (style === 'vintage') splitToneApply(data, 40, 0.35 * lookAmt, 195, 0.25 * lookAmt, 0);

    var tex = adv ? adv.texture / 100 : 0;
    var cla = adv ? adv.clarity / 100 : 0;
    if (style === 'vivid') cla += 0.22 * lookAmt;
    if (style === 'dramatic') cla += 0.5 * lookAmt;
    if (tex) { report('detail'); textureApply(data, w, h, tex); }
    if (cla) { report('detail'); clarityApply(data, w, h, cla); }
    return { data: data, width: w, height: h, analysis: an, s: s, adv: adv, look: style, lookAmt: lookAmt };
  }

  /* the post-upscale part: sharpening, colour noise, vignette, grain */
  function finish(data, w, h, job, report) {
    if (!report) report = function () {};
    var an = job.analysis, s = job.s, adv = job.adv, style = job.look, lookAmt = job.lookAmt;
    var amount = 0, blurW = 1;
    if (s.sharpness > 0) {
      amount += (0.6 + 0.9 * an.soft) * s.sharpness;
      /* the mask is sized to the blur that was measured, a little wider */
      blurW = clamp(0.6 + an.sigma * 0.9, 0.8, 3);
    }
    if (adv && adv.sharpenAmount > 0) {
      amount += adv.sharpenAmount / 100 * 2;
      blurW = clamp(adv.sharpenRadius || 1, 0.3, 3);
    }
    if (amount > 0) {
      report('sharpen');
      sharpenApply(data, w, h, amount, blurW, Math.max(2, an.noise * 1.2));
    }
    if (adv && adv.colorNoise > 0) colorNoiseApply(data, w, h, adv.colorNoise / 100);
    var vig = adv ? adv.vignette / 100 : 0;
    var grain = adv ? adv.grain : 0;
    if (style === 'vintage') { vig -= 0.28 * lookAmt; grain += 22 * lookAmt; }
    if (style === 'dramatic') vig -= 0.32 * lookAmt;
    if (style === 'mono') vig -= 0.15 * lookAmt;
    if (vig) vignetteApply(data, w, h, vig, adv ? adv.vignetteMid : 50);
    if (grain > 0) grainApply(data, w, h, grain, adv ? adv.grainSize : 1);
    return data;
  }

  return {
    THUMB: THUMB,
    LOOKS: LOOKS,
    HUE_CENTRES: HUE_CENTRES,
    clamp: clamp,
    toLin: toLin,
    toSrgb: toSrgb,
    boxAverage: boxAverage,
    measure: measure,
    dehazePlan: dehazePlan,
    blockMetrics: blockMetrics,
    toneTargets: toneTargets,
    analyze: analyze,
    /* PART2_EXPORT */
    MIX_KEYS: MIX_KEYS,
    EFFECT_KEYS: EFFECT_KEYS,
    denoise: denoise,
    expose: expose,
    buildToneLut: buildToneLut,
    dehazeApply: dehazeApply,
    vibranceSat: vibranceSat,
    hueMatrix: hueMatrix,
    mixTables: mixTables,
    apply: apply,
    finish: finish,
    publicAnalysis: publicAnalysis,
  };
})();
