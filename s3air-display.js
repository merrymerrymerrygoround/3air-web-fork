(function () {
	'use strict';

	var DEFAULT_ASPECT = 16 / 9;
	var SNAP_TOLERANCE = 0.03;
	var SAMPLE_INTERVAL = 250;
	var SAMPLE_LENGTH = 50;

	var canvas = null;
	var running = false;
	var lastW = 0, lastH = 0, pending = 0, dispatching = false;
	var aspect = DEFAULT_ASPECT;
	var sampling = false;
	var counts = {};
	var candidate = '', detectedSize = '', panel = null;
	var lastSync = 0, syncDelay = 250, sampleTimer = 0;
	var debug = /[?&]debug\b/.test(location.search);

	var css = document.createElement('style');
	css.textContent =
		'#canvas{width:100vw;height:100vh;}' +
		'body.s3air-running,body.s3air-running html{overscroll-behavior:none;}' +
		'html.s3air-running,html.s3air-running body{position:fixed;inset:0;width:100%;height:100%;margin:0;overflow:hidden;overscroll-behavior:none;background:#000;touch-action:none;}' +
		'html.s3air-running #gameView{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#000;box-sizing:border-box;padding:0;}' +
		'html.s3air-running #gameView canvas{display:block;flex:none;max-width:100%;max-height:100%;margin:0;touch-action:none;outline:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;}';
	document.head.appendChild(css);

	function noteViewport(ctx, x, y, w, h) {
		var c = ctx.canvas;
		if (c !== canvas || x !== 0 || y !== 0) return;
		if (w < 256 || w > 1200 || h < 192 || h > 300) return;
		if (w === c.width && h === c.height) return;
		var key = w * 4096 + h;
		counts[key] = (counts[key] || 0) + 1;
	}

	function hookViewport(ctor) {
		if (!ctor || !ctor.prototype || ctor.prototype.__s3airHooked) return;
		var original = ctor.prototype.viewport;
		ctor.prototype.viewport = function (x, y, w, h) {
			if (sampling) noteViewport(this, x, y, w, h);
			return original.call(this, x, y, w, h);
		};
		ctor.prototype.__s3airHooked = true;
	}

	hookViewport(window.WebGLRenderingContext);
	hookViewport(window.WebGL2RenderingContext);

	function showDebug(cw, ch) {
		if (!debug || !canvas) return;
		if (!panel) {
			panel = document.createElement('div');
			panel.style.cssText = 'position:fixed;left:4px;top:4px;z-index:99999;padding:2px 6px;background:rgba(0,0,0,.7);color:#0f0;font:12px monospace;pointer-events:none;white-space:pre;';
			document.body.appendChild(panel);
		}
		panel.textContent = 'game ' + (detectedSize || '?') + '  aspect ' + aspect.toFixed(3) + '\nbox ' + cw + 'x' + ch + '  canvas ' + canvas.width + 'x' + canvas.height;
	}

	function setGameSize(w, h) {
		detectedSize = w + 'x' + h;
		var ratio = w / h;
		var next = Math.abs(ratio / DEFAULT_ASPECT - 1) < SNAP_TOLERANCE ? DEFAULT_ASPECT : ratio;
		if (next !== aspect) {
			aspect = next;
			update();
		}
	}

	function fireResize() {
		dispatching = true;
		try { window.dispatchEvent(new Event('resize')); } finally { dispatching = false; }
	}

	function syncBacking() {
		if (!canvas || !lastW || !lastH || !canvas.width || !canvas.height) return;
		if (Math.abs(canvas.width / canvas.height - lastW / lastH) < 0.01) {
			syncDelay = 250;
			return;
		}
		var now = performance.now();
		if (now - lastSync < syncDelay) return;
		lastSync = now;
		syncDelay = Math.min(syncDelay * 2, 4000);
		fireResize();
	}

	function finishSample() {
		sampling = false;
		var bestKey = 0, bestCount = 0;
		for (var key in counts) {
			if (counts[key] > bestCount) {
				bestKey = +key;
				bestCount = counts[key];
			}
		}
		counts = {};
		if (bestKey && bestKey !== candidate) {
			candidate = bestKey;
			setGameSize(Math.floor(bestKey / 4096), bestKey % 4096);
		}
		syncBacking();
		showDebug(lastW, lastH);
	}

	function sample() {
		if (!running) return;
		counts = {};
		sampling = true;
		setTimeout(finishSample, SAMPLE_LENGTH);
	}

	function update() {
		pending = 0;
		if (!running) return;
		canvas = canvas || document.getElementById('canvas');
		var view = document.getElementById('gameView');
		if (!canvas || !view) return;

		var availW = view.clientWidth;
		var availH = view.clientHeight;
		if (availW <= 0 || availH <= 0) return;

		var w = availH * aspect, h = availH;
		if (w > availW) {
			w = availW;
			h = availW / aspect;
		}
		var cw = Math.floor(w), ch = Math.floor(h);

		canvas.style.width = cw + 'px';
		canvas.style.height = ch + 'px';

		if (cw !== lastW || ch !== lastH) {
			lastW = cw; lastH = ch;
			fireResize();
		}
		showDebug(cw, ch);
	}

	function schedule() {
		if (!running || dispatching || pending) return;
		pending = requestAnimationFrame(update);
	}

	function start() {
		running = true;
		document.documentElement.classList.add('s3air-running');
		canvas = document.getElementById('canvas');
		update();
		setTimeout(schedule, 100);
		if (!sampleTimer) sampleTimer = setInterval(sample, SAMPLE_INTERVAL);
	}

	window.addEventListener('resize', schedule);
	window.addEventListener('orientationchange', function () {
		schedule(); setTimeout(schedule, 120); setTimeout(schedule, 400);
	});
	window.addEventListener('pageshow', schedule);
	document.addEventListener('fullscreenchange', schedule);
	document.addEventListener('webkitfullscreenchange', schedule);
	if (window.visualViewport) {
		window.visualViewport.addEventListener('resize', schedule);
		window.visualViewport.addEventListener('scroll', schedule);
	}

	['gesturestart', 'gesturechange', 'gestureend'].forEach(function (t) {
		document.addEventListener(t, function (e) { if (running) e.preventDefault(); }, { passive: false });
	});

	window.S3AIRDisplay = { apply: start, refresh: schedule };
})();
