// Everything is HTML-escaped first and only these tags (http(s) links only) are produced, so the output is safe for {@html}
const escapeHtml = text =>
	text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const LINK_ATTRS = 'target="_blank" rel="noopener noreferrer nofollow ugc"';

const IMAGE_HOST = 'https:\\/\\/cdn\\.reepresets\\.beatleader\\.com\\/';
export const IMAGE_PATTERN = new RegExp(`!\\[([^\\]\\n]*)\\]\\((${IMAGE_HOST}[^\\s)]+)\\)`, 'g');

const MENTION = /<@!?(\d{1,25})>/g;
const ESCAPED_MENTION = /&lt;@!?(\d{1,25})&gt;/g;
export const EMOTE_NAME = '[A-Za-z0-9_]{2,32}';
const EMOTE = new RegExp(`:(${EMOTE_NAME}):`, 'g');
const DISCORD_EMOTE = new RegExp(`<a?:(${EMOTE_NAME}):\\d{5,25}>`, 'g');
const JUMBO_LIMIT = 27;

export const mentionIds = source => [...new Set([...(source ?? '').matchAll(MENTION)].map(match => match[1]))];

function isJumbo(source, emotes) {
	const text = source.trim();
	if (!text || text.replace(EMOTE, '').trim()) return false;
	const names = [...text.matchAll(EMOTE)].map(match => match[1].toLowerCase());
	return names.length <= JUMBO_LIMIT && names.every(name => emotes.has(name));
}

function renderMention(id, players) {
	const player = players?.get(id);
	if (player === undefined) return `<span class="md-mention loading">@…</span>`;
	if (player === null) return `<span class="md-mention unknown" title="No player with ID ${id}">@unknown player</span>`;
	return `<a class="md-mention" href="/u/${id}" title="${escapeHtml(player.name)}">@${escapeHtml(player.name)}</a>`;
}

function renderInline(text, {emotes, players, jumbo}) {
	const codes = [];
	text = text.replace(/`([^`\n]+)`/g, (_, code) => {
		codes.push(code);
		return `\u0000${codes.length - 1}\u0000`;
	});

	const links = [];
	const stash = html => {
		links.push(html);
		return `\u0001${links.length - 1}\u0001`;
	};
	text = text.replace(IMAGE_PATTERN, (_, alt, url) =>
		stash(`<a class="md-image-link" href="${url}" ${LINK_ATTRS}><img class="md-image" src="${url}" alt="${alt}" loading="lazy"></a>`)
	);
	text = text.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) => stash(`<a href="${url}" ${LINK_ATTRS}>${label}</a>`));
	text = text.replace(ESCAPED_MENTION, (_, id) => stash(renderMention(id, players)));
	text = text.replace(/https?:\/\/[^\s<\u0000\u0001]+[^\s<.,:;!?)\]\u0000\u0001]/g, url =>
		stash(`<a href="${url}" ${LINK_ATTRS}>${url}</a>`)
	);
	text = text.replace(EMOTE, (match, name) => {
		const emote = emotes.get(name.toLowerCase());
		return emote
			? stash(
					`<img class="md-emote${jumbo ? ' jumbo' : ''}" src="${escapeHtml(emote.link)}" alt=":${emote.name}:" title=":${emote.name}:" draggable="false">`
				)
			: match;
	});

	text = text
		.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
		.replace(/__(.+?)__/g, '<u>$1</u>')
		.replace(/(^|[^*])\*([^*\s][^*]*?)\*/g, '$1<em>$2</em>')
		.replace(/(^|[^\w])_([^_\s][^_]*?)_(?!\w)/g, '$1<em>$2</em>')
		.replace(/~~(.+?)~~/g, '<s>$1</s>')
		.replace(/\|\|(.+?)\|\|/g, '<span class="md-spoiler" tabindex="0">$1</span>');

	return text.replace(/\u0001(\d+)\u0001/g, (_, i) => links[i]).replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[i]}</code>`);
}

export function renderMarkdown(source, {emotes = new Map(), players = new Map()} = {}) {
	if (!source) return '';

	source = source.replace(DISCORD_EMOTE, ':$1:');
	const context = {emotes, players, jumbo: isJumbo(source, emotes)};
	const inline = text => renderInline(text, context);

	const lines = escapeHtml(source.replace(/\r\n?/g, '\n')).split('\n');
	const html = [];
	let paragraph = [];
	let list = null;

	const flushParagraph = () => {
		if (paragraph.length) html.push(`<p>${paragraph.map(inline).join('<br>')}</p>`);
		paragraph = [];
	};
	const flushList = () => {
		if (list) html.push(`<${list.tag}>${list.items.map(item => `<li>${inline(item)}</li>`).join('')}</${list.tag}>`);
		list = null;
	};
	const flush = () => {
		flushParagraph();
		flushList();
	};

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];

		if (line.startsWith('```')) {
			flush();
			const code = [];
			for (i++; i < lines.length && !lines[i].startsWith('```'); i++) code.push(lines[i]);
			html.push(`<pre><code>${code.join('\n')}</code></pre>`);
			continue;
		}

		const heading = line.match(/^(#{1,3})\s+(.*)$/);
		if (heading) {
			flush();
			const tag = `h${heading[1].length + 2}`;
			html.push(`<${tag}>${inline(heading[2])}</${tag}>`);
			continue;
		}

		const quote = line.match(/^&gt;\s?(.*)$/);
		if (quote) {
			flush();
			html.push(`<blockquote>${inline(quote[1])}</blockquote>`);
			continue;
		}

		const bullet = line.match(/^\s*[-*]\s+(.*)$/);
		const numbered = line.match(/^\s*\d+[.)]\s+(.*)$/);
		if (bullet || numbered) {
			flushParagraph();
			const tag = bullet ? 'ul' : 'ol';
			if (list?.tag !== tag) {
				flushList();
				list = {tag, items: []};
			}
			list.items.push((bullet ?? numbered)[1]);
			continue;
		}

		if (!line.trim()) {
			flush();
			continue;
		}

		flushList();
		paragraph.push(line);
	}
	flush();

	return html.join('');
}

export function insertText(textarea, text, start = textarea.selectionStart, end = textarea.selectionEnd) {
	textarea.focus();
	textarea.setSelectionRange(start, end);
	if (!document.execCommand?.('insertText', false, text)) {
		textarea.setRangeText(text, start, end, 'end');
		textarea.dispatchEvent(new Event('input', {bubbles: true}));
	}
}
