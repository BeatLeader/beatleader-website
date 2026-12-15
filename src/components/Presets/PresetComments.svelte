<script>
	import {navigate} from 'svelte-routing';
	import {errorText, useNotify} from '../../utils/notify';
	import {linkedCommentId, reeApi, reeUpload} from '../../utils/reesabers';
	import {RESTRICTION_COMMENT} from '../../utils/moderation';
	import Select from '../Settings/Select.svelte';
	import Spinner from '../Common/Spinner.svelte';
	import RestrictDialog from '../Moderation/RestrictDialog.svelte';
	import CommentComposer from './CommentComposer.svelte';
	import PresetComment from './PresetComment.svelte';

	export let presetId;
	export let ownerId;
	export let currentId = null;
	export let canRestrict = false;

	const notify = useNotify();

	const sortOptions = [
		{value: 'best', name: 'Best', icon: 'fa-rocket'},
		{value: 'top', name: 'Top', icon: 'fa-arrow-up'},
		{value: 'new', name: 'New', icon: 'fa-clock'},
		{value: 'old', name: 'Old', icon: 'fa-hourglass-start'},
	];

	let sort = 'best';
	let data = null;
	let loading = true;
	let error = null;
	let draft = '';
	let restricting = null;

	const actions = {
		post: (value, parentId = null) => send('POST', `reepreset/${presetId}/comments`, {value, parentId}, true),
		edit: (commentId, value) => send('PUT', `reepreset/comment/${commentId}`, {value}),
		remove: (commentId, reason = null) =>
			send('DELETE', `reepreset/comment/${commentId}${reason ? `?reason=${encodeURIComponent(reason)}` : ''}`, undefined, true),
		restore: commentId => send('POST', `reepreset/comment/${commentId}/restore`, undefined, true),
		vote: (commentId, value) => send('POST', `reepreset/comment/${commentId}/vote?value=${value}`),
		uploadImage: file => {
			const form = new FormData();
			form.append('file', file);
			return reeUpload('POST', `reepreset/${presetId}/comments/image`, form);
		},
		highlightId: linkedCommentId(),
	};

	$: actions.currentId = currentId;
	$: actions.restrict = canRestrict ? player => (restricting = player) : null;
	$: presetId, sort, load();
	$: tree = buildTree(data?.comments ?? []);
	$: total = data?.comments?.filter(c => !c.deleted && c.value != null).length ?? 0;

	async function load() {
		loading = true;
		try {
			data = await reeApi('GET', `reepreset/${presetId}/comments?sort=${sort}`);
			error = null;
		} catch (e) {
			error = e.message;
		} finally {
			loading = false;
		}
	}

	async function send(method, url, body, reload = false) {
		try {
			const result = await reeApi(method, url, body);
			if (!reload) return result;
			await load();
			return true;
		} catch (e) {
			notify(errorText(e));
			return null;
		}
	}

	function buildTree(comments) {
		const nodes = new Map(comments.map(c => [c.id, {...c, children: []}]));
		const roots = [];
		for (const comment of comments) (nodes.get(comment.parentId)?.children ?? roots).push(nodes.get(comment.id));
		return roots;
	}

	async function onPost(e) {
		try {
			if (await actions.post(e.detail.value)) draft = '';
		} finally {
			e.detail.done();
		}
	}
</script>

<section class="preset-comments">
	<div class="comments-header">
		<h2 class="comments-title">Comments{total ? ` (${total})` : ''}</h2>
		<div class="comments-sort">
			<span>Sort by</span>
			<Select value={sort} options={sortOptions} fontSize="0.8" on:change={e => (sort = e.detail.value)} />
		</div>
	</div>

	{#if data?.locked}
		<div class="comments-locked">
			<i class="fas fa-lock"></i> Comments are locked{data.canComment ? ', only you can still post' : ''}.
		</div>
	{/if}

	{#if data?.canComment}
		<CommentComposer bind:value={draft} uploadImage={actions.uploadImage} on:submit={onPost} />
	{:else if data?.restriction}
		<div class="comments-locked"><i class="fas fa-user-lock"></i> {data.restriction}</div>
	{:else if !currentId && data}
		<div class="comments-login">
			<a href="/signin" on:click|preventDefault={() => navigate('/signin')}>Log in</a> to join the discussion.
		</div>
	{/if}

	{#if loading && !data}
		<div class="comments-empty"><Spinner /></div>
	{:else if error}
		<div class="comments-empty">Failed to load comments: {error}</div>
	{:else if tree.length}
		<div class="comments-list" class:dimmed={loading}>
			{#each tree as comment (comment.id)}
				<PresetComment {comment} {actions} {ownerId} canComment={data.canComment} canVote={!!currentId} />
			{/each}
		</div>
	{:else}
		<div class="comments-empty">No comments yet{data?.canComment ? ', be the first.' : '.'}</div>
	{/if}
</section>

{#if restricting}
	<RestrictDialog
		player={restricting}
		types={[RESTRICTION_COMMENT]}
		on:done={() => (restricting = null)}
		on:cancel={() => (restricting = null)} />
{/if}

<style>
	.preset-comments {
		display: flex;
		flex-direction: column;
		gap: 0.6em;
	}

	.comments-header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.5em;
	}

	.comments-title {
		margin: 0;
		font-size: 1.25em;
		font-weight: 700;
		text-transform: none;
	}

	.comments-sort {
		display: flex;
		align-items: center;
		gap: 0.4em;
		font-size: 0.9em;
	}

	.comments-locked,
	.comments-login {
		padding: 0.5em 0.8em;
		border-radius: 8px;
		background: color-mix(in srgb, var(--textColor, white) 5%, transparent);
		font-size: 0.9em;
	}

	.comments-list {
		transition: opacity 0.2s;
	}

	.comments-list.dimmed {
		opacity: 0.6;
	}

	.comments-empty {
		display: flex;
		justify-content: center;
		padding: 1.5em;
		opacity: 0.7;
	}
</style>
