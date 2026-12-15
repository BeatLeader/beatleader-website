<script>
	import {onMount} from 'svelte';
	import {navigate} from 'svelte-routing';
	import {commentAnchor} from '../../utils/reesabers';
	import FormattedDate from '../Common/FormattedDate.svelte';
	import Markdown from './Markdown.svelte';
	import CommentComposer from './CommentComposer.svelte';
	import PresetComment from './PresetComment.svelte';

	export let comment;
	export let actions;
	export let ownerId;
	export let canComment = false;
	export let canVote = false;

	const MAX_INDENT_DEPTH = 7;

	let collapsed = false;
	let replying = false;
	let editing = false;
	let confirming = null;
	let reason = '';
	let editValue = '';
	let replyValue = '';
	let element;

	const highlighted = comment.id === actions.highlightId;

	onMount(() => highlighted && element.scrollIntoView({block: 'center', behavior: 'smooth'}));

	$: score = comment.upvotes - comment.downvotes;
	$: interactive = !comment.deleted && !comment.removed;
	$: votable = canVote && interactive && comment.player?.id !== actions.currentId;
	$: replyCount = countReplies(comment);

	function countReplies(node) {
		return node.children.reduce((sum, child) => sum + 1 + countReplies(child), 0);
	}

	async function vote(value) {
		if (!votable) return;
		const result = await actions.vote(comment.id, comment.myVote === value ? 0 : value);
		if (result) comment = {...comment, upvotes: result.upvotes, downvotes: result.downvotes, myVote: result.myVote};
	}

	async function onReply(e) {
		try {
			if (await actions.post(e.detail.value, comment.id)) {
				replyValue = '';
				replying = false;
			}
		} finally {
			e.detail.done();
		}
	}

	async function onEdit(e) {
		try {
			const result = await actions.edit(comment.id, e.detail.value);
			if (result) {
				comment = {...comment, value: result.value, editTimeset: result.editTimeset};
				editing = false;
			}
		} finally {
			e.detail.done();
		}
	}

	async function confirm() {
		const removeReason = confirming === 'remove' ? reason.trim() : null;
		confirming = null;
		await actions.remove(comment.id, removeReason);
		reason = '';
	}

	function startEdit() {
		editValue = comment.value;
		editing = true;
	}
</script>

<div class="comment" class:collapsed class:highlighted id={commentAnchor(comment.id)} bind:this={element}>
	<button
		class="comment-rail"
		title={collapsed ? 'Expand' : 'Collapse'}
		aria-label={collapsed ? 'Expand thread' : 'Collapse thread'}
		on:click={() => (collapsed = !collapsed)}></button>
	<div class="comment-main">
		<div class="comment-header">
			{#if comment.player}
				{#if comment.player.avatar}<img class="comment-avatar" src={comment.player.avatar} alt="" loading="lazy" />{/if}
				<a class="comment-author" href="/u/{comment.player.id}" on:click|preventDefault={() => navigate(`/u/${comment.player.id}`)}
					>{comment.player.name}</a>
				{#if comment.player.id === ownerId}<span class="comment-op" title="Preset author">OP</span>{/if}
			{:else}
				<span class="comment-author deleted">[deleted]</span>
			{/if}
			<span class="comment-time"><FormattedDate date={comment.timeset} /></span>
			{#if comment.editTimeset}<span class="comment-edited" title="Edited">(edited)</span>{/if}
			{#if collapsed}
				<button class="comment-expand" on:click={() => (collapsed = false)}>
					{score} points{replyCount ? ` · ${replyCount} ${replyCount === 1 ? 'reply' : 'replies'}` : ''}
				</button>
			{/if}
		</div>

		{#if !collapsed}
			<div class="comment-body" class:hidden-text={comment.deleted || comment.value == null}>
				{#if comment.deleted}
					<em>[deleted]</em>
				{:else if comment.value == null}
					<em>[removed]</em>
				{:else if editing}
					<CommentComposer
						bind:value={editValue}
						uploadImage={actions.uploadImage}
						submitLabel="Save"
						cancellable
						autofocus
						on:submit={onEdit}
						on:cancel={() => (editing = false)} />
				{:else}
					{#if comment.removed}
						<div class="comment-removed-note"><i class="fas fa-eye-slash"></i> Removed, only moderators see this</div>
					{/if}
					<Markdown text={comment.value} />
				{/if}
			</div>

			<div class="comment-actions">
				<span class="comment-votes" class:upvoted={comment.myVote === 1} class:downvoted={comment.myVote === -1}>
					<button class="vote up" title="Upvote" aria-label="Upvote" disabled={!votable} on:click={() => vote(1)}
						><i class="fas fa-arrow-up"></i></button>
					<span class="vote-score">{score}</span>
					<button class="vote down" title="Downvote" aria-label="Downvote" disabled={!votable} on:click={() => vote(-1)}
						><i class="fas fa-arrow-down"></i></button>
				</span>
				{#if canComment && interactive}
					<button class="comment-action" on:click={() => (replying = !replying)}><i class="fas fa-reply"></i> Reply</button>
				{/if}
				{#if comment.canEdit && !editing}
					<button class="comment-action" on:click={startEdit}><i class="fas fa-pen"></i> Edit</button>
				{/if}
				{#if comment.canDelete}
					<button class="comment-action" on:click={() => (confirming = 'delete')}><i class="fas fa-trash"></i> Delete</button>
				{:else if comment.canModerate && comment.removed}
					<button class="comment-action" on:click={() => actions.restore(comment.id)}
						><i class="fas fa-rotate-left"></i> Restore</button>
				{:else if comment.canModerate}
					<button class="comment-action" on:click={() => (confirming = 'remove')}><i class="fas fa-ban"></i> Remove</button>
				{/if}
				{#if actions.restrict && comment.player && comment.player.id !== actions.currentId}
					<button
						class="comment-action"
						title="Stop this player from commenting"
						on:click={() => actions.restrict(comment.player)}><i class="fas fa-user-lock"></i> Restrict</button>
				{/if}
			</div>

			{#if confirming}
				<div class="comment-confirm">
					{#if confirming === 'remove'}
						<input type="text" placeholder="Reason (optional, for the moderation log)" maxlength="500" bind:value={reason} />
					{:else}
						<span>Delete this comment?</span>
					{/if}
					<button class="comment-action danger" on:click={confirm}>{confirming === 'remove' ? 'Remove' : 'Delete'}</button>
					<button class="comment-action" on:click={() => (confirming = null)}>Cancel</button>
				</div>
			{/if}

			{#if replying}
				<div class="comment-reply">
					<CommentComposer
						bind:value={replyValue}
						uploadImage={actions.uploadImage}
						placeholder="Reply to {comment.player?.name ?? 'this comment'}"
						submitLabel="Reply"
						cancellable
						autofocus
						on:submit={onReply}
						on:cancel={() => (replying = false)} />
				</div>
			{/if}

			{#if comment.children.length}
				<div class="comment-children" class:flat={comment.depth >= MAX_INDENT_DEPTH}>
					{#each comment.children as child (child.id)}
						<PresetComment comment={child} {actions} {ownerId} {canComment} {canVote} />
					{/each}
				</div>
			{/if}
		{/if}
	</div>
</div>

<style>
	.comment {
		display: flex;
		gap: 0.5em;
		margin-top: 0.7em;
	}

	.comment-rail {
		flex: 0 0 auto;
		width: 0.9em;
		padding: 0;
		border: none;
		background: none;
		cursor: pointer;
		position: relative;
	}

	.comment-rail::after {
		content: '';
		position: absolute;
		top: 0.3em;
		bottom: 0;
		left: 50%;
		width: 2px;
		transform: translateX(-50%);
		background: color-mix(in srgb, var(--textColor, white) 12%, transparent);
		border-radius: 1px;
	}

	.comment-rail:hover::after {
		background: var(--beatleader-primary);
	}

	.comment.collapsed .comment-rail::after {
		bottom: auto;
		height: 0.8em;
	}

	.comment-main {
		flex: 1;
		min-width: 0;
	}

	.highlighted > .comment-main {
		border-radius: 6px;
		animation: flash 3s ease-out;
	}

	@keyframes flash {
		0%,
		40% {
			background: color-mix(in srgb, var(--beatleader-primary) 28%, transparent);
		}

		100% {
			background: transparent;
		}
	}

	.comment-header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4em;
		font-size: 0.85em;
	}

	.comment-avatar {
		width: 1.6em;
		height: 1.6em;
		border-radius: 50%;
		object-fit: cover;
	}

	.comment-author {
		font-weight: 600;
		color: inherit;
	}

	.comment-author.deleted {
		opacity: 0.5;
	}

	.comment-op {
		padding: 0 0.35em;
		border-radius: 4px;
		background: var(--beatleader-primary);
		color: #fff;
		font-size: 0.8em;
		font-weight: 700;
	}

	.comment-time,
	.comment-edited {
		opacity: 0.55;
	}

	.comment-expand {
		padding: 0;
		border: none;
		background: none;
		color: inherit;
		opacity: 0.55;
		cursor: pointer;
		font-size: 1em;
	}

	.comment-body {
		margin: 0.25em 0 0.15em;
	}

	.comment-body.hidden-text {
		opacity: 0.5;
	}

	.comment-removed-note {
		font-size: 0.8em;
		color: #e67e22;
		margin-bottom: 0.2em;
	}

	.comment-actions,
	.comment-confirm {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.2em;
		font-size: 0.82em;
	}

	.comment-confirm {
		margin-top: 0.3em;
	}

	.comment-confirm input {
		flex: 1;
		min-width: 12em;
		padding: 0.3em 0.6em;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 15%, transparent);
		border-radius: 6px;
		background: rgb(0 0 0 / calc(30% * var(--presets-shade, 1)));
		color: inherit;
	}

	.comment-votes {
		display: inline-flex;
		align-items: center;
		gap: 0.1em;
		margin-right: 0.3em;
	}

	button i {
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}

	.vote,
	.comment-action {
		border: none;
		border-radius: 4px;
		background: none;
		color: inherit;
		cursor: pointer;
	}

	.vote {
		padding: 0.15em 0.35em;
		opacity: 0.6;
	}

	.vote:not(:disabled):hover,
	.comment-action:hover {
		opacity: 1;
		background: color-mix(in srgb, var(--textColor, white) 8%, transparent);
	}

	.vote:disabled {
		cursor: default;
		opacity: 0.3;
	}

	.vote-score {
		min-width: 1.2em;
		text-align: center;
		font-weight: 700;
	}

	.upvoted .up,
	.upvoted .vote-score {
		color: #ff6b3d;
		opacity: 1;
	}

	.downvoted .down,
	.downvoted .vote-score {
		color: #7a8cff;
		opacity: 1;
	}

	.comment-action .fa-reply {
		transform: translateY(0.12em);
	}

	.comment-action {
		display: inline-flex;
		align-items: center;
		gap: 0.35em;
		padding: 0.2em 0.5em;
		font-family: inherit;
		opacity: 0.65;
		font-weight: 600;
	}

	.comment-action.danger {
		color: #ff5c5c;
		opacity: 1;
	}

	.comment-reply {
		margin-top: 0.4em;
	}

	.comment-children.flat {
		margin-left: -1.4em;
	}
</style>
