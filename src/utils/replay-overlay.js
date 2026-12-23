// The BeatLeader Replayer opens as one persistent overlay over the site. Its setting value 'beatleader' used to be the
// classic player's, so saved settings moved to it. Testing another copy of the player:
//   localStorage.setItem('replayOverlayPlayer', 'http://127.0.0.1:3020/')
import {navigate} from 'svelte-routing';
import {BL_REPLAYS_URL, BL_REPLAYER_URL} from '../network/queues/beatleader/api-queue';
import {configStore} from '../stores/config';
import {APP_PLAYER, openReplayInApp} from './native-app';
import {ReplayOverlay} from './replay-overlay-host';

export const REPLAYER_PLAYER = 'beatleader';
export const CLASSIC_PLAYER = 'classic';
const LEGACY_REPLAYER_PLAYER = 'replayx';

const replayerSupported = !!globalThis.navigator?.gpu;

export const playerChoice = value => (value === LEGACY_REPLAYER_PLAYER ? REPLAYER_PLAYER : value);
export const usesReplayer = value => replayerSupported && playerChoice(value) === REPLAYER_PLAYER;

function replayerUrl() {
	try {
		return localStorage.getItem('replayOverlayPlayer') || BL_REPLAYER_URL;
	} catch {
		return BL_REPLAYER_URL;
	}
}

export const beatLeaderPlayerUrl = webPlayer => (webPlayer === CLASSIC_PLAYER || !replayerSupported ? BL_REPLAYS_URL : replayerUrl());

export function replayerPreviewLink(songKey, diffName, charName) {
	const p = new URLSearchParams({id: songKey});
	if (diffName) p.set('difficulty', diffName);
	if (charName) p.set('mode', charName);
	return `${replayerUrl()}?${p}`;
}

export const replayerLiveLink = playerId => `${replayerUrl()}?live=${encodeURIComponent(playerId)}`;

let overlay = null;

function createOverlay() {
	const o = new ReplayOverlay({playerUrl: replayerUrl()});
	o.addEventListener('destroyed', () => {
		if (overlay === o) overlay = null;
	});
	o.addEventListener('navigate', e => {
		e.preventDefault();
		let url;
		try {
			url = new URL(e.detail.url);
		} catch {
			return;
		}
		if (url.host === location.host) {
			navigate(url.pathname + url.search + url.hash);
			o.collapse();
		} else if (url.protocol === 'https:') {
			window.open(url.href, '_blank', 'noopener');
		}
	});
	return o;
}

function targetOf(url) {
	let params;
	try {
		params = new URL(url).searchParams;
	} catch {
		return null;
	}
	const get = k => params.get(k) || null;
	const time = parseInt(get('time')) || 0;
	if (get('live')) return {live: get('live')};
	if ((get('id') || get('hash')) && !get('scoreId')) return {preview: {id: get('id'), hash: get('hash'), difficulty: get('difficulty'), mode: get('mode')}, time};
	if (get('scoreId') || get('link') || get('playlist')) return {scoreId: get('scoreId'), link: get('link'), playlist: get('playlist'), time};
	return null;
}

function openReplayOverlay(url) {
	const target = replayerSupported && url.startsWith(replayerUrl()) ? targetOf(url) : null;
	if (!target) return false;
	try {
		overlay ??= createOverlay();
	} catch (e) {
		console.warn(e);
		return false;
	}
	overlay.open(target);
	return true;
}

function openInBackground(url) {
	const a = document.createElement('a');
	a.href = url;
	a.target = '_blank';
	a.dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true, view: window, ctrlKey: true, metaKey: true}));
}

// Every replay and preview button opens its link this way: a background tab on Ctrl / Cmd + click, else the app when
// chosen, the Replayer's overlay, then the preview popup (when given) or a new tab.
export function openReplay(url, {addNotification = null, preview = null, app = true} = {}) {
	if (!url) return;
	if (window.event?.ctrlKey || window.event?.metaKey) return openInBackground(url);
	const {webPlayer, linkOption} = configStore?.get('preferences') ?? {};
	if (app && webPlayer === APP_PLAYER && openReplayInApp(url, [replayerUrl(), BL_REPLAYS_URL], addNotification)) return;
	const newTab = linkOption === 'newtab';
	if (!newTab && openReplayOverlay(url)) return;
	if (preview && !newTab && document.body.clientWidth >= 800) preview(url);
	else window.open(url, '_blank');
}
