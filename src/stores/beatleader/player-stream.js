import {writable} from 'svelte/store';
import {BL_SOCKET_URL} from '../../network/queues/beatleader/api-queue';

// One player's live status from the stream sockets: PascalCase PlayerState messages, and the viewer count as
// {Id, Viewers}. Each pause comes twice (start and resume) with the same AtTime, so events are keyed by type and time.
const STREAM_URL = `${BL_SOCKET_URL}stream/player/listen`;
const RECONNECT_DELAY = 3000;
const MAX_RECONNECT_DELAY = 30000;
const MAX_EVENTS = 50;

const PERMISSIONS = ['private', 'friends', 'public'];
// profile settings send the streaming permissions as numbers or as names
export const streamPermission = value => (typeof value === 'number' ? PERMISSIONS[value] : value?.toLowerCase?.()) ?? 'private';

const initialState = () => ({
	connected: false,
	forbidden: false,
	status: null,
	map: null,
	context: null,
	// the song time of the last message and when it came (performance.now())
	clock: null,
	events: [],
	viewers: null,
});

export default function createPlayerStreamStore() {
	let socket = null;
	let playerId = null;
	let reconnectTimer = null;
	let reconnectDelay = RECONNECT_DELAY;
	let eventId = 0;

	const {subscribe, set, update} = writable(initialState());

	function open() {
		let own;
		try {
			own = socket = new WebSocket(STREAM_URL);
		} catch {
			scheduleReconnect();
			return;
		}
		own.addEventListener('open', () => {
			reconnectDelay = RECONNECT_DELAY;
			own.send(JSON.stringify({action: 'status', playerId}));
			update(s => ({...s, connected: true}));
		});
		own.addEventListener('message', e => {
			try {
				handleMessage(JSON.parse(e.data));
			} catch {}
		});
		own.addEventListener('close', () => {
			if (socket !== own) return;
			socket = null;
			update(s => ({...s, connected: false}));
			scheduleReconnect();
		});
		own.addEventListener('error', () => own.close());
	}

	function handleMessage(msg) {
		if (msg?.type === 'error') {
			if (msg.code === 'forbidden') update(s => ({...s, forbidden: true}));
			return;
		}
		if (Number.isFinite(msg?.Viewers)) update(s => ({...s, viewers: msg.Viewers}));
		if (typeof msg?.Status !== 'string') return;

		update(state => {
			const next = {...state, status: msg.Status};
			const c = msg.Context;

			if (msg.Status === 'offline' || msg.Status === 'online') {
				next.map = null;
				next.context = null;
				next.clock = null;
				next.events = [];
			} else {
				// the map is null when the server could not look it up
				if (msg.Status === 'startedMap') {
					next.map = c?.Map ?? null;
					next.events = [];
				}
				if (c) {
					next.context = {Time: c.Time, Accuracy: c.Accuracy, Pp: c.Pp, Score: c.Score, Combo: c.Combo, Mistakes: c.Mistakes};
					if (Number.isFinite(c.Time)) next.clock = {time: c.Time, at: performance.now()};
				}
			}

			const ev = msg.Event;
			if (ev && Number.isFinite(ev.Event)) {
				const key = `${ev.Event}:${ev.AtTime}`;
				if (!next.events.some(e => e.key === key)) next.events = [...next.events.slice(-(MAX_EVENTS - 1)), {...ev, key, id: ++eventId}];
			}

			return next;
		});
	}

	function scheduleReconnect() {
		clearTimeout(reconnectTimer);
		reconnectTimer = setTimeout(() => {
			reconnectTimer = null;
			if (playerId) open();
		}, reconnectDelay);
		reconnectDelay = Math.min(reconnectDelay * 1.5, MAX_RECONNECT_DELAY);
	}

	function disconnect() {
		clearTimeout(reconnectTimer);
		reconnectTimer = null;
		reconnectDelay = RECONNECT_DELAY;
		playerId = null;
		const s = socket;
		socket = null;
		s?.close();
		set(initialState());
	}

	function connect(pid) {
		disconnect();
		playerId = pid;
		open();
	}

	return {subscribe, connect, disconnect};
}
