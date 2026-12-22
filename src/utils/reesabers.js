import {derived, get, writable} from 'svelte/store';
import {BL_API_URL} from '../network/queues/beatleader/api-queue';

export const presetParts = [
	{bit: 1 << 0, key: 'sabers', label: 'Sabers', iconFa: 'fas fa-wand-magic-sparkles'},
	{bit: 1 << 1, key: 'notes', label: 'Notes', iconFa: 'fas fa-cube'},
	{bit: 1 << 2, key: 'bombs', label: 'Bombs', iconFa: 'fas fa-bomb'},
	{bit: 1 << 3, key: 'controllers', label: 'Controllers', iconFa: 'fas fa-gamepad'},
	{bit: 1 << 4, key: 'menu', label: 'Menu', iconFa: 'fas fa-arrow-pointer'},
	{bit: 1 << 5, key: 'platform', label: 'Platform', iconFa: 'fas fa-mountain-sun'},
	{bit: 1 << 6, key: 'headset', label: 'Headset', iconFa: 'fas fa-vr-cardboard'},
];

export const presetTags = [
	{bit: 1 << 0, key: 'minimal', label: 'Minimal', iconFa: 'fas fa-feather'},
	{bit: 1 << 1, key: 'forvideos', label: 'For videos', iconFa: 'fas fa-video'},
	{bit: 1 << 2, key: 'gpuheavy', label: 'GPU heavy', iconFa: 'fas fa-fire-flame-curved'},
	{bit: 1 << 3, key: 'recreation', label: 'Recreation', iconFa: 'fas fa-clone'},
	{bit: 1 << 4, key: 'scenery', label: 'Scenery', iconFa: 'fas fa-mountain'},
	{bit: 1 << 5, key: 'modifieddefault', label: 'Modified default', iconFa: 'fas fa-sliders'},
];

export const rootTypeNames = [
	'Saber',
	'Controller',
	'Platform',
	'Headset',
	'Menu pointer',
	'Menu laser',
	'Menu cursor',
	'Note body',
	'Note arrow',
	'Note dot',
	'Chain head',
	'Chain link',
	'Bomb',
	'Chain tail',
];

export const presetEmotes = writable([]);

let emotesRequest = null;

export function loadPresetEmotes() {
	emotesRequest ??= reeApi('GET', 'reepresets/emotes')
		.then(emotes => presetEmotes.set(emotes ?? []))
		.catch(() => (emotesRequest = null));
	return emotesRequest;
}

export const customEmotes = writable([], () => {
	loadCustomEmotes().catch(() => {});
});

export const customEmotesByName = derived(customEmotes, emotes => new Map(emotes.map(emote => [emote.name.toLowerCase(), emote])));

let customEmotesRequest = null;

export function loadCustomEmotes(force = false) {
	if (force) customEmotesRequest = null;
	customEmotesRequest ??= reeApi('GET', 'reepresets/customemotes')
		.then(emotes => customEmotes.set(emotes ?? []))
		.catch(e => {
			customEmotesRequest = null;
			throw e;
		});
	return customEmotesRequest;
}

export function filterEmotes(emotes, query, limit = Infinity) {
	const q = query.trim().toLowerCase().replace(/:/g, '');
	if (!q) return emotes.slice(0, limit);
	return emotes
		.map(emote => ({emote, at: emote.name.toLowerCase().indexOf(q)}))
		.filter(item => item.at >= 0)
		.sort(
			(a, b) => (b.at === 0) - (a.at === 0) || a.emote.name.length - b.emote.name.length || a.emote.name.localeCompare(b.emote.name)
		)
		.slice(0, limit)
		.map(item => item.emote);
}

export async function searchPlayers(term, count) {
	const response = await fetch(`${BL_API_URL}players?search=${encodeURIComponent(term)}&count=${count}`).then(r => r.json());
	return response?.data ?? [];
}

export const mentionedPlayers = writable(new Map());

const MENTION_BATCH = 50;
const mentionsAsked = new Set();
let mentionQueue = [];
let mentionTimer = null;

export function resolveMentions(ids) {
	for (const id of ids) {
		if (mentionsAsked.has(id)) continue;
		mentionsAsked.add(id);
		mentionQueue.push(id);
	}
	if (mentionQueue.length && !mentionTimer) mentionTimer = setTimeout(fetchMentions, 20);
}

async function fetchMentions() {
	mentionTimer = null;
	const queue = mentionQueue;
	mentionQueue = [];
	const batches = [];
	for (let i = 0; i < queue.length; i += MENTION_BATCH) batches.push(queue.slice(i, i + MENTION_BATCH));
	const results = await Promise.all(
		batches.map(ids =>
			reeApi('GET', `reepresets/players?ids=${ids.join(',')}`).then(
				players => ({ids, found: new Map((players ?? []).map(player => [player.id, player]))}),
				() => {
					ids.forEach(id => mentionsAsked.delete(id));
					return null;
				}
			)
		)
	);
	const resolved = results.filter(Boolean);
	if (!resolved.length) return;
	mentionedPlayers.update(map => {
		const next = new Map(map);
		for (const {ids, found} of resolved) ids.forEach(id => next.set(id, found.get(id) ?? null));
		return next;
	});
}

export function rememberMentionedPlayer(player) {
	mentionsAsked.add(player.id);
	if (!get(mentionedPlayers).get(player.id)) mentionedPlayers.update(map => new Map(map).set(player.id, player));
}

export const commentAnchor = commentId => `comment-${commentId}`;
export const commentLink = (presetId, commentId) => `/reepreset/${presetId}#${commentAnchor(commentId)}`;
export const linkedCommentId = () => Number(location.hash.match(/^#comment-(\d+)$/)?.[1]) || null;

export const MAX_COMMENT_IMAGES = 4;

const ROOT_TYPE_PARTS = [0, 3, 5, 6, 4, 4, 4, 1, 1, 1, 1, 1, 2, 1];
export const partOfRootType = rootType => presetParts[ROOT_TYPE_PARTS[rootType] ?? 0];

export const PRESET_LIMITS = {
	files: 10,
	media: 10,
	fileSize: 32 * 1024 * 1024,
	imageSize: 10 * 1024 * 1024,
	videoSize: 50 * 1024 * 1024,
	requestSize: 95 * 1024 * 1024,
};

export const flagsToList = (value, list) => list.filter(item => (value & item.bit) !== 0);

export const isVideoLink = link => /\.(mp4|webm|mov)(\?|#|$)/i.test(link ?? '');

export const formatFileSize = bytes => {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
	return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};

export const PRESET_VISIBILITY = {public: 0, link: 1, private: 2};
export const presetVisibilities = [
	{value: 0, icon: 'fas fa-globe', label: 'Public', text: 'Listed on the portal and your profile, anyone can open it.'},
	{
		value: 1,
		icon: 'fas fa-link',
		label: 'Anyone with the link',
		text: "Opens for whoever you send the link to, but isn't listed anywhere.",
	},
	{value: 2, icon: 'fas fa-lock', label: 'Private', text: 'Only you and the players you share it with can open it.'},
];

export const COLLABORATION = {pending: 0, accepted: 1};

export const presetAuthors = preset =>
	[preset.owner, ...(preset.collaborators ?? []).filter(c => !c.pending).map(c => c.player)].filter(Boolean);

export const joinNames = names => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`);

export function presetGalleryItems(preset) {
	const items = [...(preset.media ?? [])];
	if (preset.previewLink) {
		const preview = {
			id: 'preview',
			type: 0,
			preview: true,
			link: preset.previewHd ?? preset.previewStill ?? preset.previewLink,
			fallback: preset.previewHd ? preset.previewStill : null,
			thumb: preset.previewStill ?? preset.previewLink,
		};
		items.splice(preset.coverLink && items.length ? 1 : 0, 0, preview);
	}
	if (preset.previewSwing) {
		items.push({
			id: 'swing',
			type: 0,
			swing: true,
			link: preset.previewSwing,
			thumb: preset.previewSwingPoster ?? preset.previewSwing,
		});
	}
	return items;
}

const presetKeys = new Map();
export const setPresetKey = (presetId, key) => (key ? presetKeys.set(Number(presetId), key) : presetKeys.delete(Number(presetId)));
export const getPresetKey = presetId => presetKeys.get(Number(presetId)) ?? null;

function withPresetKey(url) {
	const match = url.match(/^reepreset\/(\d+)(?=[/?]|$)/);
	const key = match && presetKeys.get(Number(match[1]));
	return key ? `${url}${url.includes('?') ? '&' : '?'}key=${encodeURIComponent(key)}` : url;
}

export const presetPageUrl = (presetId, key = null) => `${location.origin}/reepreset/${presetId}${key ? `?key=${key}` : ''}`;

const PRESETS_LIST_KEY = 'reepresets-list';

export function rememberPresetsList(url) {
	try {
		sessionStorage.setItem(PRESETS_LIST_KEY, url);
	} catch {}
}

export function presetsListUrl() {
	try {
		return sessionStorage.getItem(PRESETS_LIST_KEY) || '/reepresets';
	} catch {
		return '/reepresets';
	}
}

export const presetDownloadUrl = (presetId, fileId) => BL_API_URL + withPresetKey(`reepreset/${presetId}/download?fileId=${fileId}`);

const VIEWER_URL = 'https://reesabers.beatleader.com/';

function editorUrl(presetId, fileId, cdnLink, preview) {
	const fileLink =
		cdnLink ??
		new URL(withPresetKey(`reepreset/${presetId}/file${fileId ? `?fileId=${fileId}` : ''}`), new URL(BL_API_URL, location.href)).href;
	return `${VIEWER_URL}?${preview ? 'preview=true&' : ''}presetId=${presetId}${fileId ? `&fileId=${fileId}` : ''}&link=${encodeURIComponent(fileLink)}`;
}

export const presetViewerUrl = (presetId, fileId, cdnLink = null) => editorUrl(presetId, fileId, cdnLink, true);
export const presetEditorUrl = (presetId, fileId, cdnLink = null) => editorUrl(presetId, fileId, cdnLink, false);

export async function reeApi(method, url, body, raw = false) {
	url = withPresetKey(url);
	const response = await fetch(BL_API_URL + url, {
		method,
		credentials: 'include',
		headers: body !== undefined && !raw ? {'Content-Type': 'application/json'} : undefined,
		body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
	});
	const text = await response.text();
	if (!response.ok) {
		const error = new Error(text || response.statusText);
		error.status = response.status;
		throw error;
	}
	return text ? JSON.parse(text) : null;
}

export function reeUpload(method, url, formData, onProgress = null) {
	return new Promise((resolve, reject) => {
		const xhr = new XMLHttpRequest();
		xhr.open(method, BL_API_URL + withPresetKey(url));
		xhr.withCredentials = true;
		if (onProgress) xhr.upload.onprogress = e => e.lengthComputable && onProgress(e.loaded / e.total);
		xhr.onload = () => {
			if (xhr.status >= 200 && xhr.status < 300) {
				resolve(xhr.responseText ? JSON.parse(xhr.responseText) : null);
			} else {
				const error = new Error(xhr.responseText || xhr.statusText || 'Upload failed');
				error.status = xhr.status;
				reject(error);
			}
		};
		xhr.onerror = () => reject(new Error('Upload failed, check your connection'));
		xhr.send(formData);
	});
}

export const isAdminRole = role => (role ?? '').split(',').includes('admin');
