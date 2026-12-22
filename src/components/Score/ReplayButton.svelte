<script>
	import Button from '../Common/Button.svelte';
	import {beatLeaderPlayerUrl, openReplay} from '../../utils/replay-overlay';
	import {getNotificationsContext} from 'svelte-notifications';
	import {configStore} from '../../stores/config';

	export let score;

	function webPlayerLink(score, webPlayer) {
		if (score.replay?.length) {
			if (webPlayer == 'arcviewer') {
				return `https://allpoland.github.io/ArcViewer/?replayURL=${score.replay}`;
			} else if (webPlayer == 'chroviewer') {
				return `https://chroviewer.com/?replayUrl=${score.replay}`
			} else {
				return `${beatLeaderPlayerUrl(webPlayer)}?link=${score.replay}`;
			}
		} else if (score.id) {
			if (webPlayer == 'arcviewer') {
				return `https://allpoland.github.io/ArcViewer/?scoreID=${score.id}`;
			} else if (webPlayer == 'chroviewer') {
				return `https://chroviewer.com/?scoreIdBL=${score.id}`;
			} else {
				return `${beatLeaderPlayerUrl(webPlayer)}?scoreId=${score.id}`;
			}
		}
		return null;
	}

	$: replayUrl = webPlayerLink(score, $configStore.preferences.webPlayer);

	const {addNotification} = getNotificationsContext();
</script>

{#if replayUrl}
	<Button iconFa="fas fa-solid fa-play" title="Watch Replay" animated={true} noMargin={true} url={replayUrl} urltarget="_blank" on:click={() => openReplay(replayUrl, {addNotification})} />
{/if}
