import {writable} from 'svelte/store';
import {reeApi} from './reesabers';

const STAFF_ROLES = ['admin', 'reesabersmod', 'anticheatmod', 'websitemod', 'securitymod', 'moderationhead', 'rankoperatorteam'];
const MODERATOR_ROLES = ['admin', 'reesabersmod'];
const RANKING_TEAM_ROLES = ['rankedteam', 'juniorrankedteam', 'qualityteam', 'rankoperatorteam'];

const roleList = role => (role ?? '').split(',').filter(Boolean);
export const isModeratorRole = role => roleList(role).some(r => MODERATOR_ROLES.includes(r));
export const isStaffRole = role => roleList(role).some(r => STAFF_ROLES.includes(r));
export const isRankingTeamRole = role => roleList(role).some(r => RANKING_TEAM_ROLES.includes(r));

export const AREA_PRESETS = 1;
export const AREA_SCORES = 2;
export const AREA_PROFILES = 3;
export const AREA_MAPS = 4;
export const AREA_CLANS = 5;
export const AREA_PLAYLISTS = 6;
export const AREA_SECURITY = 7;

export const TARGET_PRESET = 1;
export const TARGET_SCORE = 3;
export const TARGET_PLAYER = 4;
export const TARGET_LEADERBOARD = 5;
export const TARGET_CLAN = 6;
export const TARGET_PLAYLIST = 7;

export const PERMISSION_SCORE_DELETIONS = 'ScoreDeletions';
export const PERMISSION_FAILED_SCORES = 'FailedScores';
export const PERMISSION_PROFILE_FLAGS = 'ProfileFlags';
export const PERMISSION_ALIAS_REQUESTS = 'AliasRequests';
export const PERMISSION_COUNTRY_REQUESTS = 'CountryRequests';
export const PERMISSION_PROFILE_REVIEWS = 'ProfileReviews';
export const PERMISSION_PASSWORD_RESETS = 'PasswordResets';
export const PERMISSION_NAME_HISTORY_REMOVALS = 'NameHistoryRemovals';
export const PERMISSION_BANS = 'Bans';
export const PERMISSION_MIGRATE_SCORES = 'MigrateScores';

export const permissionNames = {
	[PERMISSION_SCORE_DELETIONS]: 'Score deletions',
	[PERMISSION_FAILED_SCORES]: 'Failed scores',
	[PERMISSION_PROFILE_FLAGS]: 'Profile flags',
	[PERMISSION_ALIAS_REQUESTS]: 'Alias requests',
	[PERMISSION_COUNTRY_REQUESTS]: 'Country requests',
	[PERMISSION_PROFILE_REVIEWS]: 'Profile reviews',
	[PERMISSION_PASSWORD_RESETS]: 'Password resets',
	[PERMISSION_NAME_HISTORY_REMOVALS]: 'Name history removals',
	[PERMISSION_BANS]: 'Player bans',
	[PERMISSION_MIGRATE_SCORES]: 'Moving scores between map versions',
};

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
	11: 'Approved a country change',
	12: 'Declined a country change',
	13: 'Put a country back',
	14: 'Kept a country change',
	15: 'Edited a profile',
	16: 'Edited a clan',
	17: 'Kicked from a clan',
	18: 'Edited a playlist',
	19: 'Unpublished a playlist',
	20: 'Marked a cover explicit',
	21: 'Unmarked an explicit cover',
	22: 'Marked for deletion',
	23: 'Took out of the deletion queue',
	24: 'Deleted scores',
	25: 'Restored a score',
	26: 'Failed score: false positive',
	27: 'Removed a failed score',
	28: 'Retried a failed score',
	29: 'Dismissed a profile flag',
	30: 'Reopened a profile flag',
	31: 'Approved an alias',
	32: 'Declined an alias',
	33: 'Approved a password reset',
	34: 'Declined a password reset',
	35: 'Removed a name from history',
	36: 'Declined a name history removal',
	37: 'Banned a player',
	38: 'Unbanned a player',
	39: 'Deleted a clan',
	40: 'Restored a clan',
	41: 'Moved scores to another map version',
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

export const moderationInfo = writable(null);
let infoRole = null;
export function loadModerationPermissions(role) {
	if (role === infoRole) return;
	infoRole = role;
	if (!isStaffRole(role)) return moderationInfo.set(null);

	loadModerationInfo(true)
		.then(info => moderationInfo.set(info ?? null))
		.catch(() => moderationInfo.set(null));
}

export const hasPermission = (info, permission) => !!info?.admin || !!info?.myPermissions?.includes(permission);
export const moderatesArea = (info, area) => !!info?.admin || !!info?.myAreas?.includes(area);

export const canUseAntiCheat = info =>
	[PERMISSION_SCORE_DELETIONS, PERMISSION_FAILED_SCORES, PERMISSION_PROFILE_FLAGS].some(p => hasPermission(info, p));

export const canMarkScores = info => hasPermission(info, PERMISSION_SCORE_DELETIONS) || moderatesArea(info, AREA_SCORES);
export const scoreDeletionsUrl = info =>
	info?.admin ? '/admin/scoreDeletions' : hasPermission(info, PERMISSION_SCORE_DELETIONS) ? '/anticheat/scoredeletions' : null;

export const canMigrateScores = (role, info) => isRankingTeamRole(role) || hasPermission(info, PERMISSION_MIGRATE_SCORES);

const rolesAreas = (info, role) => (info?.roles ?? []).filter(r => roleList(role).includes(r.role)).flatMap(r => r.areas ?? []);

export function canEditAs(info, myId, targetRole, targetId, area) {
	if (!info || !myId) return false;
	if (info.admin) return true;
	if (!info.myAreas?.includes(area) || targetId === myId || roleList(targetRole).includes('admin')) return false;
	return !rolesAreas(info, targetRole).includes(area);
}

export const isModerationStaff = (info, role) =>
	roleList(role).some(r => r === 'admin' || r === 'moderationhead') || (info?.roles ?? []).some(r => roleList(role).includes(r.role));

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
