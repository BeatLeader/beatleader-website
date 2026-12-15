import {reeApi} from './reesabers';

const MODERATOR_ROLES = ['admin', 'reesabersmod'];

const roleList = role => (role ?? '').split(',').filter(Boolean);
export const isModeratorRole = role => roleList(role).some(r => MODERATOR_ROLES.includes(r));

export const TARGET_PRESET = 1;

export const RESTRICTION_POST_PRESETS = 1;
export const RESTRICTION_COMMENT = 2;

export const reportStatusNames = ['Open', 'Resolved', 'Dismissed'];

export const logActionNames = {
	1: 'Restricted',
	2: 'Lifted a restriction',
	3: 'Resolved reports',
	4: 'Dismissed reports',
	5: 'Made moderator',
	6: 'Removed moderator',
	7: 'Added an emote',
	8: 'Renamed an emote',
	9: 'Deleted an emote',
	10: 'Imported emotes',
};

export const restrictionDurations = [
	{label: '1 day', value: 60 * 60 * 24},
	{label: '1 week', value: 60 * 60 * 24 * 7},
	{label: '30 days', value: 60 * 60 * 24 * 30},
	{label: '1 year', value: 60 * 60 * 24 * 365},
	{label: 'Permanent', value: 0},
];

let infoRequest = null;
export function loadModerationInfo(force = false) {
	if (force || !infoRequest) {
		infoRequest = reeApi('GET', 'moderation/info').catch(e => {
			infoRequest = null;
			throw e;
		});
	}
	return infoRequest;
}

export const restrictionName = (info, type) => info?.restrictionTypes?.find(t => t.type === type)?.name ?? `Restriction ${type}`;
export const areaName = (info, area) => info?.areas?.find(a => a.area === area)?.name ?? `Area ${area}`;

export const myRestriction = (info, type) => info?.myRestrictions?.find(r => r.type === type) ?? null;

export function describeRestriction(restriction) {
	if (!restriction) return '';
	const until = restriction.expiresAt ? ` until ${new Date(restriction.expiresAt * 1000).toLocaleString()}` : '';
	return `${until}${restriction.reason ? `: ${restriction.reason}` : ''}`;
}

function playerIdFromInput(value) {
	const trimmed = (value ?? '').trim();
	const match = trimmed.match(/\/u\/([^/?#]+)/);
	return match ? decodeURIComponent(match[1]) : trimmed;
}

export async function findPlayer(value) {
	const id = playerIdFromInput(value);
	if (!id) return null;
	try {
		const player = await reeApi('GET', `player/${encodeURIComponent(id)}?stats=false`);
		return player ? {id: player.id, name: player.name, avatar: player.avatar, country: player.country} : null;
	} catch (e) {
		if (e.status === 404) return null;
		throw e;
	}
}
