(function () {
	'use strict';

	var contexts = [];
	var silentEl = null;
	var silentUrl = null;
	var retryTimer = 0;
	var gestureSeen = false;
	var errors = [];

	function note(err) {
		var msg = String((err && err.message) || err);
		if (errors.indexOf(msg) < 0) { errors.push(msg); console.warn('[S3AIR audio]', msg); }
	}

	function setSession() {
		try {
			if (navigator.audioSession && navigator.audioSession.type !== 'playback') {
				navigator.audioSession.type = 'playback';
			}
		} catch (e) { note(e); }
	}

	function buildSilentWav() {
		if (silentUrl) return silentUrl;
		var rate = 8000, frames = 4000;
		var buf = new ArrayBuffer(44 + frames * 2), v = new DataView(buf);
		function txt(o, s) { for (var i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); }
		txt(0, 'RIFF'); v.setUint32(4, 36 + frames * 2, true); txt(8, 'WAVE'); txt(12, 'fmt ');
		v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
		v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
		txt(36, 'data'); v.setUint32(40, frames * 2, true);

		for (var i = 0; i < frames; i++) v.setInt16(44 + i * 2, (i & 1) ? 1 : -1, true);
		silentUrl = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
		return silentUrl;
	}

	function keepMediaChannel() {
		setSession();
		try {
			if (!silentEl) {
				silentEl = document.createElement('audio');
				silentEl.setAttribute('x-webkit-airplay', 'deny');
				silentEl.setAttribute('playsinline', '');
				silentEl.preload = 'auto';
				silentEl.loop = true;
				silentEl.src = buildSilentWav();
			}
			if (silentEl.paused) {
				var p = silentEl.play();
				if (p && p.catch) p.catch(function () {});
			}
		} catch (e) { note(e); }
	}

	function isBlocked(ctx) { return ctx.state === 'suspended' || ctx.state === 'interrupted'; }

	function resumeAll() {
		for (var i = 0; i < contexts.length; i++) {
			var c = contexts[i];
			if (c.state !== 'closed' && isBlocked(c)) {
				try { var p = c.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) { note(e); }
			}
		}

		try {
			var sdl = window.Module && window.Module.SDL2;
			if (sdl && sdl.audioContext && contexts.indexOf(sdl.audioContext) < 0) track(sdl.audioContext);
		} catch (e) {  }
	}

	function pollWhileBlocked() {
		var anyBlocked = contexts.some(function (c) { return c.state !== 'closed' && isBlocked(c); });
		if (anyBlocked && !retryTimer) {
			retryTimer = setInterval(function () {
				resumeAll();
				if (!contexts.some(function (c) { return c.state !== 'closed' && isBlocked(c); })) {
					clearInterval(retryTimer); retryTimer = 0;
				}
			}, 500);
		}
	}

	function track(ctx) {
		if (contexts.indexOf(ctx) >= 0) return;
		contexts.push(ctx);
		try { ctx.addEventListener('statechange', function () { pollWhileBlocked(); }); } catch (e) { note(e); }
		if (gestureSeen) resumeAll();
		pollWhileBlocked();
	}

	['AudioContext', 'webkitAudioContext'].forEach(function (name) {
		var Orig = window[name];
		if (!Orig || Orig.__s3airWrapped) return;
		var Wrapped = function (opts) {
			setSession();
			var ctx = opts === undefined ? new Orig() : new Orig(opts);
			track(ctx);
			return ctx;
		};
		Wrapped.prototype = Orig.prototype;
		Wrapped.__s3airWrapped = true;
		try { Object.setPrototypeOf(Wrapped, Orig); } catch (e) {  }
		window[name] = Wrapped;
	});

	function onGesture(ev) {
		if (!ev.isTrusted) return;
		gestureSeen = true;
		keepMediaChannel();
		resumeAll();
	}
	['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'click', 'keydown'].forEach(function (t) {
		document.addEventListener(t, onGesture, { capture: true, passive: true });
	});

	function onReturn() {
		if (document.visibilityState === 'hidden') return;
		setSession();
		if (silentEl && silentEl.paused) { try { var p = silentEl.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {  } }
		resumeAll();
		pollWhileBlocked();
	}
	document.addEventListener('visibilitychange', onReturn);
	window.addEventListener('pageshow', onReturn);
	window.addEventListener('focus', onReturn);

	setSession();

	window.S3AIRAudio = {
		resume: resumeAll,
		status: function () {
			return {
				audioSession: navigator.audioSession ? navigator.audioSession.type : null,
				silentTagPlaying: !!(silentEl && !silentEl.paused),
				contexts: contexts.map(function (c) { return { state: c.state, sampleRate: c.sampleRate }; }),
				errors: errors.slice()
			};
		}
	};
})();
