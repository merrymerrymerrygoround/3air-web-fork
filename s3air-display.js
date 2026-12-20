(function () {
	'use strict';

	var DEFAULT_ASPECT = 16 / 9;
	var SNAP_TOLERANCE = 0.03;

	var canvas = null;
	var running = false;
	var lastW = 0, lastH = 0, pending = 0, dispatching = false;
	var aspect = DEFAULT_ASPECT;
	var counts = {}, candidate = '', detectedSize = '', panel = null, lastSync = 0;
	var debug = /[?&]debug\b/.test(location.search);

	var css = document.createElement('style');
	css.textContent =
		'body.s3air-running,body.s3air-running html{overscroll-behavior:none;}' +
		'html.s3air-running,html.s3air-running body{position:fixed;inset:0;width:100%;height:100%;margin:0;overflow:hidden;overscroll-behavior:none;background:#000;touch-action:none;}' +
		'html.s3air-running #gameView{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#000;box-sizing:border-box;' +
		'padding:0;' +
		'}' +
		'html.s3air-running #gameView canvas{display:block;flex:none;max-width:100%;max-height:100%;margin:0;touch-action:none;outline:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;}';
	document.head.appendChild(css);

	function noteViewport(ctx, x, y, w, h) {
		var c = ctx.canvas;
		if (!running || !c || c !== canvas) return;
		if (x !== 0 || y !== 0) return;
		if (w === c.width && h === c.height) return;
		if (w < 256 || w > 1200 || h < 192 || h > 300) return;
		var key = w + 'x' + h;
		counts[key] = (counts[key] || 0) + 1;
	}

	function hookViewport(ctor) {
		if (!ctor || !ctor.prototype || ctor.prototype.__s3airHooked) return;
		var original = ctor.prototype.viewport;
		ctor.prototype.viewport = function (x, y, w, h) {
			noteViewport(this, x, y, w, h);
			return original.apply(this, arguments);
		};
		ctor.prototype.__s3airHooked = true;
	}

	hookViewport(window.WebGLRenderingContext);
	hookViewport(window.WebGL2RenderingContext);

	function showDebug(cw, ch) {
		if (!debug) return;
		if (!panel) {
			panel = document.createElement('div');
			panel.style.cssText = 'position:fixed;left:4px;top:4px;z-index:99999;padding:2px 6px;background:rgba(0,0,0,.7);color:#0f0;font:12px monospace;pointer-events:none;white-space:pre;';
			document.body.appendChild(panel);
		}
		panel.textContent = 'game ' + (detectedSize || '?') + '  aspect ' + aspect.toFixed(3) + '\nbox ' + cw + 'x' + ch + '  canvas ' + canvas.width + 'x' + canvas.height;
	}

	function setGameSize(key) {
		detectedSize = key;
		var parts = key.split('x');
		var ratio = parseInt(parts[0], 10) / parseInt(parts[1], 10);
		var next = Math.abs(ratio / DEFAULT_ASPECT - 1) < SNAP_TOLERANCE ? DEFAULT_ASPECT : ratio;
		if (next !== aspect) {
			aspect = next;
			update();
		}
	}

	function syncBacking() {
		if (!canvas || !lastW || !lastH || !canvas.width || !canvas.height) return;
		if (Math.abs(canvas.width / canvas.height - lastW / lastH) < 0.01) return;
		var now = performance.now();
		if (now - lastSync < 250) return;
		lastSync = now;
		dispatching = true;
		try { window.dispatchEvent(new Event('resize')); } finally { dispatching = false; }
	}

	function detect() {
		if (!running) return;
		syncBacking();
		showDebug(lastW, lastH);
		var bestKey = '', bestCount = 0;
		for (var key in counts) {
			if (counts[key] > bestCount) {
				bestKey = key;
				bestCount = counts[key];
			}
		}
		counts = {};
		if (bestKey) {
			if (bestKey !== candidate) {
				candidate = bestKey;
				setGameSize(candidate);
			}
		}
		requestAnimationFrame(detect);
	}

	function update() {
		pending = 0;
		if (!running) return;
		canvas = canvas || document.getElementById('canvas');
		var view = document.getElementById('gameView');
		if (!canvas || !view) return;

		var cs = window.getComputedStyle(view);
		var availW = view.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
		var availH = view.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0);
		if (availW <= 0 || availH <= 0) return;

		var w = availH * aspect, h = availH;
		if (w > availW) {
			w = availW;
			h = availW / aspect;
		}
		var cw = Math.floor(w), ch = Math.floor(h);

		canvas.style.width = cw + 'px';
		canvas.style.height = ch + 'px';
		showDebug(cw, ch);

		if (cw !== lastW || ch !== lastH) {
			lastW = cw; lastH = ch;
			dispatching = true;
			try { window.dispatchEvent(new Event('resize')); } finally { dispatching = false; }
		}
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
		requestAnimationFrame(detect);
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
