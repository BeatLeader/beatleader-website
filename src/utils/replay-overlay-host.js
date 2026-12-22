// A copy of the Replayer's web/overlay-host.js (the BeatSaber-Rust-Replays player): keep the two in step.
// The host side of the player's overlay mode (overlay.js documents the postMessage protocol): one persistent player
// iframe fixed over the page's viewport, clipped (clip-path, which hit testing follows) to the regions the player
// reports, so the page underneath stays clickable where the player draws nothing.
//
//   import {ReplayOverlay} from '<player>/overlay-host.js';
//   const overlay = new ReplayOverlay({playerUrl: 'https://replay.beatleader.xyz/'});
//   overlay.open({scoreId: 12345});                 // or {link}, {playlist[, scoreId]}, {live: playerId},
//                                                   // {preview: {id | hash, difficulty?, mode?}}; options: time (ms), mode
//   overlay.collapse(); overlay.expand(); overlay.close();
//   overlay.addEventListener('navigate', e => { e.preventDefault(); router.goto(e.detail.url); })
// Events (CustomEvent, detail = the message): ready, layout, score, navigate (cancelable: else the page goes there),
// closerequest (cancelable: else the overlay closes), closed, timeout (the player never answered `ready`), destroyed.
// A player that does not answer gets a close button of the page's own after HOST_CLOSE_DELAY and is removed after
// `readyTimeout`.
// Glass: a cross-site iframe's backdrop-filter sees only its own document, so this module draws the glass under the
// iframe for every region that asks for it (capability 'glass'), and the player turns those regions' own blur off.
// Firefox redraws the page's blur effects under a whole player every frame (a third of the GPU time on beatleader.com),
// so once the player has shown expanded for PAGE_HIDE_DELAY the rest of the page is hidden until it collapses or closes.

export const PROTOCOL = 'bsr-overlay';
export const VERSION = 1;
// BeatLeader's hosts and any subdomain, and localhost for development
export const ALLOWED_ORIGIN = /^(https:\/\/([a-z0-9-]+\.)*beatleader\.(com|xyz|net)|https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?)$/;
// sent to the player on every `ready` (the `host` message)
export const HOST_CAPABILITIES = ['glass'];
const HOST_CLOSE_DELAY = 2500;
// longer than the player's 240 ms corner rounding
const PAGE_HIDE_DELAY = 500;

const num = (v, lo, hi, fallback) => (v !== null && v !== '' && Number.isFinite(+v) ? Math.max(lo, Math.min(hi, +v)) : fallback);
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// Rounded rectangles, one closed subpath each: their union under the nonzero rule.
export function regionsPath(regions) {
	const f = v => Math.round(v * 10) / 10;
	const parts = regions.map(({x, y, w, h, r = 0}) => {
		r = Math.max(0, Math.min(r, w / 2, h / 2));
		if (!r) return `M${f(x)} ${f(y)}H${f(x + w)}V${f(y + h)}H${f(x)}Z`;
		return `M${f(x + r)} ${f(y)}H${f(x + w - r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + w)} ${f(y + r)}V${f(y + h - r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + w - r)} ${f(y + h)}H${f(x + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x)} ${f(y + h - r)}V${f(y + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + r)} ${f(y)}Z`;
	});
	return parts.length ? `path('${parts.join('')}')` : 'inset(50%)';
}

function query(target) {
	const p = new URLSearchParams();
	if (target.live) {
		p.set('live', String(target.live));
		return p;
	}
	const preview = target.preview;
	if (preview) {
		if (preview.id) p.set('id', String(preview.id));
		else if (preview.hash) p.set('hash', String(preview.hash));
		if (preview.difficulty) p.set('difficulty', String(preview.difficulty));
		if (preview.mode) p.set('mode', String(preview.mode));
	} else {
		if (target.playlist) p.set('playlist', String(target.playlist));
		if (target.scoreId) p.set('scoreId', String(target.scoreId));
		else if (target.link) p.set('link', String(target.link));
	}
	if (target.time > 0) p.set('time', String(Math.round(target.time)));
	return p;
}

// The `open` message's load fields (an older player ignores live / preview).
function openFields(target) {
	if (target.live) return {live: String(target.live)};
	if (target.preview) {
		const {id, hash, difficulty, mode} = target.preview;
		return {preview: {id: id || undefined, hash: id ? undefined : hash || undefined, difficulty: difficulty || undefined, mode: mode || undefined}, time: target.time || undefined};
	}
	return {scoreId: target.scoreId || undefined, link: target.link || undefined, playlist: target.playlist || undefined, time: target.time || undefined};
}

export class ReplayOverlay extends EventTarget {
	// playerUrl: its origin is the only one this module talks to; parent: document.body by default; readyTimeout: ms a
	// new player has to answer `ready` (0: no limit)
	constructor({playerUrl = 'https://replay.beatleader.xyz/', zIndex = 2147483000, parent = null, readyTimeout = 12000} = {}) {
		super();
		this.playerUrl = new URL(playerUrl, location.href);
		this.playerOrigin = this.playerUrl.origin;
		if (!ALLOWED_ORIGIN.test(this.playerOrigin)) throw new Error(`overlay-host: ${this.playerOrigin} is not an allowed player origin`);
		this.zIndex = zIndex;
		this.parent = parent;
		this.readyTimeout = readyTimeout;
		this.iframe = null;
		this.hostClose = null;
		this.ready = false;
		this.mode = 'closed';
		this.queue = [];
		this.layout = null;
		this.score = null;
		this.glassBox = null;
		// region id -> glass element
		this.glass = new Map();
		// [element, its inline visibility, its priority] while the page is hidden
		this.hiddenPage = null;
		this.pageHideTimer = null;
		this.wholeLayout = false;
		this.onMessage = e => this.receive(e);
		window.addEventListener('message', this.onMessage);
	}

	// Made on the first open (after destroy() too) with that replay in its URL, kept for the next ones.
	create(target, mode) {
		window.addEventListener('message', this.onMessage);
		const f = document.createElement('iframe');
		const p = query(target);
		p.set('overlay', '1');
		// without a mode the player opens in its viewer's last one (`mode` is a preview's characteristic)
		if (mode === 'collapsed' || mode === 'expanded') p.set('overlayMode', mode);
		// the host's click is the user gesture: the player starts at once
		p.set('autoplay', 'true');
		const url = new URL(this.playerUrl);
		p.forEach((v, k) => url.searchParams.set(k, v));
		f.src = url.href;
		f.title = 'Replay player';
		f.allow = 'autoplay; fullscreen; clipboard-write';
		Object.assign(f.style, {
			position: 'fixed',
			inset: '0',
			width: '100%',
			height: '100%',
			border: '0',
			margin: '0',
			padding: '0',
			background: 'transparent',
			colorScheme: 'normal',
			zIndex: String(this.zIndex),
			// expanded until the player's first layout says otherwise
			clipPath: 'none',
		});
		f.addEventListener('load', () => this.post({type: 'ping'}, true));
		// the glass layer: the iframe's z-index, inserted just before it so it paints under it
		const g = document.createElement('div');
		g.setAttribute('aria-hidden', 'true');
		Object.assign(g.style, {position: 'fixed', inset: '0', margin: '0', padding: '0', border: '0', pointerEvents: 'none', zIndex: String(this.zIndex)});
		const parent = this.parent || document.body;
		parent.appendChild(g);
		parent.appendChild(f);
		this.glassBox = g;
		this.iframe = f;
		this.ready = false;
		this.waitForReady();
	}

	waitForReady() {
		clearTimeout(this.hostCloseTimer);
		clearTimeout(this.readyTimer);
		this.hostCloseTimer = setTimeout(() => this.showHostClose(), HOST_CLOSE_DELAY);
		if (this.readyTimeout > 0) {
			this.readyTimer = setTimeout(() => {
				if (this.ready || !this.iframe) return;
				this.emit('timeout', {});
				this.destroy();
			}, this.readyTimeout);
		}
	}

	showHostClose() {
		if (this.ready || !this.iframe || this.hostClose) return;
		const b = document.createElement('button');
		b.type = 'button';
		b.textContent = '×';
		b.title = 'Close the replay player';
		b.setAttribute('aria-label', 'Close the replay player');
		b.setAttribute('data-overlay-close', '');
		Object.assign(b.style, {
			position: 'fixed',
			top: '12px',
			right: '12px',
			width: '40px',
			height: '40px',
			margin: '0',
			padding: '0',
			border: '1px solid rgba(255, 255, 255, 0.25)',
			borderRadius: '50%',
			background: 'rgba(16, 16, 24, 0.85)',
			color: '#fff',
			font: '24px/38px system-ui, sans-serif',
			textAlign: 'center',
			cursor: 'pointer',
			zIndex: String(this.zIndex + 1),
		});
		b.addEventListener('click', () => this.destroy());
		(this.parent || document.body).appendChild(b);
		this.hostClose = b;
	}

	removeHostClose() {
		clearTimeout(this.hostCloseTimer);
		if (this.hostClose) this.hostClose.remove();
		this.hostClose = null;
	}

	open(target, {time = 0, mode = null} = {}) {
		// a close still on its way (its timer, the player's `closed`) must not hide this open
		clearTimeout(this.closeTimer);
		this.closing = false;
		if (typeof target !== 'object' || target === null) target = {scoreId: target};
		target = {...target, time: target.time || time};
		if (mode !== 'collapsed' && mode !== 'expanded') mode = null;
		const shownMode = this.iframe && this.layout && this.layout.mode !== 'closed' && this.mode !== 'closed' ? this.layout.mode : null;
		if (!this.iframe) {
			this.create(target, mode);
		} else {
			this.iframe.style.display = '';
			this.post({type: 'open', ...openFields(target), mode: mode || undefined});
		}
		// until the player's layout says
		this.mode = mode || shownMode || 'expanded';
		// the keyboard goes to the player while it is whole: now, or once its layout says so
		this.focusOnExpand = false;
		if (mode === 'expanded' || (!mode && shownMode === 'expanded')) this.iframe.focus();
		else if (!mode && !shownMode) this.focusOnExpand = true;
	}

	collapse() {
		this.focusOnExpand = false;
		// the page shows again before the player shrinks
		this.showPage();
		this.post({type: 'collapse'});
	}

	expand() {
		this.post({type: 'expand'});
		if (this.iframe) this.iframe.focus();
	}

	toggle() {
		if (this.mode === 'collapsed') this.expand();
		else this.collapse();
	}

	// The player pauses and hides; the iframe stays for the next open.
	close() {
		if (!this.iframe) return;
		this.showPage();
		this.post({type: 'close'});
		this.closing = true;
		clearTimeout(this.closeTimer);
		// hidden anyway when the player does not answer
		this.closeTimer = setTimeout(() => this.hide(), 1500);
	}

	hide() {
		clearTimeout(this.closeTimer);
		this.closing = false;
		this.removeHostClose();
		this.showPage();
		this.mode = 'closed';
		if (this.iframe) this.iframe.style.display = 'none';
		this.applyGlass([]);
	}

	destroy() {
		window.removeEventListener('message', this.onMessage);
		clearTimeout(this.readyTimer);
		clearTimeout(this.closeTimer);
		this.removeHostClose();
		this.showPage();
		if (this.iframe) this.iframe.remove();
		if (this.glassBox) this.glassBox.remove();
		this.iframe = null;
		this.glassBox = null;
		this.glass.clear();
		this.queue = [];
		this.mode = 'closed';
		this.emit('destroyed', {});
	}

	post(message, force = false) {
		if (!this.iframe || !this.iframe.contentWindow) return;
		const m = {protocol: PROTOCOL, version: VERSION, ...message};
		if (!this.ready && !force) {
			this.queue.push(m);
			return;
		}
		this.iframe.contentWindow.postMessage(m, this.playerOrigin);
	}

	receive(e) {
		if (!this.iframe || e.source !== this.iframe.contentWindow || e.origin !== this.playerOrigin || !ALLOWED_ORIGIN.test(e.origin)) return;
		const m = e.data;
		if (!m || m.protocol !== PROTOCOL || m.version !== VERSION || typeof m.type !== 'string') return;
		switch (m.type) {
			case 'ready':
				if (!this.ready) {
					this.ready = true;
					clearTimeout(this.readyTimer);
					this.removeHostClose();
					const queued = this.queue.splice(0);
					queued.forEach(q => this.iframe.contentWindow.postMessage(q, this.playerOrigin));
				}
				this.post({type: 'host', capabilities: HOST_CAPABILITIES});
				break;
			case 'layout':
				this.applyLayout(m);
				break;
			case 'score':
				this.score = m;
				break;
			case 'navigate':
				if (this.emit('navigate', m, true) && typeof m.url === 'string' && /^https:\/\//.test(m.url)) window.location.assign(m.url);
				return;
			case 'closeRequest':
				if (this.emit('closerequest', m, true)) this.close();
				return;
			case 'closed':
				if (this.closing) this.hide();
				break;
		}
		this.emit(m.type, m);
	}

	applyLayout(m) {
		this.layout = m;
		if (m.mode !== 'closed') this.mode = m.mode;
		const f = this.iframe;
		if (!f || !Array.isArray(m.regions)) return;
		const vw = m.viewport && m.viewport.w;
		const vh = m.viewport && m.viewport.h;
		const whole = m.regions.length === 1 && m.regions[0].x <= 0 && m.regions[0].y <= 0 && m.regions[0].w >= vw && m.regions[0].h >= vh;
		f.style.clipPath = whole ? 'none' : regionsPath(m.regions);
		this.applyGlass(m.mode === 'closed' ? [] : m.regions);
		this.wholeLayout = whole && m.mode === 'expanded';
		if (this.wholeLayout) this.schedulePageHide();
		else this.showPage();
		// an open() that left the mode to the player: the keyboard goes to it once it shows expanded
		if (this.focusOnExpand && m.mode !== 'closed') {
			this.focusOnExpand = false;
			if (m.mode === 'expanded') f.focus();
		}
	}

	// visibility: hidden !important on every other child of document.body
	schedulePageHide() {
		if (this.hiddenPage || this.pageHideTimer) return;
		this.pageHideTimer = setTimeout(() => {
			this.pageHideTimer = null;
			if (!this.iframe || !this.wholeLayout || this.iframe.style.display === 'none') return;
			this.hiddenPage = [];
			for (const el of document.body.children) {
				if (el.contains(this.iframe) || el === this.glassBox || el === this.hostClose) continue;
				this.hiddenPage.push([el, el.style.getPropertyValue('visibility'), el.style.getPropertyPriority('visibility')]);
				el.style.setProperty('visibility', 'hidden', 'important');
			}
		}, PAGE_HIDE_DELAY);
	}

	// Restores each element's own inline visibility.
	showPage() {
		clearTimeout(this.pageHideTimer);
		this.pageHideTimer = null;
		const hidden = this.hiddenPage;
		this.hiddenPage = null;
		if (!hidden) return;
		for (const [el, value, priority] of hidden) {
			if (value) el.style.setProperty('visibility', value, priority);
			else el.style.removeProperty('visibility');
		}
	}

	// One backdrop-filter element per region asking for glass ({glass: {blur, saturate, opacity?, box?}}). While a panel
	// enters or leaves the player sends the glass's opacity and box every frame; a new one without an opacity (an older
	// player) fades in.
	applyGlass(regions) {
		const box = this.glassBox;
		if (!box) return;
		const want = new Map();
		regions.forEach((r, i) => {
			if (r && r.glass && typeof r.glass === 'object') want.set(String(r.id != null ? r.id : i), r);
		});
		for (const [id, el] of this.glass) {
			if (want.has(id)) continue;
			el.remove();
			this.glass.delete(id);
		}
		for (const [id, r] of want) {
			let el = this.glass.get(id);
			const opacity = typeof r.glass.opacity === 'number' ? num(r.glass.opacity, 0, 1, 1) : null;
			const b = r.glass.box && typeof r.glass.box === 'object' ? r.glass.box : r;
			if (!el) {
				el = document.createElement('div');
				el.style.position = 'absolute';
				box.appendChild(el);
				this.glass.set(id, el);
				if (opacity === null && el.animate && !reducedMotion()) el.animate([{opacity: 0}, {opacity: 1}], {duration: 200, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)'});
			}
			const filter = `blur(${num(r.glass.blur, 0, 100, 0)}px) saturate(${num(r.glass.saturate, 0, 10, 1)})`;
			el.style.left = num(b.x, -1e5, 1e5, 0) + 'px';
			el.style.top = num(b.y, -1e5, 1e5, 0) + 'px';
			el.style.width = num(b.w, 0, 1e5, 0) + 'px';
			el.style.height = num(b.h, 0, 1e5, 0) + 'px';
			el.style.borderRadius = num(r.r, 0, 1e4, 0) + 'px';
			el.style.opacity = opacity === null ? '' : String(opacity);
			el.style.setProperty('backdrop-filter', filter);
			el.style.setProperty('-webkit-backdrop-filter', filter);
		}
	}

	// true when not prevented
	emit(type, detail, cancelable = false) {
		return this.dispatchEvent(new CustomEvent(type.toLowerCase(), {detail, cancelable}));
	}
}
