/* Image Resizer — header menu (hamburger). Runs on every page. */
(function () {
  var menuBtn = document.getElementById('menuBtn');
  var mainNav = document.querySelector('nav.main');
  if (menuBtn && mainNav) {
    menuBtn.addEventListener('click', function () {
      var open = mainNav.classList.toggle('open');
      menuBtn.classList.toggle('open', open);
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    mainNav.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function () {
        mainNav.classList.remove('open');
        menuBtn.classList.remove('open');
        menuBtn.setAttribute('aria-expanded', 'false');
      });
    });
  }
})();

/* Image Resizer tool — pure client-side canvas resizing. Runs only on the homepage.
   No network calls: the image never leaves the visitor's browser. */
(function () {
  function $(id) { return document.getElementById(id); }

  var dropZone = $('dropZone');
  if (!dropZone) return; // not the homepage — nothing else to do

  var fileInput = $('fileInput');
  var selectBtn = $('selectImageBtn');
  var fileInfo = $('fileInfo');
  var previewImg = $('previewImg');
  var fileNameEl = $('fileName');
  var fileMetaEl = $('fileMeta');
  var dimWidth = $('dimWidth');
  var dimHeight = $('dimHeight');
  var dimUnit = $('dimUnit');
  var keepAspect = $('keepAspect');
  var formatSelect = $('formatSelect');
  var targetSize = $('targetSize');
  var targetUnit = $('targetUnit');
  var resizeBtn = $('resizeBtn');
  var resizeHint = $('resizeHint');
  var errorBox = $('errorBox');
  var resultBox = $('resultBox');
  var resultImg = $('resultImg');
  var resultDims = $('resultDims');
  var resultNote = $('resultNote');
  var downloadBtn = $('downloadBtn');
  var againLink = $('againLink');
  var cropStageWrap = $('cropStageWrap');
  var cropStage = $('cropStage');
  var cropImg = $('cropImg');
  var cropBox = $('cropBox');
  var cropCaption = $('cropCaption');

  var orig = null; // { img, name, width, height, size }
  var resultUrl = null;
  var resultBlob = null;
  var resultFileName = '';
  var crop = null; // { cx, cy, fw, fh } — crop box centre/size as fractions of the displayed image

  function formatBytes(n) {
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function showError(msg) {
    errorBox.textContent = msg;
    errorBox.classList.add('show');
  }
  function clearError() { errorBox.classList.remove('show'); errorBox.textContent = ''; }

  function setResizeEnabled(on) {
    resizeBtn.disabled = !on;
    resizeHint.textContent = on
      ? 'Bereit — tippen Sie auf „Bild verkleinern", um Ihre verkleinerte Kopie zu erstellen.'
      : 'Wählen Sie zuerst ein Bild zum Verkleinern.';
  }

  function openPicker() { fileInput.click(); }

  dropZone.addEventListener('click', openPicker);
  dropZone.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPicker(); }
  });
  selectBtn.addEventListener('click', function (e) { e.stopPropagation(); openPicker(); });
  fileInput.addEventListener('change', function () {
    if (fileInput.files && fileInput.files[0]) handleFile(fileInput.files[0]);
    fileInput.value = '';
  });
  ['dragenter', 'dragover'].forEach(function (evt) {
    dropZone.addEventListener(evt, function (e) { e.preventDefault(); dropZone.classList.add('drag-over'); });
  });
  ['dragleave', 'drop'].forEach(function (evt) {
    dropZone.addEventListener(evt, function (e) { e.preventDefault(); dropZone.classList.remove('drag-over'); });
  });
  dropZone.addEventListener('drop', function (e) {
    var files = e.dataTransfer && e.dataTransfer.files;
    if (files && files[0]) handleFile(files[0]);
  });

  function handleFile(file) {
    clearError();
    if (!file || !file.type || file.type.indexOf('image/') !== 0) {
      showError('Diese Datei ist kein Bild. Bitte wählen Sie eine JPG-, PNG-, WebP- oder andere Bilddatei.');
      return;
    }
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        orig = { img: img, name: file.name, width: img.naturalWidth, height: img.naturalHeight, size: file.size };
        previewImg.src = reader.result;
        fileNameEl.textContent = file.name;
        fileMetaEl.textContent = img.naturalWidth + ' × ' + img.naturalHeight + ' px · ' + formatBytes(file.size);
        fileInfo.classList.add('show');
        dimUnit.value = 'pixel';
        dimWidth.value = img.naturalWidth;
        dimHeight.value = img.naturalHeight;
        resultBox.classList.remove('show');
        setResizeEnabled(true);
        cropImg.src = reader.result;
        cropStageWrap.classList.add('show');
        recomputeCrop(null);
      };
      img.onerror = function () {
        showError('Leider konnte dieses Bild nicht geöffnet werden. Bitte versuchen Sie es mit einer anderen Bilddatei.');
      };
      img.src = reader.result;
    };
    reader.onerror = function () {
      showError('Leider konnte dieses Bild nicht gelesen werden. Bitte versuchen Sie es erneut.');
    };
    reader.readAsDataURL(file);
  }

  function ratio() { return orig.width / orig.height; }

  function syncFromWidth() {
    if (!orig || !keepAspect.checked) return;
    var w = parseFloat(dimWidth.value);
    if (!isFinite(w) || w <= 0) return;
    if (dimUnit.value === 'percent') {
      dimHeight.value = dimWidth.value;
    } else {
      dimHeight.value = Math.max(1, Math.round(w / ratio()));
    }
  }
  function syncFromHeight() {
    if (!orig || !keepAspect.checked) return;
    var h = parseFloat(dimHeight.value);
    if (!isFinite(h) || h <= 0) return;
    if (dimUnit.value === 'percent') {
      dimWidth.value = dimHeight.value;
    } else {
      dimWidth.value = Math.max(1, Math.round(h * ratio()));
    }
  }
  dimWidth.addEventListener('input', syncFromWidth);
  dimHeight.addEventListener('input', syncFromHeight);
  dimWidth.addEventListener('input', function () { if (orig) recomputeCrop(crop); });
  dimHeight.addEventListener('input', function () { if (orig) recomputeCrop(crop); });
  keepAspect.addEventListener('change', function () { if (orig) recomputeCrop(crop); });

  dimUnit.addEventListener('change', function () {
    if (!orig) return;
    var w = parseFloat(dimWidth.value);
    var h = parseFloat(dimHeight.value);
    if (dimUnit.value === 'percent') {
      if (isFinite(w) && w > 0) dimWidth.value = Math.round((w / orig.width) * 100);
      if (isFinite(h) && h > 0) dimHeight.value = Math.round((h / orig.height) * 100);
    } else {
      if (isFinite(w) && w > 0) dimWidth.value = Math.max(1, Math.round((w / 100) * orig.width));
      if (isFinite(h) && h > 0) dimHeight.value = Math.max(1, Math.round((h / 100) * orig.height));
    }
  });
  dimUnit.addEventListener('change', function () { if (orig) recomputeCrop(crop); });

  /* Compute the target pixel size from the Dimensions fields.
     Returns { w, h } or null (and shows an error, unless silent). */
  function computeTarget(silent) {
    var wIn = parseFloat(dimWidth.value);
    var hIn = parseFloat(dimHeight.value);
    var wOk = isFinite(wIn) && wIn > 0;
    var hOk = isFinite(hIn) && hIn > 0;
    if (!wOk && !hOk) {
      if (!silent) showError('Bitte geben Sie zuerst eine Breite oder eine Höhe ein — oder beides. Nur Zahlen, größer als null.');
      return null;
    }
    var w, h;
    if (dimUnit.value === 'percent') {
      if (wIn > 500 || hIn > 500) {
        if (!silent) showError('Prozent darf nicht mehr als 500 % sein. Bitte geben Sie einen kleineren Wert ein.');
        return null;
      }
      if (wOk && hOk) { w = (wIn / 100) * orig.width; h = (hIn / 100) * orig.height; }
      else if (wOk) { w = (wIn / 100) * orig.width; h = w / ratio(); }
      else { h = (hIn / 100) * orig.height; w = h * ratio(); }
    } else {
      if (wOk && hOk) { w = wIn; h = hIn; }
      else if (wOk) { w = wIn; h = w / ratio(); }
      else { h = hIn; w = h * ratio(); }
    }
    w = Math.max(1, Math.round(w));
    h = Math.max(1, Math.round(h));
    if (w > 8000 || h > 8000) {
      if (!silent) showError('Diese Größe ist zu groß — die längste Seite darf höchstens 8.000 px sein. Bitte geben Sie kleinere Abmessungen ein.');
      return null;
    }
    if (w * h > 100000000) {
      if (!silent) showError('Diese Größe ist zu groß — bitte halten Sie die Gesamtzahl unter 100 Megapixel.');
      return null;
    }
    return { w: w, h: h };
  }

  /* ---------- Draggable crop box ---------- */
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  /* Target aspect ratio from the Dimensions fields (same math as
     computeTarget, but silent). Falls back to the original image aspect
     when no usable dimensions are set. */
  function targetAspect() {
    if (!orig) return null;
    var t = computeTarget(true);
    return t ? t.w / t.h : ratio();
  }

  function isWholeCrop() {
    return !crop || (crop.fw >= 0.999 && crop.fh >= 0.999);
  }

  function gcd(a, b) {
    a = Math.abs(Math.round(a)); b = Math.abs(Math.round(b));
    while (b) { var t = a % b; a = b; b = t; }
    return a || 1;
  }

  /* Crop region in ORIGINAL image pixels, clamped to the image.
     The rect's aspect always matches the exact target aspect (target.w /
     target.h from computeTarget), so the drawn output is exactly the
     target size with no stretching. The box fractions already carry that
     aspect, but rounding them to whole pixels can shift it (e.g. a
     1151 x 575 px box for an 800 x 400 px target), so the rect is sized
     from the target aspect itself, keeping the box centre. A whole-image
     crop still uses the whole image, exactly as before. */
  function cropSourceRect() {
    if (!orig) return { sx: 0, sy: 0, sw: 0, sh: 0 };
    if (!crop) return { sx: 0, sy: 0, sw: orig.width, sh: orig.height };
    if (isWholeCrop()) return { sx: 0, sy: 0, sw: orig.width, sh: orig.height };

    var target = computeTarget(true);
    var aspect = target ? target.w / target.h : ratio();

    // Box centre and size in original pixels (float, exact aspect).
    var cx = crop.cx * orig.width;
    var cy = crop.cy * orig.height;
    var bw = crop.fw * orig.width;
    var bh = crop.fh * orig.height;

    // Force the exact target aspect, keeping the centre: shrink the side
    // that is too long for the aspect.
    if (bw / bh > aspect) { bw = bh * aspect; }
    else { bh = bw / aspect; }

    var sw, sh;
    var exact = false;
    if (target) {
      // Integer rect with the exact target aspect: scale the target's own
      // reduced ratio to the box. Use it when it stays within 2% of the
      // box size, so the previewed crop and the downloaded crop match.
      var g = gcd(target.w, target.h);
      var uw = target.w / g, uh = target.h / g;
      var k = Math.floor(Math.min(bw / uw, bh / uh));
      if (k >= 1) {
        var ew = k * uw, eh = k * uh;
        if ((bw - ew) / bw <= 0.02 && (bh - eh) / bh <= 0.02) {
          sw = ew; sh = eh; exact = true;
        }
      }
    }
    if (!exact) {
      // Round the box to whole pixels, deriving one side from the other
      // through the exact target aspect (never from the box's own rounded
      // aspect), and keep the rect inside the box.
      sw = Math.max(1, Math.round(bw));
      sh = Math.max(1, Math.round(sw / aspect));
      if (sh > bh) { sh = Math.max(1, Math.floor(bh)); sw = Math.max(1, Math.round(sh * aspect)); }
      if (sw > bw) { sw = Math.max(1, Math.floor(bw)); sh = Math.max(1, Math.round(sw / aspect)); }
    }

    // Centre the rect on the box centre, keeping it inside the image.
    var sx = clamp(Math.round(cx - sw / 2), 0, orig.width - sw);
    var sy = clamp(Math.round(cy - sh / 2), 0, orig.height - sh);
    return { sx: sx, sy: sy, sw: sw, sh: sh };
  }

  function layoutCropBox() {
    if (!orig || !crop) return;
    var dw = cropImg.clientWidth, dh = cropImg.clientHeight;
    if (!dw || !dh) return;
    cropBox.style.left = ((crop.cx - crop.fw / 2) * dw) + 'px';
    cropBox.style.top = ((crop.cy - crop.fh / 2) * dh) + 'px';
    cropBox.style.width = (crop.fw * dw) + 'px';
    cropBox.style.height = (crop.fh * dh) + 'px';
  }

  function updateCaption() {
    if (!orig || !crop) return;
    if (isWholeCrop()) {
      var wholeTarget = computeTarget(true);
      var wholeText = 'Das ganze Bild wird verwendet. Zum Zuschneiden deaktivieren Sie „Seitenverhältnis beibehalten" und geben Sie eine andere Breite und Höhe ein.';
      if (wholeTarget) wholeText += ' Der Download wird ' + wholeTarget.w + ' × ' + wholeTarget.h + ' px.';
      cropCaption.textContent = wholeText;
      return;
    }
    var src = cropSourceRect();
    var target = computeTarget(true);
    var text = 'Zuschneidebereich: ' + src.sw + ' × ' + src.sh + ' px von ' + orig.width + ' × ' + orig.height +
      ' — ziehen Sie den Rahmen, um auszuwählen, was bleibt.';
    if (target) text += ' Der Download wird ' + target.w + ' × ' + target.h + ' px.';
    cropCaption.textContent = text;
  }

  /* Recompute the box for the current target aspect. Largest rectangle of
     that aspect fitting inside the displayed image; keeps the previous
     relative centre when one is given, otherwise centres the box. */
  function recomputeCrop(centre) {
    if (!orig) return;
    var dw = cropImg.clientWidth, dh = cropImg.clientHeight;
    if (!dw || !dh) return;
    var aspect = targetAspect();
    var oa = ratio();
    if (Math.abs(aspect - oa) / oa < 0.01) {
      crop = { cx: 0.5, cy: 0.5, fw: 1, fh: 1 };
    } else {
      var bw = dw, bh = bw / aspect;
      if (bh > dh) { bh = dh; bw = bh * aspect; }
      var fw = bw / dw, fh = bh / dh;
      var cx = centre ? centre.cx : 0.5;
      var cy = centre ? centre.cy : 0.5;
      crop = {
        cx: clamp(cx, fw / 2, 1 - fw / 2),
        cy: clamp(cy, fh / 2, 1 - fh / 2),
        fw: fw, fh: fh
      };
    }
    layoutCropBox();
    updateCaption();
  }

  cropImg.addEventListener('load', function () {
    if (orig && cropStageWrap.classList.contains('show')) recomputeCrop(null);
  });

  window.addEventListener('resize', function () { layoutCropBox(); });

  /* Drag the box with mouse or touch (Pointer Events). */
  var drag = null;
  cropBox.addEventListener('pointerdown', function (e) {
    if (!orig || !crop) return;
    e.preventDefault();
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: crop.cx, cy: crop.cy };
    cropBox.classList.add('dragging');
    if (cropBox.setPointerCapture) {
      try { cropBox.setPointerCapture(e.pointerId); } catch (err) {}
    }
  });
  cropBox.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var dw = cropImg.clientWidth, dh = cropImg.clientHeight;
    if (!dw || !dh) return;
    crop.cx = clamp(drag.cx + (e.clientX - drag.x) / dw, crop.fw / 2, 1 - crop.fw / 2);
    crop.cy = clamp(drag.cy + (e.clientY - drag.y) / dh, crop.fh / 2, 1 - crop.fh / 2);
    layoutCropBox();
    updateCaption();
  });
  function endDrag() {
    if (!drag) return;
    drag = null;
    cropBox.classList.remove('dragging');
  }
  cropBox.addEventListener('pointerup', endDrag);
  cropBox.addEventListener('pointercancel', endDrag);

  function canvasToBlob(canvas, type, quality) {
    return new Promise(function (resolve) {
      canvas.toBlob(function (b) { resolve(b); }, type, quality);
    });
  }

  function mimeFor(format) {
    if (format === 'png') return 'image/png';
    if (format === 'webp') return 'image/webp';
    return 'image/jpeg';
  }
  function extFor(format) {
    if (format === 'png') return '.png';
    if (format === 'webp') return '.webp';
    return '.jpg';
  }

  resizeBtn.addEventListener('click', function () {
    if (!orig) { showError('Wählen Sie zuerst ein Bild zum Verkleinern.'); return; }
    clearError();
    var target = computeTarget();
    if (!target) return;

    var format = formatSelect.value;
    var mime = mimeFor(format);
    var canvas = document.createElement('canvas');
    canvas.width = target.w;
    canvas.height = target.h;
    var ctx = canvas.getContext('2d');
    if (format === 'jpg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, target.w, target.h); }
    var src = cropSourceRect();
    ctx.drawImage(orig.img, src.sx, src.sy, src.sw, src.sh, 0, 0, target.w, target.h);

    var targetBytes = null;
    var tVal = parseFloat(targetSize.value);
    if (isFinite(tVal) && tVal > 0) {
      targetBytes = Math.round(tVal * (targetUnit.value === 'kb' ? 1024 : 1024 * 1024));
    }

    var done = function (blob, note) {
      if (!blob) {
        showError('Leider hat das Verkleinern bei diesem Bild nicht funktioniert. Bitte versuchen Sie es mit einem anderen Bild oder Format.');
        return;
      }
      if (resultUrl) URL.revokeObjectURL(resultUrl);
      resultBlob = blob;
      resultUrl = URL.createObjectURL(blob);
      var base = orig.name.replace(/\.[^.]+$/, '') || 'image';
      resultFileName = base + '-verkleinert' + extFor(format);
      resultImg.src = resultUrl;
      resultImg.alt = 'Verkleinertes Bild — ' + target.w + ' mal ' + target.h + ' Pixel';
      resultDims.textContent = 'Neue Größe: ' + target.w + ' × ' + target.h + ' px · ' + formatBytes(blob.size) +
        ' (vorher ' + orig.width + ' × ' + orig.height + ' px · ' + formatBytes(orig.size) + ')';
      var notes = [];
      if (!isWholeCrop()) {
        notes.push('Zugeschnitten auf ' + src.sw + ' × ' + src.sh + ' px, dann verkleinert auf ' + target.w + ' × ' + target.h + ' px.');
      }
      if (note) notes.push(note);
      var finalNote = notes.join(' ');
      if (finalNote) { resultNote.textContent = finalNote; resultNote.classList.add('show'); }
      else { resultNote.classList.remove('show'); resultNote.textContent = ''; }
      resultBox.classList.add('show');
      resultBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    };

    if (targetBytes && format !== 'png') {
      // Binary-search the highest quality that fits under the target size.
      canvasToBlob(canvas, mime, 0.95).then(function (top) {
        if (top && top.size <= targetBytes) { done(top, null); return; }
        var lo = 0.05, hi = 0.95, best = null;
        var steps = 0;
        var tryQ = function (q) {
          return canvasToBlob(canvas, mime, q).then(function (b) {
            steps++;
            if (b && b.size <= targetBytes) { best = b; lo = q; }
            else { hi = q; }
            if (steps < 9 && hi - lo > 0.02) return tryQ((lo + hi) / 2);
            if (best) { done(best, null); return; }
            // Even the lowest quality is still over the target.
            return canvasToBlob(canvas, mime, 0.05).then(function (lowest) {
              done(lowest, 'Wir konnten Ihre Zielgröße von ' + formatBytes(targetBytes) +
                ' selbst mit der niedrigsten Qualität nicht erreichen, also haben wir die niedrigste Qualität verwendet. Versuchen Sie kleinere Abmessungen, um die Datei kleiner zu machen.');
            });
          });
        };
        return tryQ((lo + hi) / 2);
      });
    } else if (targetBytes && format === 'png') {
      canvasToBlob(canvas, mime).then(function (blob) {
        done(blob, 'Die Zieldateigröße gilt nicht für PNG — PNG ist verlustfrei, daher kann seine Qualität nicht gesenkt werden, um die Datei zu verkleinern. Wählen Sie JPG oder WebP, wenn Sie eine Datei unter einer bestimmten Größe benötigen.');
      });
    } else {
      canvasToBlob(canvas, mime, 0.92).then(function (blob) { done(blob, null); });
    }
  });

  downloadBtn.addEventListener('click', function () {
    if (!resultBlob || !resultUrl) return;
    var a = document.createElement('a');
    a.href = resultUrl;
    a.download = resultFileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  });

  againLink.addEventListener('click', function () {
    orig = null;
    if (resultUrl) { URL.revokeObjectURL(resultUrl); resultUrl = null; }
    resultBlob = null;
    crop = null;
    cropStageWrap.classList.remove('show');
    cropCaption.textContent = '';
    fileInfo.classList.remove('show');
    resultBox.classList.remove('show');
    dimWidth.value = '';
    dimHeight.value = '';
    targetSize.value = '';
    clearError();
    setResizeEnabled(false);
    dropZone.scrollIntoView({ behavior: 'smooth', block: 'center' });
    dropZone.focus();
  });

  setResizeEnabled(false);
})();
