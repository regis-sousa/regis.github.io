/* ==========================================================================
   FOTOGRADE — MOTOR DE ANÁLISE TÉCNICA DE QUALIDADE PARA EDIÇÃO (CLIENT-SIDE)
   100% local (zero upload) — compatível com iPhone Safari e Desktop
   ========================================================================== */

window.FotoGradeEngine = (() => {
  const PROFILES = {
    geral: {
      id: 'geral',
      name: 'Equilibrado',
      desc: 'Balanceado entre margem tonal, foco, ruído e cor.',
      weights: { dr: 30, sharpness: 30, snr: 25, color: 15 }
    },
    retrato: {
      id: 'retrato',
      name: 'Retrato',
      desc: 'Prioriza foco no sujeito, integridade de pele (canal R) e baixo ruído.',
      weights: { dr: 20, sharpness: 40, snr: 20, color: 20 }
    },
    paisagem: {
      id: 'paisagem',
      name: 'Paisagem / HDR',
      desc: 'Prioriza faixa dinâmica, zero clipping de altas luzes e nitidez.',
      weights: { dr: 42, sharpness: 28, snr: 15, color: 15 }
    },
    noturna: {
      id: 'noturna',
      name: 'Noturna / Baixa Luz',
      desc: 'Prioriza relação sinal-ruído (SNR), sombras limpas e ausência de tremido.',
      weights: { dr: 20, sharpness: 25, snr: 45, color: 10 }
    }
  };

  /* -------------------- BINARY EXIF PARSER (JPEG / HEIC / DNG / TIFF) -------------------- */
  function parseExifFromBuffer(buffer, fileName = '') {
    const view = new DataView(buffer);
    const bytes = new Uint8Array(buffer);
    const len = bytes.length;
    const exif = {
      make: null,
      model: null,
      lensModel: null,
      iso: null,
      exposureTime: null,
      exposureLabel: null,
      fNumber: null,
      focalLength: null,
      focalLength35: null,
      digitalZoom: null,
      dateTime: null,
      timestampMs: null,
      colorSpace: null,
      format: detectFormat(bytes, fileName)
    };

    // Detect Display P3 ICC hint in binary header
    exif.colorSpace = detectColorSpaceHint(bytes);

    // Locate TIFF header (II\x2A\x00 or MM\x00\x2A)
    let tiffOffset = -1;

    // 1. Direct TIFF / DNG
    if (len > 8 && isTiffHeader(view, 0)) {
      tiffOffset = 0;
    }
    // 2. JPEG APP1 Exif
    else if (len > 12 && view.getUint16(0, false) === 0xFFD8) {
      let offset = 2;
      while (offset + 4 < len) {
        const marker = view.getUint16(offset, false);
        offset += 2;
        if (marker === 0xFFE1) {
          const segLen = view.getUint16(offset, false);
          if (
            offset + 8 < len &&
            bytes[offset + 2] === 0x45 && // E
            bytes[offset + 3] === 0x78 && // x
            bytes[offset + 4] === 0x69 && // i
            bytes[offset + 5] === 0x66 && // f
            bytes[offset + 6] === 0x00 &&
            bytes[offset + 7] === 0x00
          ) {
            tiffOffset = offset + 8;
            break;
          }
          offset += segLen;
        } else if ((marker & 0xFF00) !== 0xFF00) {
          break;
        } else {
          const segLen = view.getUint16(offset, false);
          if (segLen < 2) break;
          offset += segLen;
        }
      }
    }
    // 3. HEIC / ISOBMFF / WebP scan for Exif\0\0 + TIFF
    else {
      const scanLimit = Math.min(len - 16, 262144);
      for (let i = 0; i < scanLimit; i++) {
        if (
          bytes[i] === 0x45 &&
          bytes[i + 1] === 0x78 &&
          bytes[i + 2] === 0x69 &&
          bytes[i + 3] === 0x66 &&
          bytes[i + 4] === 0x00 &&
          bytes[i + 5] === 0x00 &&
          isTiffHeader(view, i + 6)
        ) {
          tiffOffset = i + 6;
          break;
        }
      }
    }

    if (tiffOffset < 0 || tiffOffset + 8 >= len) return exif;

    const littleEndian = view.getUint16(tiffOffset, false) === 0x4949;
    const firstIfdOffset = view.getUint32(tiffOffset + 4, littleEndian);
    const ifd0 = readIfd(view, tiffOffset, tiffOffset + firstIfdOffset, littleEndian);

    if (ifd0[0x010F]) exif.make = String(ifd0[0x010F]).trim();
    if (ifd0[0x0110]) exif.model = String(ifd0[0x0110]).trim();
    if (ifd0[0x0132]) exif.dateTime = String(ifd0[0x0132]).trim();

    if (ifd0[0x8769]) {
      const exifIfd = readIfd(view, tiffOffset, tiffOffset + ifd0[0x8769], littleEndian);
      if (exifIfd[0x829A]) {
        exif.exposureTime = Number(exifIfd[0x829A]);
        exif.exposureLabel = formatExposure(exif.exposureTime);
      }
      if (exifIfd[0x829D]) exif.fNumber = Number(exifIfd[0x829D]);
      if (exifIfd[0x8827]) exif.iso = Number(Array.isArray(exifIfd[0x8827]) ? exifIfd[0x8827][0] : exifIfd[0x8827]);
      if (exifIfd[0x9003]) exif.dateTime = String(exifIfd[0x9003]).trim();
      if (exifIfd[0x920A]) exif.focalLength = Number(exifIfd[0x920A]);
      if (exifIfd[0xA405]) exif.focalLength35 = Number(exifIfd[0xA405]);
      if (exifIfd[0xA404]) exif.digitalZoom = Number(exifIfd[0xA404]);
      if (exifIfd[0xA434]) exif.lensModel = String(exifIfd[0xA434]).trim();
      if (exifIfd[0xA001] === 1 && !exif.colorSpace) exif.colorSpace = 'sRGB';
    }

    if (exif.dateTime) {
      const m = exif.dateTime.match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/);
      if (m) {
        exif.timestampMs = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime();
      }
    }

    return exif;
  }

  function isTiffHeader(view, offset) {
    if (offset + 4 > view.byteLength) return false;
    const bo = view.getUint16(offset, false);
    if (bo === 0x4949) return view.getUint16(offset + 2, true) === 0x002A;
    if (bo === 0x4D4D) return view.getUint16(offset + 2, false) === 0x002A;
    return false;
  }

  function readIfd(view, tiffStart, dirStart, le) {
    const out = {};
    if (dirStart < 0 || dirStart + 2 > view.byteLength) return out;
    const count = view.getUint16(dirStart, le);
    for (let i = 0; i < count; i++) {
      const entry = dirStart + 2 + i * 12;
      if (entry + 12 > view.byteLength) break;
      const tag = view.getUint16(entry, le);
      const type = view.getUint16(entry + 2, le);
      const numValues = view.getUint32(entry + 4, le);
      const valOffset = entry + 8;

      const typeSizes = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
      const byteSize = (typeSizes[type] || 1) * numValues;
      const dataPos = byteSize <= 4 ? valOffset : tiffStart + view.getUint32(valOffset, le);
      if (dataPos < 0 || dataPos + byteSize > view.byteLength) continue;

      if (type === 2) {
        let str = '';
        for (let c = 0; c < numValues - 1; c++) {
          const ch = view.getUint8(dataPos + c);
          if (ch === 0) break;
          str += String.fromCharCode(ch);
        }
        out[tag] = str;
      } else if (type === 3) {
        out[tag] = numValues === 1 ? view.getUint16(dataPos, le) : [view.getUint16(dataPos, le)];
      } else if (type === 4) {
        out[tag] = view.getUint32(dataPos, le);
      } else if (type === 5) {
        const num = view.getUint32(dataPos, le);
        const den = view.getUint32(dataPos + 4, le);
        out[tag] = den ? num / den : 0;
      } else if (type === 10) {
        const num = view.getInt32(dataPos, le);
        const den = view.getInt32(dataPos + 4, le);
        out[tag] = den ? num / den : 0;
      }
    }
    return out;
  }

  function detectFormat(bytes, fileName) {
    const ext = (fileName.split('.').pop() || '').toLowerCase();
    if (ext === 'dng') return 'ProRAW / DNG';
    if (ext === 'heic' || ext === 'heif') return 'HEIC';
    if (ext === 'png') return 'PNG';
    if (ext === 'webp') return 'WebP';
    if (bytes.length > 12) {
      if (bytes[0] === 0xFF && bytes[1] === 0xD8) return 'JPEG';
      if (bytes[0] === 0x89 && bytes[1] === 0x50) return 'PNG';
      const ftyp = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);
      if (ftyp === 'ftyp') return 'HEIC';
    }
    return ext ? ext.toUpperCase() : 'IMG';
  }

  function detectColorSpaceHint(bytes) {
    const limit = Math.min(bytes.length - 10, 65536);
    // Look for "Display P3" ASCII in ICC chunk
    for (let i = 0; i < limit; i++) {
      if (
        bytes[i] === 0x44 && bytes[i + 1] === 0x69 && bytes[i + 2] === 0x73 &&
        bytes[i + 3] === 0x70 && bytes[i + 4] === 0x6C && bytes[i + 5] === 0x61 &&
        bytes[i + 6] === 0x79 && bytes[i + 7] === 0x20 && bytes[i + 8] === 0x50 &&
        bytes[i + 9] === 0x33
      ) {
        return 'Display P3';
      }
    }
    return 'sRGB';
  }

  function formatExposure(sec) {
    if (!sec || sec <= 0) return null;
    if (sec >= 1) return `${sec.toFixed(1)}s`;
    const denom = Math.round(1 / sec);
    return `1/${denom}s`;
  }

  /* -------------------- IMAGE LOADING -------------------- */
  function loadImageFromBlob(blob) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => resolve({ img, url });
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Formato não decodificável neste navegador. No iPhone Safari, HEIC/JPEG funcionam nativamente.'));
      };
      img.src = url;
    });
  }

  /* -------------------- PIXEL-LEVEL TECHNICAL ANALYSIS -------------------- */
  async function analyzeImageFile(file, overrideExif = null) {
    const arrayBuffer = await file.arrayBuffer();
    const exif = overrideExif || parseExifFromBuffer(arrayBuffer, file.name);
    if (!exif.timestampMs && file.lastModified) {
      exif.timestampMs = file.lastModified;
    }

    const { img, url } = await loadImageFromBlob(file);
    const naturalWidth = img.naturalWidth || img.width;
    const naturalHeight = img.naturalHeight || img.height;

    // Normalize analysis canvas to <= 960px long edge for fast mobile performance
    const maxEdge = 960;
    const scale = Math.min(1, maxEdge / Math.max(naturalWidth, naturalHeight));
    const w = Math.max(64, Math.round(naturalWidth * scale));
    const h = Math.max(64, Math.round(naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);

    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const totalPixels = w * h;

    // 1. Histograms & Tonal Range
    const histR = new Uint32Array(256);
    const histG = new Uint32Array(256);
    const histB = new Uint32Array(256);
    const histY = new Uint32Array(256);
    const luma = new Float32Array(totalPixels);

    let clipHighLuma = 0;
    let clipHighChannel = 0;
    let clipLowLuma = 0;
    let clipR = 0, clipG = 0, clipB = 0;
    let sumR = 0, sumG = 0, sumB = 0;
    let midtoneCount = 0;

    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const yi = Math.min(255, Math.max(0, Math.round(y)));

      luma[p] = y;
      histR[r]++;
      histG[g]++;
      histB[b]++;
      histY[yi]++;

      sumR += r;
      sumG += g;
      sumB += b;

      if (yi >= 253) clipHighLuma++;
      if (yi <= 2) clipLowLuma++;
      if (yi >= 32 && yi <= 223) midtoneCount++;

      if (r >= 254) clipR++;
      if (g >= 254) clipG++;
      if (b >= 254) clipB++;
      if (r >= 254 || g >= 254 || b >= 254) clipHighChannel++;
    }

    const highlightClipPct = (clipHighLuma / totalPixels) * 100;
    const channelClipPct = (clipHighChannel / totalPixels) * 100;
    const shadowCrushPct = (clipLowLuma / totalPixels) * 100;
    const midtoneRatio = (midtoneCount / totalPixels) * 100;
    const redClipPct = (clipR / totalPixels) * 100;

    const p1 = histogramPercentile(histY, totalPixels, 0.01);
    const p50 = histogramPercentile(histY, totalPixels, 0.50);
    const p99 = histogramPercentile(histY, totalPixels, 0.99);
    const tonalSpan = p99 - p1;

    // Pillar 1: Dynamic Range & Headroom Score (0-100)
    let drScore = 92;
    // Penalize highlight clipping heavily (unrecoverable in post)
    drScore -= Math.min(48, highlightClipPct * 7.5);
    // Penalize shadow crushing moderately
    drScore -= Math.min(24, shadowCrushPct * 2.8);
    // Reward good tonal spread without flat/muddy histogram
    if (tonalSpan < 110) drScore -= (110 - tonalSpan) * 0.25;
    else if (tonalSpan >= 175 && highlightClipPct < 1.5 && shadowCrushPct < 3) drScore += 5;
    // Reward healthy midtone density
    if (midtoneRatio < 50) drScore -= (50 - midtoneRatio) * 0.28;
    // Penalize severe under/overexposure median
    if (p50 < 45) drScore -= (45 - p50) * 0.45;
    if (p50 > 215) drScore -= (p50 - 215) * 0.65;
    // Bit-depth / format headroom bonus
    if (exif.format === 'ProRAW / DNG') drScore += 8;
    else if (exif.format === 'HEIC' || exif.format === 'PNG') drScore += 3;
    drScore = clamp(Math.round(drScore), 10, 100);

    // 2. Sharpness (5x5 Grid Tenengrad + Laplacian + Subject Saliency + Motion Blur Anisotropy)
    const gridN = 5;
    const cellW = Math.floor(w / gridN);
    const cellH = Math.floor(h / gridN);
    const cellSharp = [];
    let totalGx = 0, totalGy = 0, strongEdges = 0;

    for (let gy = 0; gy < gridN; gy++) {
      for (let gx = 0; gx < gridN; gx++) {
        const x0 = Math.max(1, gx * cellW);
        const y0 = Math.max(1, gy * cellH);
        const x1 = Math.min(w - 2, (gx + 1) * cellW);
        const y1 = Math.min(h - 2, (gy + 1) * cellH);
        let gradSum = 0;
        let lapSum = 0;
        let lapSq = 0;
        let cnt = 0;

        for (let y = y0; y < y1; y += 2) {
          const row = y * w;
          const rowUp = (y - 1) * w;
          const rowDn = (y + 1) * w;
          for (let x = x0; x < x1; x += 2) {
            const c = luma[row + x];
            const sobelX =
              -luma[rowUp + x - 1] + luma[rowUp + x + 1] -
              2 * luma[row + x - 1] + 2 * luma[row + x + 1] -
              luma[rowDn + x - 1] + luma[rowDn + x + 1];
            const sobelY =
              -luma[rowUp + x - 1] - 2 * luma[rowUp + x] - luma[rowUp + x + 1] +
              luma[rowDn + x - 1] + 2 * luma[rowDn + x] + luma[rowDn + x + 1];

            const mag = Math.hypot(sobelX, sobelY);
            gradSum += mag;

            if (mag > 45) {
              totalGx += Math.abs(sobelX);
              totalGy += Math.abs(sobelY);
              strongEdges++;
            }

            const lap = luma[rowUp + x] + luma[rowDn + x] + luma[row + x - 1] + luma[row + x + 1] - 4 * c;
            lapSum += lap;
            lapSq += lap * lap;
            cnt++;
          }
        }

        const meanGrad = cnt ? gradSum / cnt : 0;
        const lapMean = cnt ? lapSum / cnt : 0;
        const lapVar = cnt ? Math.max(0, lapSq / cnt - lapMean * lapMean) : 0;
        // Center weight favors subject without ignoring rule-of-thirds
        const distCenter = Math.hypot(gx - 2, gy - 2);
        const centerWeight = 1.15 - distCenter * 0.08;
        cellSharp.push({
          gx, gy,
          grad: meanGrad,
          lapVar,
          metric: (meanGrad * 0.65 + Math.sqrt(lapVar) * 1.1) * centerWeight
        });
      }
    }

    // Sort cells by sharpness: top 30% represent the in-focus subject plane (protects Portrait bokeh!)
    cellSharp.sort((a, b) => b.metric - a.metric);
    const topCells = cellSharp.slice(0, 7);
    const subjectSharpness = topCells.reduce((s, c) => s + c.metric, 0) / topCells.length;
    const globalSharpness = cellSharp.reduce((s, c) => s + c.metric, 0) / cellSharp.length;
    const focusRatio = globalSharpness > 0 ? subjectSharpness / globalSharpness : 1;

    // Motion blur anisotropy (0 = isotropic, closer to 1 = strong directional blur)
    const anisotropy = (totalGx + totalGy) > 0
      ? Math.abs(totalGx - totalGy) / (totalGx + totalGy)
      : 0;
    const motionBlurSuspected = anisotropy > 0.34 && subjectSharpness < 36;

    // Pillar 2: Sharpness Score (0-100)
    // Calibrated for 960px canvas Sobel+Laplacian subject metric (typical sharp photo ~35-75)
    let sharpnessScore = 100 * (1 - Math.exp(-subjectSharpness / 26));
    if (motionBlurSuspected) sharpnessScore -= 22;
    else if (anisotropy > 0.38) sharpnessScore -= 9;

    // Shutter speed shake risk from EXIF
    if (exif.exposureTime && exif.focalLength35) {
      const safeShutter = 1 / Math.max(24, exif.focalLength35);
      if (exif.exposureTime > safeShutter * 2.5 && subjectSharpness < 40) {
        sharpnessScore -= 10;
      }
    }
    sharpnessScore = clamp(Math.round(sharpnessScore), 8, 100);

    // 3. Noise Floor (Immerkaer 3x3 Fast Noise Variance Estimator on Smooth Regions) & SNR
    let noiseAbsSum = 0;
    let noiseSamples = 0;
    let shadowNoiseSum = 0;
    let shadowNoiseSamples = 0;
    let blockEdgeDiff = 0;
    let blockInteriorDiff = 0;
    let blockSamples = 0;

    for (let y = 2; y < h - 2; y += 2) {
      const rUp = (y - 1) * w;
      const rMid = y * w;
      const rDn = (y + 1) * w;
      for (let x = 2; x < w - 2; x += 2) {
        // Local gradient check to isolate flat regions from real texture
        const gx = Math.abs(luma[rMid + x + 1] - luma[rMid + x - 1]);
        const gy = Math.abs(luma[rDn + x] - luma[rUp + x]);
        const localGrad = gx + gy;

        if (localGrad < 24) {
          const nVal = Math.abs(
            luma[rUp + x - 1] - 2 * luma[rUp + x] + luma[rUp + x + 1] -
            2 * luma[rMid + x - 1] + 4 * luma[rMid + x] - 2 * luma[rMid + x + 1] +
            luma[rDn + x - 1] - 2 * luma[rDn + x] + luma[rDn + x + 1]
          );
          noiseAbsSum += nVal;
          noiseSamples++;

          if (luma[rMid + x] < 75) {
            shadowNoiseSum += nVal;
            shadowNoiseSamples++;
          }
        }

        // JPEG 8x8 blockiness estimate
        if (x % 8 === 0 && x > 8 && x < w - 8) {
          blockEdgeDiff += Math.abs(luma[rMid + x] - luma[rMid + x - 1]);
          blockInteriorDiff += Math.abs(luma[rMid + x - 2] - luma[rMid + x - 3]);
          blockSamples++;
        }
      }
    }

    // Immerkaer formula: sigma = sqrt(pi/2) * (1 / (6 * N)) * sum(|I * K|)
    const noiseSigma = noiseSamples > 50
      ? Math.sqrt(Math.PI / 2) * (noiseAbsSum / (6 * noiseSamples))
      : 1.5;
    const shadowNoiseSigma = shadowNoiseSamples > 30
      ? Math.sqrt(Math.PI / 2) * (shadowNoiseSum / (6 * shadowNoiseSamples))
      : noiseSigma;

    // Estimated SNR in dB
    const signalRMS = Math.max(20, tonalSpan * 0.42);
    const snrDb = 20 * Math.log10(signalRMS / Math.max(0.45, noiseSigma));

    // Pillar 3: SNR & Optical Quality Score (0-100)
    let snrScore = 96 - Math.max(0, (noiseSigma - 1.1) * 11.5);
    if (shadowNoiseSigma > 3.2) snrScore -= (shadowNoiseSigma - 3.2) * 4.5;
    // EXIF ISO & Lens Audit
    if (exif.iso) {
      if (exif.iso <= 100) snrScore += 4;
      else if (exif.iso > 400 && exif.iso <= 1250) snrScore -= 5;
      else if (exif.iso > 1250) snrScore -= Math.min(20, 8 + (exif.iso - 1250) / 250);
    }
    if (exif.digitalZoom && exif.digitalZoom > 1.05) {
      snrScore -= Math.min(22, (exif.digitalZoom - 1) * 14);
    }
    // iPhone Main Sensor (24-28mm eq) bonus
    if (exif.focalLength35 && exif.focalLength35 >= 22 && exif.focalLength35 <= 29) {
      snrScore += 3;
    }
    snrScore = clamp(Math.round(snrScore), 10, 100);

    // 4. Color Integrity & Compression (Pillar 4)
    const meanR = sumR / totalPixels;
    const meanG = sumG / totalPixels;
    const meanB = sumB / totalPixels;
    const wbCast = (Math.abs(meanR - meanG) + Math.abs(meanB - meanG)) / 2;

    const megapixels = (naturalWidth * naturalHeight) / 1e6;
    const kbPerMp = megapixels > 0 ? (file.size / 1024) / megapixels : 250;
    const blockRatio = blockSamples > 20 && blockInteriorDiff > 0
      ? blockEdgeDiff / blockInteriorDiff
      : 1.0;

    let colorScore = 92;
    colorScore -= Math.min(35, channelClipPct * 5.0);
    if (redClipPct > 2.0) colorScore -= Math.min(18, (redClipPct - 2) * 3.5);
    if (wbCast > 28) colorScore -= Math.min(16, (wbCast - 28) * 0.45);
    if (kbPerMp < 95 && exif.format === 'JPEG') colorScore -= Math.min(18, (95 - kbPerMp) * 0.25);
    if (blockRatio > 1.25) colorScore -= Math.min(15, (blockRatio - 1.25) * 30);
    if (exif.colorSpace === 'Display P3') colorScore += 4;
    if (exif.format === 'ProRAW / DNG') colorScore += 6;
    colorScore = clamp(Math.round(colorScore), 10, 100);

    // 5. Perceptual dHash (64-bit) for Burst / Duplicate Grouping
    const dHash = computeDHash(canvas);

    // Build technical diagnostic bullets (Portuguese)
    const diagnostics = buildDiagnostics({
      highlightClipPct,
      shadowCrushPct,
      redClipPct,
      tonalSpan,
      subjectSharpness,
      focusRatio,
      motionBlurSuspected,
      noiseSigma,
      snrDb,
      exif,
      kbPerMp,
      naturalWidth,
      naturalHeight
    });

    return {
      id: `photo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      file,
      name: file.name,
      sizeBytes: file.size,
      url,
      width: naturalWidth,
      height: naturalHeight,
      megapixels: Number(megapixels.toFixed(1)),
      exif,
      dHash,
      burstGroup: null,
      burstRank: null,
      burstSize: 1,
      favorite: false,
      pillars: {
        dr: drScore,
        sharpness: sharpnessScore,
        snr: snrScore,
        color: colorScore
      },
      metrics: {
        highlightClipPct: Number(highlightClipPct.toFixed(2)),
        channelClipPct: Number(channelClipPct.toFixed(2)),
        shadowCrushPct: Number(shadowCrushPct.toFixed(2)),
        redClipPct: Number(redClipPct.toFixed(2)),
        tonalSpan: Math.round(tonalSpan),
        midtoneRatio: Number(midtoneRatio.toFixed(1)),
        p50: Math.round(p50),
        subjectSharpness: Number(subjectSharpness.toFixed(1)),
        focusRatio: Number(focusRatio.toFixed(2)),
        anisotropy: Number(anisotropy.toFixed(2)),
        motionBlurSuspected,
        noiseSigma: Number(noiseSigma.toFixed(2)),
        shadowNoiseSigma: Number(shadowNoiseSigma.toFixed(2)),
        snrDb: Number(snrDb.toFixed(1)),
        wbCast: Number(wbCast.toFixed(1)),
        kbPerMp: Math.round(kbPerMp),
        blockRatio: Number(blockRatio.toFixed(2))
      },
      histograms: {
        r: Array.from(histR),
        g: Array.from(histG),
        b: Array.from(histB),
        y: Array.from(histY)
      },
      diagnostics,
      score: 0
    };
  }

  function buildDiagnostics(m) {
    const list = [];

    if (m.highlightClipPct <= 0.6) {
      list.push({ type: 'ok', short: 'Altas luzes íntegras', detail: `Apenas ${m.highlightClipPct.toFixed(2)}% de clipping em altas luzes — excelente margem para recuperar céu/brilhos.` });
    } else if (m.highlightClipPct <= 2.8) {
      list.push({ type: 'warn', short: `Clipping ${m.highlightClipPct.toFixed(1)}%`, detail: `${m.highlightClipPct.toFixed(2)}% dos pixels estourados nas altas luzes. Atenção ao baixar realces no Lightroom.` });
    } else {
      list.push({ type: 'bad', short: `Estourada (${m.highlightClipPct.toFixed(1)}%)`, detail: `Clipping severo de ${m.highlightClipPct.toFixed(2)}% nas altas luzes — informação perdida e irrecuperável.` });
    }

    if (m.shadowCrushPct > 5.0) {
      list.push({ type: 'warn', short: `Sombras esmagadas ${m.shadowCrushPct.toFixed(1)}%`, detail: `${m.shadowCrushPct.toFixed(1)}% de preto absoluto; levantar sombras na edição revelará ruído/banding.` });
    }

    if (m.motionBlurSuspected) {
      list.push({ type: 'bad', short: 'Tremido / Motion Blur', detail: `Desfoque direcional detectado (anisotropia ${m.anisotropy}). Baixa recuperabilidade mesmo com sharpening.` });
    } else if (m.subjectSharpness >= 36) {
      const bokehTxt = m.focusRatio > 1.45 ? ' com desfoque de fundo (bokeh) preservado' : '';
      list.push({ type: 'ok', short: 'Foco cravado', detail: `Alta micro-nitidez no sujeito (${m.subjectSharpness.toFixed(1)})${bokehTxt}.` });
    } else if (m.subjectSharpness < 22) {
      list.push({ type: 'bad', short: 'Foco suave / fora', detail: `Baixa energia de alta frequência (${m.subjectSharpness.toFixed(1)}) — imagem suavizada ou fora de foco.` });
    }

    if (m.noiseSigma <= 2.2) {
      list.push({ type: 'ok', short: `SNR ${m.snrDb.toFixed(0)} dB (Limpa)`, detail: `Ruído residual muito baixo (σ=${m.noiseSigma.toFixed(2)}, SNR ${m.snrDb.toFixed(1)} dB). Suporta color grading intenso.` });
    } else if (m.noiseSigma <= 4.2) {
      list.push({ type: 'warn', short: `Ruído moderado`, detail: `Ruído perceptível nas áreas planas (σ=${m.noiseSigma.toFixed(2)}). Evite levantar +2 EV nas sombras.` });
    } else {
      list.push({ type: 'bad', short: `Ruído alto (σ=${m.noiseSigma.toFixed(1)})`, detail: `Alto nível de ruído/grão (SNR ${m.snrDb.toFixed(1)} dB) reduzindo latitude de edição.` });
    }

    if (m.exif.digitalZoom && m.exif.digitalZoom > 1.08) {
      list.push({ type: 'warn', short: `Zoom Digital ${m.exif.digitalZoom.toFixed(1)}x`, detail: `Recorte digital detectado via EXIF (${m.exif.digitalZoom.toFixed(1)}x). Menor resolução óptica real.` });
    }

    if (m.exif.format === 'ProRAW / DNG') {
      list.push({ type: 'ok', short: 'ProRAW 12-bit', detail: 'Arquivo RAW/DNG oferece máxima latitude de balanço de branco e recuperação tonal.' });
    }

    return list;
  }

  function computeCompositeScore(photo, weights) {
    const totalW = (weights.dr + weights.sharpness + weights.snr + weights.color) || 100;
    const raw =
      (photo.pillars.dr * weights.dr +
        photo.pillars.sharpness * weights.sharpness +
        photo.pillars.snr * weights.snr +
        photo.pillars.color * weights.color) / totalW;
    return clamp(Math.round(raw), 1, 100);
  }

  /* -------------------- BURST / SEQUENCE GROUPING (dHash + EXIF Time) -------------------- */
  function computeDHash(sourceCanvas) {
    const c = document.createElement('canvas');
    c.width = 9;
    c.height = 8;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(sourceCanvas, 0, 0, 9, 8);
    const d = ctx.getImageData(0, 0, 9, 8).data;
    let bits = '';
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const i1 = (y * 9 + x) * 4;
        const i2 = (y * 9 + x + 1) * 4;
        const l1 = 0.299 * d[i1] + 0.587 * d[i1 + 1] + 0.114 * d[i1 + 2];
        const l2 = 0.299 * d[i2] + 0.587 * d[i2 + 1] + 0.114 * d[i2 + 2];
        bits += l1 > l2 ? '1' : '0';
      }
    }
    return bits;
  }

  function hammingDistance(a, b) {
    if (!a || !b || a.length !== b.length) return 64;
    let dist = 0;
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) dist++;
    }
    return dist;
  }

  function groupBursts(photos) {
    photos.forEach(p => {
      p.burstGroup = null;
      p.burstRank = null;
      p.burstSize = 1;
    });

    const visited = new Set();
    let groupIdx = 1;

    for (let i = 0; i < photos.length; i++) {
      if (visited.has(photos[i].id)) continue;
      const cluster = [photos[i]];
      visited.add(photos[i].id);

      for (let j = i + 1; j < photos.length; j++) {
        if (visited.has(photos[j].id)) continue;
        const dist = hammingDistance(photos[i].dHash, photos[j].dHash);
        const dt = photos[i].exif.timestampMs && photos[j].exif.timestampMs
          ? Math.abs(photos[i].exif.timestampMs - photos[j].exif.timestampMs)
          : Infinity;

        if (dist <= 11 || (dist <= 16 && dt <= 10000)) {
          cluster.push(photos[j]);
          visited.add(photos[j].id);
        }
      }

      if (cluster.length > 1) {
        cluster.sort((a, b) => b.score - a.score);
        cluster.forEach((item, idx) => {
          item.burstGroup = groupIdx;
          item.burstRank = idx + 1;
          item.burstSize = cluster.length;
        });
        groupIdx++;
      }
    }

    return groupIdx - 1;
  }

  /* -------------------- VISUAL DIAGNOSTIC OVERLAYS -------------------- */
  function renderInspectorCanvas(canvas, photo, mode = 'normal') {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const maxEdge = 1100;
        const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(64, Math.round(img.naturalWidth * scale));
        const h = Math.max(64, Math.round(img.naturalHeight * scale));
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, w, h);

        if (mode === 'zebra') {
          const imgData = ctx.getImageData(0, 0, w, h);
          const d = imgData.data;
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              const i = (y * w + x) * 4;
              const luma = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
              const stripe = ((x + y) >> 2) % 2 === 0;
              if (luma >= 253 || d[i] >= 254 || d[i + 1] >= 254 || d[i + 2] >= 254) {
                if (stripe) {
                  d[i] = 255; d[i + 1] = 32; d[i + 2] = 68;
                }
              } else if (luma <= 2) {
                if (stripe) {
                  d[i] = 0; d[i + 1] = 205; d[i + 2] = 212;
                }
              }
            }
          }
          ctx.putImageData(imgData, 0, 0);
        } else if (mode === 'focus') {
          const imgData = ctx.getImageData(0, 0, w, h);
          const d = imgData.data;
          const gray = new Float32Array(w * h);
          for (let p = 0, i = 0; i < d.length; i += 4, p++) {
            gray[p] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
            // Slightly dim background so focus peaking pops
            d[i] = d[i] * 0.58;
            d[i + 1] = d[i + 1] * 0.58;
            d[i + 2] = d[i + 2] * 0.65;
          }
          for (let y = 1; y < h - 1; y++) {
            const rUp = (y - 1) * w;
            const rMid = y * w;
            const rDn = (y + 1) * w;
            for (let x = 1; x < w - 1; x++) {
              const gx = gray[rMid + x + 1] - gray[rMid + x - 1];
              const gy = gray[rDn + x] - gray[rUp + x];
              const mag = Math.hypot(gx, gy);
              if (mag > 26) {
                const i = (rMid + x) * 4;
                if (mag > 56) {
                  // Peak sharpness: Lime #d8e600
                  d[i] = 216; d[i + 1] = 230; d[i + 2] = 0;
                } else {
                  // Moderate sharpness: Cyan #00cdd4
                  d[i] = 0; d[i + 1] = 205; d[i + 2] = 212;
                }
              }
            }
          }
          ctx.putImageData(imgData, 0, 0);
        } else if (mode === 'falsecolor') {
          const imgData = ctx.getImageData(0, 0, w, h);
          const d = imgData.data;
          for (let i = 0; i < d.length; i += 4) {
            const ire = ((0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255) * 100;
            let r, g, b;
            if (ire <= 3) { r = 107; g = 33; b = 168; }          // Preto esmagado (roxo)
            else if (ire <= 15) { r = 29; g = 78; b = 216; }     // Sombras profundas (azul)
            else if (ire <= 38) { r = 6; g = 182; b = 212; }     // Sombras / escuros (ciano)
            else if (ire <= 55) { r = 22; g = 163; b = 74; }     // Cinza médio 18% (verde)
            else if (ire <= 70) { r = 244; g = 114; b = 182; }   // Pele iluminada (rosa)
            else if (ire <= 88) { r = 234; g = 179; b = 8; }     // Altas luzes seguras (amarelo)
            else if (ire <= 97) { r = 249; g = 115; b = 22; }    // Alerta destaque (laranja)
            else { r = 239; g = 68; b = 68; }                    // Clipping estourado (vermelho)
            d[i] = r; d[i + 1] = g; d[i + 2] = b;
          }
          ctx.putImageData(imgData, 0, 0);
        } else if (mode === 'shadowlift') {
          // Simulador realista de +2 EV nas sombras preservando altas luzes
          const imgData = ctx.getImageData(0, 0, w, h);
          const d = imgData.data;
          const lut = new Uint8Array(256);
          for (let v = 0; v < 256; v++) {
            const norm = v / 255;
            const shadowWeight = Math.pow(1 - norm, 1.85);
            const lifted = norm + shadowWeight * norm * 2.4 + shadowWeight * 0.06;
            lut[v] = clamp(Math.round(Math.pow(Math.min(1, lifted), 0.85) * 255), 0, 255);
          }
          for (let i = 0; i < d.length; i += 4) {
            d[i] = lut[d[i]];
            d[i + 1] = lut[d[i + 1]];
            d[i + 2] = lut[d[i + 2]];
          }
          ctx.putImageData(imgData, 0, 0);
        } else if (mode === 'noise') {
          const imgData = ctx.getImageData(0, 0, w, h);
          const d = imgData.data;
          const gray = new Float32Array(w * h);
          for (let p = 0, i = 0; i < d.length; i += 4, p++) {
            gray[p] = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
            d[i] = d[i] * 0.42;
            d[i + 1] = d[i + 1] * 0.42;
            d[i + 2] = d[i + 2] * 0.50;
          }
          for (let y = 1; y < h - 1; y++) {
            const rUp = (y - 1) * w;
            const rMid = y * w;
            const rDn = (y + 1) * w;
            for (let x = 1; x < w - 1; x++) {
              const localGrad = Math.abs(gray[rMid + x + 1] - gray[rMid + x - 1]) + Math.abs(gray[rDn + x] - gray[rUp + x]);
              if (localGrad < 34) {
                const nVal = Math.abs(
                  gray[rUp + x - 1] - 2 * gray[rUp + x] + gray[rUp + x + 1] -
                  2 * gray[rMid + x - 1] + 4 * gray[rMid + x] - 2 * gray[rMid + x + 1] +
                  gray[rDn + x - 1] - 2 * gray[rDn + x] + gray[rDn + x + 1]
                );
                if (nVal > 18) {
                  const i = (rMid + x) * 4;
                  if (nVal > 42) {
                    // Ruído severo: Magenta/Vermelho
                    d[i] = 244; d[i + 1] = 63; d[i + 2] = 94;
                  } else {
                    // Ruído moderado: Âmbar
                    d[i] = 245; d[i + 1] = 158; d[i + 2] = 11;
                  }
                }
              }
            }
          }
          ctx.putImageData(imgData, 0, 0);
        } else if (mode === 'saturation') {
          const imgData = ctx.getImageData(0, 0, w, h);
          const d = imgData.data;
          for (let i = 0; i < d.length; i += 4) {
            const r = d[i], g = d[i + 1], b = d[i + 2];
            const maxC = Math.max(r, g, b);
            const minC = Math.min(r, g, b);
            const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
            const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
            if (sat > 0.85 && maxC > 120) {
              // Saturação crítica / risco de gamut clip
              d[i] = 255; d[i + 1] = 45; d[i + 2] = 149;
            } else if (sat > 0.65 && maxC > 90) {
              // Alta saturação
              d[i] = 245; d[i + 1] = 158; d[i + 2] = 11;
            } else {
              // Dessaturar fundo para evidenciar zonas saturadas
              d[i] = luma * 0.55;
              d[i + 1] = luma * 0.55;
              d[i + 2] = luma * 0.62;
            }
          }
          ctx.putImageData(imgData, 0, 0);
        }

        resolve();
      };
      img.src = photo.url;
    });
  }

  function renderHistogramCanvas(canvas, hist) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(240, Math.round((rect.width || 300) * dpr));
    const h = Math.max(96, Math.round((rect.height || 110) * dpr));
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#040f1f';
    ctx.fillRect(0, 0, w, h);

    // Subtle vertical guides (quarters)
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    for (let q = 1; q < 4; q++) {
      const x = Math.round((w / 4) * q);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }

    // Find max excluding extreme 0 and 255 spikes so chart stays readable
    let maxVal = 1;
    for (let i = 3; i < 253; i++) {
      maxVal = Math.max(maxVal, hist.r[i], hist.g[i], hist.b[i], hist.y[i]);
    }
    maxVal *= 1.1;

    const drawChannel = (arr, fill, stroke) => {
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let i = 0; i < 256; i++) {
        const x = (i / 255) * w;
        const val = Math.min(1, arr[i] / maxVal);
        const y = h - val * (h - 8 * dpr);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.2 * dpr;
      ctx.stroke();
    };

    ctx.globalCompositeOperation = 'screen';
    drawChannel(hist.r, 'rgba(239, 68, 68, 0.35)', 'rgba(248, 113, 113, 0.90)');
    drawChannel(hist.g, 'rgba(24, 169, 87, 0.35)', 'rgba(74, 222, 128, 0.90)');
    drawChannel(hist.b, 'rgba(21, 89, 232, 0.40)', 'rgba(96, 165, 250, 0.92)');
    ctx.globalCompositeOperation = 'source-over';
    drawChannel(hist.y, 'rgba(255, 255, 255, 0.12)', 'rgba(226, 232, 240, 0.78)');
  }

  function renderWaveformCanvas(canvas, photo) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const rect = canvas.getBoundingClientRect();
        const w = Math.max(240, Math.round((rect.width || 300) * dpr));
        const h = Math.max(96, Math.round((rect.height || 110) * dpr));
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');

        // Sample source onto compact grid for fast waveform plotting
        const sw = Math.min(220, Math.max(120, Math.round(w / dpr)));
        const sh = 90;
        const tmp = document.createElement('canvas');
        tmp.width = sw; tmp.height = sh;
        const tctx = tmp.getContext('2d', { willReadFrequently: true });
        tctx.drawImage(img, 0, 0, sw, sh);
        const d = tctx.getImageData(0, 0, sw, sh).data;

        ctx.fillStyle = '#040f1f';
        ctx.fillRect(0, 0, w, h);

        // Horizontal IRE reference lines (25, 50, 75 IRE)
        ctx.strokeStyle = 'rgba(255,255,255,0.10)';
        ctx.lineWidth = 1;
        [0.25, 0.5, 0.75].forEach((f) => {
          const y = Math.round(h * (1 - f));
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        });

        // Plot Luma waveform points (left-to-right matches photo X axis)
        for (let x = 0; x < sw; x++) {
          const px = (x / sw) * w;
          for (let y = 0; y < sh; y++) {
            const i = (y * sw + x) * 4;
            const luma = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
            const py = h - 4 * dpr - luma * (h - 8 * dpr);
            if (luma >= 0.98) ctx.fillStyle = 'rgba(239, 68, 68, 0.55)';
            else if (luma <= 0.02) ctx.fillStyle = 'rgba(21, 89, 232, 0.55)';
            else ctx.fillStyle = 'rgba(0, 205, 212, 0.22)';
            ctx.fillRect(px, py, Math.max(1.2, w / sw), 1.4 * dpr);
          }
        }

        // IRE labels
        ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
        ctx.font = `600 ${9 * dpr}px "Geist Mono", monospace`;
        ctx.fillText('100 IRE', 6 * dpr, 11 * dpr);
        ctx.fillText('50 IRE', 6 * dpr, h * 0.5 - 3 * dpr);
        ctx.fillText('0 IRE', 6 * dpr, h - 4 * dpr);
        resolve();
      };
      img.src = photo.url;
    });
  }

  function buildEditRecipe(photo) {
    const m = photo.metrics;
    const items = [];

    // Exposição
    if (m.p50 < 78) items.push({ param: 'Exposição', val: '+0.4 a +0.7 EV', note: 'Foto subexposta nos meios-tons' });
    else if (m.p50 > 185) items.push({ param: 'Exposição', val: '-0.4 a -0.8 EV', note: 'Meios-tons muito claros' });
    else items.push({ param: 'Exposição', val: '0.0 EV (OK)', note: 'Base equilibrada' });

    // Realces
    if (m.highlightClipPct > 2.0) items.push({ param: 'Realces', val: '-60 a -90', note: 'Recuperar bordas do clipping' });
    else if (m.highlightClipPct > 0.5) items.push({ param: 'Realces', val: '-25 a -45', note: 'Proteger textura no céu/luzes' });
    else items.push({ param: 'Realces', val: '-10 a 0', note: 'Altas luzes seguras' });

    // Sombras
    if (m.shadowCrushPct > 5) items.push({ param: 'Sombras', val: '+15 a +30 (cuidado)', note: 'Risco de ruído se puxar muito' });
    else if (m.shadowNoiseSigma < 2.2) items.push({ param: 'Sombras', val: 'Até +50 livre', note: 'Sombras limpas com folga' });
    else items.push({ param: 'Sombras', val: '+15 a +35', note: 'Margem moderada' });

    // Redução de Ruído
    if (m.noiseSigma > 4.0) items.push({ param: 'Red. Ruído', val: 'Luminância 30–45', note: `Ruído alto (σ=${m.noiseSigma})` });
    else if (m.noiseSigma > 2.2) items.push({ param: 'Red. Ruído', val: 'Luminância 12–22', note: 'Limpeza leve em áreas planas' });
    else items.push({ param: 'Red. Ruído', val: '0 a 10', note: `Sensor limpo (${m.snrDb} dB)` });

    // Nitidez
    if (m.motionBlurSuspected) items.push({ param: 'Nitidez', val: 'Não forçar', note: 'Motion blur cria halos ao afiar' });
    else if (m.subjectSharpness < 28) items.push({ param: 'Nitidez / Textura', val: '+35 / Raio 1.0', note: 'Compensar suavidade leve' });
    else items.push({ param: 'Nitidez', val: '+15 a +25', note: 'Óptica já bem definida' });

    return items;
  }

  /* -------------------- DEMO PHOTOS GENERATOR (TESTE IMEDIATO) -------------------- */
  async function generateDemoPhotos() {
    const specs = [
      {
        name: 'IMG_4821_iPhone15Pro.heic',
        variant: 'winner',
        exif: {
          make: 'Apple', model: 'iPhone 15 Pro', lensModel: 'iPhone 15 Pro back triple camera 6.765mm f/1.78',
          iso: 64, exposureTime: 1 / 420, exposureLabel: '1/420s', fNumber: 1.78,
          focalLength: 6.77, focalLength35: 24, digitalZoom: 1.0, colorSpace: 'Display P3',
          format: 'ProRAW / DNG', timestampMs: Date.now() - 4000
        }
      },
      {
        name: 'IMG_4822_iPhone15Pro.jpg',
        variant: 'overexposed',
        exif: {
          make: 'Apple', model: 'iPhone 15 Pro', lensModel: 'iPhone 15 Pro back triple camera 6.765mm f/1.78',
          iso: 80, exposureTime: 1 / 120, exposureLabel: '1/120s', fNumber: 1.78,
          focalLength: 6.77, focalLength35: 24, digitalZoom: 1.0, colorSpace: 'sRGB',
          format: 'JPEG', timestampMs: Date.now() - 2500
        }
      },
      {
        name: 'IMG_4823_iPhone15Pro.jpg',
        variant: 'motionblur',
        exif: {
          make: 'Apple', model: 'iPhone 15 Pro', lensModel: 'iPhone 15 Pro back triple camera 9mm f/2.8',
          iso: 250, exposureTime: 1 / 15, exposureLabel: '1/15s', fNumber: 2.8,
          focalLength: 9.0, focalLength35: 77, digitalZoom: 1.0, colorSpace: 'Display P3',
          format: 'HEIC', timestampMs: Date.now() - 1200
        }
      },
      {
        name: 'IMG_4890_Noite_Zoom.jpg',
        variant: 'noisy',
        exif: {
          make: 'Apple', model: 'iPhone 15 Pro', lensModel: 'iPhone 15 Pro back triple camera 2.22mm f/2.2',
          iso: 2500, exposureTime: 1 / 30, exposureLabel: '1/30s', fNumber: 2.2,
          focalLength: 2.22, focalLength35: 13, digitalZoom: 2.4, colorSpace: 'sRGB',
          format: 'JPEG', timestampMs: Date.now() - 180000
        }
      }
    ];

    const files = [];
    for (const s of specs) {
      const blob = await renderDemoSceneBlob(s.variant);
      const file = new File([blob], s.name, { type: 'image/jpeg', lastModified: s.exif.timestampMs });
      files.push({ file, exif: s.exif });
    }
    return files;
  }

  function renderDemoSceneBlob(variant) {
    return new Promise((resolve) => {
      const w = 960, h = 720;
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');

      // Base sky & landscape gradient
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.62);
      if (variant === 'overexposed') {
        sky.addColorStop(0, '#ffffff');
        sky.addColorStop(0.55, '#fffdf5');
        sky.addColorStop(1, '#ffe8c2');
      } else if (variant === 'noisy') {
        sky.addColorStop(0, '#071224');
        sky.addColorStop(0.6, '#122645');
        sky.addColorStop(1, '#1e3a5f');
      } else {
        sky.addColorStop(0, '#1e4e8c');
        sky.addColorStop(0.55, '#5998c5');
        sky.addColorStop(1, '#e8c49a');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Sun / highlight disc
      ctx.beginPath();
      ctx.arc(w * 0.72, h * 0.24, variant === 'overexposed' ? 145 : 44, 0, Math.PI * 2);
      ctx.fillStyle = variant === 'overexposed' ? '#ffffff' : (variant === 'noisy' ? '#93c5fd' : '#f7e4b4');
      ctx.fill();

      // Distant mountain range
      ctx.beginPath();
      ctx.moveTo(0, h * 0.62);
      ctx.lineTo(w * 0.18, h * 0.42);
      ctx.lineTo(w * 0.38, h * 0.54);
      ctx.lineTo(w * 0.60, h * 0.36);
      ctx.lineTo(w * 0.82, h * 0.50);
      ctx.lineTo(w, h * 0.41);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fillStyle = variant === 'noisy' ? '#0b1829' : (variant === 'overexposed' ? '#7a8ca3' : '#26415e');
      ctx.fill();

      // Foreground architectural subject with crisp fine detail lines
      const drawBuilding = (offsetX = 0, alpha = 1) => {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = variant === 'noisy' ? '#132238' : '#1b2d45';
        ctx.fillRect(w * 0.24 + offsetX, h * 0.34, w * 0.32, h * 0.66);

        // Crisp architectural window grid (tests sharpness/focus!)
        for (let r = 0; r < 9; r++) {
          for (let col = 0; col < 6; col++) {
            const wx = w * 0.265 + offsetX + col * 46;
            const wy = h * 0.37 + r * 42;
            ctx.fillStyle = (r + col) % 3 === 0 ? '#d9e8f5' : '#3d5a7a';
            ctx.fillRect(wx, wy, 30, 26);
            ctx.strokeStyle = '#0d1b2a';
            ctx.lineWidth = 2;
            ctx.strokeRect(wx, wy, 30, 26);
          }
        }
        ctx.restore();
      };

      if (variant === 'motionblur') {
        // Horizontal camera shake blur
        for (let dx = -22; dx <= 22; dx += 3) {
          drawBuilding(dx, 0.11);
        }
      } else {
        drawBuilding(0, 1);
      }

      // Foreground foliage / texture strokes
      ctx.fillStyle = variant === 'noisy' ? '#09121e' : '#18382c';
      ctx.fillRect(0, h * 0.78, w, h * 0.22);

      if (variant === 'winner') {
        // Add crisp micro-contrast details in foreground
        ctx.strokeStyle = '#4f8a6e';
        ctx.lineWidth = 1.5;
        for (let x = 20; x < w; x += 14) {
          ctx.beginPath();
          ctx.moveTo(x, h);
          ctx.lineTo(x + (x % 28 === 0 ? 5 : -4), h * 0.76 - (x % 35));
          ctx.stroke();
        }
      }

      // Add high-ISO sensor noise for 'noisy' variant
      if (variant === 'noisy') {
        const imgData = ctx.getImageData(0, 0, w, h);
        const d = imgData.data;
        let seed = 42;
        const rand = () => {
          seed = (seed * 1664525 + 1013904223) % 4294967296;
          return (seed / 4294967296) - 0.5;
        };
        for (let i = 0; i < d.length; i += 4) {
          const n = rand() * 54;
          d[i] = clamp(d[i] + n, 0, 255);
          d[i + 1] = clamp(d[i + 1] + n * 0.9, 0, 255);
          d[i + 2] = clamp(d[i + 2] + n * 1.15, 0, 255);
        }
        ctx.putImageData(imgData, 0, 0);
      }

      c.toBlob((blob) => resolve(blob), 'image/jpeg', variant === 'winner' ? 0.96 : 0.82);
    });
  }

  /* -------------------- HELPERS -------------------- */
  function histogramPercentile(hist, total, p) {
    const target = total * p;
    let acc = 0;
    for (let i = 0; i < 256; i++) {
      acc += hist[i];
      if (acc >= target) return i;
    }
    return 255;
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function buildImprovements(photo) {
    const m = photo.metrics;
    const ex = photo.exif || {};
    const list = [];

    if (m.highlightClipPct > 2.5) {
      list.push({
        level: 'high',
        tag: 'Edição + Captura',
        text: `Altas luzes estouradas (${m.highlightClipPct}%): reduza Realces (-60 a -90) e, no próximo clique, subexponha -0.7 EV.`
      });
    } else if (m.highlightClipPct > 0.4) {
      list.push({
        level: 'medium',
        tag: 'Edição',
        text: `Pequeno clipping nas luzes (${m.highlightClipPct}%): baixe Realces (-25 a -45) para recuperar textura.`
      });
    }

    if (m.motionBlurSuspected) {
      list.push({
        level: 'high',
        tag: 'Captura',
        text: `Tremido direcional detectado: evite forçar Nitidez na edição e use obturador mais rápido (≥ 1/125s) ou apoie o iPhone.`
      });
    } else if (m.subjectSharpness < 32) {
      list.push({
        level: 'medium',
        tag: 'Edição + Foco',
        text: `Foco levemente suave (${m.subjectSharpness}): aplique Textura +20 / Nitidez +30 com máscara e trave o foco no sujeito.`
      });
    }

    if (m.noiseSigma > 3.8) {
      list.push({
        level: 'high',
        tag: 'Edição',
        text: `Ruído elevado (σ=${m.noiseSigma}, SNR ${m.snrDb} dB): aplique Redução de Ruído (Luminância 30–45) e evite levantar sombras.`
      });
    } else if (m.noiseSigma > 2.0) {
      list.push({
        level: 'medium',
        tag: 'Edição',
        text: `Ruído leve em áreas planas (σ=${m.noiseSigma}): aplique Redução de Ruído suave (12–20) antes de subir o contraste.`
      });
    }

    if (m.shadowCrushPct > 3.5) {
      list.push({
        level: 'medium',
        tag: 'Edição',
        text: `Sombras esmagadas (${m.shadowCrushPct}%): limite o ajuste de Sombras a +15/+25 para evitar granulação e banding.`
      });
    }

    if (m.p50 < 85) {
      list.push({
        level: 'medium',
        tag: 'Exposição',
        text: `Meios-tons escuros (mediana ${m.p50}/255): suba Exposição (+0.4 a +0.7 EV) para equilibrar a leitura da imagem.`
      });
    } else if (m.p50 > 180) {
      list.push({
        level: 'medium',
        tag: 'Exposição',
        text: `Meios-tons muito claros (mediana ${m.p50}/255): reduza Exposição (-0.4 EV) para ganhar volume e contraste.`
      });
    }

    if (ex.digitalZoom && ex.digitalZoom > 1.05) {
      list.push({
        level: 'medium',
        tag: 'Óptica',
        text: `Zoom digital (${ex.digitalZoom.toFixed(1)}x) reduziu a nitidez real: prefira as lentes ópticas nativas (1x/2x/3x) do iPhone.`
      });
    }

    if (m.redClipPct > 1.5) {
      list.push({
        level: 'medium',
        tag: 'Cor / Pele',
        text: `Canal vermelho alto (${m.redClipPct}%): reduza Saturação do Vermelho/Laranja no HSL para evitar manchas na pele.`
      });
    }

    if (m.wbCast > 18) {
      list.push({
        level: 'refine',
        tag: 'Balanço de Branco',
        text: `Desvio de cor detectado (${m.wbCast}): neutralize Temperatura e Matiz antes de aplicar presets.`
      });
    }

    if (m.tonalSpan < 170) {
      list.push({
        level: 'refine',
        tag: 'Contraste',
        text: `Amplitude tonal fechada (${m.tonalSpan}/255): abra Pretos (-10) e Brancos (+15) na Curva de Tons para dar profundidade.`
      });
    }

    if (ex.format === 'JPEG' && list.length < 3) {
      list.push({
        level: 'refine',
        tag: 'Formato',
        text: `Arquivo JPEG 8-bit (${m.kbPerMp} KB/MP): fotografe em Apple ProRAW ou HEIC para ter mais margem de cor na edição.`
      });
    }

    // Garante que mesmo fotos nota 95-100 sempre tenham recomendações de refino fino
    if (list.length < 2) {
      list.push({
        level: 'refine',
        tag: 'Refino Fino',
        text: `Excelente base técnica: aplique Curva em S suave e Claridade +8 para destacar micro-contraste sem perder naturalidade.`
      });
    }
    if (list.length < 2) {
      list.push({
        level: 'refine',
        tag: 'Finalização',
        text: `Finalize com Nitidez +15 (Raio 0.8) e confira os tons de pele na ferramenta Falsa Cor (56–70 IRE).`
      });
    }

    const order = { high: 0, medium: 1, refine: 2 };
    list.sort((a, b) => order[a.level] - order[b.level]);
    return list;
  }

  return {
    PROFILES,
    analyzeImageFile,
    computeCompositeScore,
    groupBursts,
    renderInspectorCanvas,
    renderHistogramCanvas,
    renderWaveformCanvas,
    buildEditRecipe,
    buildImprovements,
    generateDemoPhotos
  };
})();
