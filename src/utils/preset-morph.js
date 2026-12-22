import {readonly, writable} from 'svelte/store';
import {navigate} from 'svelte-routing';
import {reeApi, presetGalleryItems} from './reesabers';
import {delay} from './promise';
import {MINUTE, SECOND} from './date';
import {isViewTransitionAvailable, morph, waitForElement} from './view-transition';

const PREFETCH_TTL = 10 * SECOND;
const LIST_TTL = 10 * MINUTE;
const DATA_WAIT = 1500;
const IMAGE_WAIT = 350;

const target = writable(null);
export const morphTarget = readonly(target);

let pending = null;
let lastList = null;
let returnList = null;
let openToken = 0;

const loadPage = () => import('../pages/PresetPage.svelte');
const loadList = () => import('../pages/PresetsPortal.svelte');
const decoded = image => image?.decode().catch(() => {});

function requestPreset(id) {
	if (pending?.id !== id || Date.now() - pending.at > PREFETCH_TTL) {
		const request = reeApi('GET', `reepreset/${id}`);
		request.catch(() => pending?.request === request && (pending = null));
		pending = {id, request, at: Date.now()};
		loadPage().catch(() => {});
	}
	return pending.request;
}

export function prefetchPresetPage(id) {
	if (isViewTransitionAvailable()) requestPreset(id);
}

export function takePresetRequest(id) {
	const fresh = pending && String(pending.id) === String(id) && Date.now() - pending.at <= PREFETCH_TTL;
	const request = fresh ? pending.request : null;
	pending = null;
	return request;
}

export const keepPresetsList = (query, presets, totalItems) => (lastList = {query, presets, totalItems, at: Date.now()});

export function takeReturnedList(query) {
	const list = returnList?.query === query ? returnList : null;
	returnList = null;
	return list;
}

function revealCard(card) {
	const rect = card?.getBoundingClientRect();
	if (rect && (rect.top < 0 || rect.bottom > innerHeight)) card.scrollIntoView({block: 'center', behavior: 'instant'});
}

async function runMorph(id, update) {
	target.set(id);
	await morph('preset-morph', update).finished.catch(() => {});
	target.set(null);
}

export async function openPresetPage(id, url) {
	if (!isViewTransitionAvailable()) return navigate(url);

	const token = ++openToken;
	const from = location.href;
	const preset = await Promise.race([
		Promise.all([requestPreset(id), loadPage()]).then(
			([data]) => data,
			() => null
		),
		delay(DATA_WAIT),
	]);
	const media = preset && presetGalleryItems(preset)[0];
	if (media?.type === 0) await Promise.race([decoded(Object.assign(new Image(), {src: media.link})), delay(IMAGE_WAIT)]);
	if (token !== openToken || location.href !== from) return;
	if (!preset) return navigate(url);

	await runMorph(id, async () => {
		navigate(url);
		await waitForElement('.preset-page .gallery-main');
		await Promise.race([decoded(document.querySelector('.preset-page .gallery-main img')), delay(150)]);
	});
}

export async function closePresetPage(preset, url) {
	const listed = lastList && Date.now() - lastList.at < LIST_TTL && lastList.presets.some(p => p.id === preset?.id);
	if (!listed || !isViewTransitionAvailable()) return navigate(url);

	const from = location.href;
	await loadList().catch(() => {});
	if (location.href !== from) return;

	returnList = {...lastList, presets: lastList.presets.map(p => (p.id === preset.id ? {...p, ...preset} : p))};
	await runMorph(preset.id, async () => {
		navigate(url);
		await waitForElement('.preset-card.morphing');
		revealCard(document.querySelector('.preset-card.morphing'));
	});
}
