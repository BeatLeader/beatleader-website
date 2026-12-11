<script>
	const INSTALL_PATH = 'Beat Saber/UserData/ReeSabers/Presets';

	let copied = false;

	async function copyPath() {
		try {
			await navigator.clipboard.writeText(INSTALL_PATH);
			copied = true;
			setTimeout(() => (copied = false), 1500);
		} catch {}
	}
</script>

<span class="install-path">
	<code>{INSTALL_PATH}</code>
	<button title="Copy the path" aria-label="Copy the path" on:click={copyPath}
		><i class="fas {copied ? 'fa-check' : 'fa-copy'}"></i></button>
</span>

<style>
	.install-path {
		display: inline-flex;
		align-items: center;
		gap: 0.2em;
		max-width: 100%;
		padding: 0.1em 0.2em 0.1em 0.5em;
		border: 1px solid color-mix(in srgb, var(--textColor, white) 15%, transparent);
		border-radius: 6px;
		background: rgb(0 0 0 / calc(40% * var(--presets-shade, 1)));
		vertical-align: middle;
	}

	.install-path code {
		padding: 0;
		background: none;
		color: inherit;
		font-size: 0.95em;
		overflow-wrap: anywhere;
	}

	.install-path button i {
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}

	.install-path button {
		padding: 0.15em 0.35em;
		border: none;
		background: none;
		color: inherit;
		opacity: 0.7;
		cursor: pointer;
	}

	.install-path button:hover {
		opacity: 1;
	}
</style>
