(function () {
	'use strict';

	var canvas = null;
	var running = false;
	var lastW = 0, lastH = 0, pending = 0, dispatching = false;

	var css = document.createElement('style');
	css.textContent =
		'body.s3air-running,body.s3air-running html{overscroll-behavior:none;}' +
		'html.s3air-running,html.s3air-running body{position:fixed;inset:0;width:100%;height:100%;margin:0;overflow:hidden;overscroll-behavior:none;background:#000;touch-action:none;}' +
		'html.s3air-running #gameView{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#000;box-sizing:border-box;' +
		'padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);' +
		'}' +
		'html.s3air-running #gameView canvas{display:block;max-width:100%;max-height:100%;margin:0;touch-action:none;outline:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;}';
	document.head.appendChild(css);

	function update() {
		pending = 0;
		if (!running) return;
		canvas = canvas || document.getElementById('canvas');
		if (!canvas) return;

		canvas.style.width = '100%';
		canvas.style.height = '100%';

		var r = canvas.getBoundingClientRect();
		var cw = Math.round(r.width), ch = Math.round(r.height);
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
		update();
		setTimeout(schedule, 100);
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
