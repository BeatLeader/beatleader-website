import customProtocolCheck from './custom-protocol-check';
import {CURRENT_URL} from '../network/queues/beatleader/api-queue';

export const APP_PLAYER = 'app';
// its own windows and files say "Beat Saber Replayer"
export const APP_NAME = 'BeatLeader Replayer app';
const APP_LINK = 'beatleader-replays://open';
const APP_PAGE_URL = `${CURRENT_URL}/app`;

const attr = text => String(text).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// Opens a link of one of the BeatLeader players as beatleader-replays://open?<same query>; false for other links. No
// automatic web fallback (a missed blur would open both): when nothing takes it within 3 s, a notice offers both.
export function openReplayInApp(webUrl, playerUrls, addNotification) {
	const base = playerUrls.find(url => webUrl.startsWith(url));
	const query = base ? webUrl.slice(base.length).replace(/^\?/, '') : '';
	if (!query) return false;
	customProtocolCheck(
		`${APP_LINK}?${query}`,
		() =>
			addNotification?.({
				html: `Nothing opened? <a href="${attr(APP_PAGE_URL)}" target="_blank" rel="noopener">Get the ${APP_NAME}</a>, or <a href="${attr(webUrl)}" target="_blank" rel="noopener">watch it in the web Replayer</a>.`,
				position: 'top-right',
				type: 'warning',
				removeAfter: 8000,
			}),
		() => {},
		3000
	);
	return true;
}
