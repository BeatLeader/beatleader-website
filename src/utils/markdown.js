// Everything is HTML-escaped first and only these tags (http(s) links only) are produced, so the output is safe for {@html}
const escapeHtml = text =>
	text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const LINK_ATTRS = 'target="_blank" rel="noopener noreferrer nofollow ugc"';

function renderInline(text) {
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
	text = text.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) => stash(`<a href="${url}" ${LINK_ATTRS}>${label}</a>`));
	text = text.replace(/https?:\/\/[^\s<]+[^\s<.,:;!?)\]]/g, url => stash(`<a href="${url}" ${LINK_ATTRS}>${url}</a>`));

	text = text
		.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
		.replace(/__(.+?)__/g, '<u>$1</u>')
		.replace(/(^|[^*])\*([^*\s][^*]*?)\*/g, '$1<em>$2</em>')
		.replace(/(^|[^\w])_([^_\s][^_]*?)_(?!\w)/g, '$1<em>$2</em>')
		.replace(/~~(.+?)~~/g, '<s>$1</s>')
		.replace(/\|\|(.+?)\|\|/g, '<span class="md-spoiler" tabindex="0">$1</span>');

	return text.replace(/\u0001(\d+)\u0001/g, (_, i) => links[i]).replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[i]}</code>`);
}

export function renderMarkdown(source) {
	if (!source) return '';

	const lines = escapeHtml(source.replace(/\r\n?/g, '\n')).split('\n');
	const html = [];
	let paragraph = [];
	let list = null;

	const flushParagraph = () => {
		if (paragraph.length) html.push(`<p>${paragraph.map(renderInline).join('<br>')}</p>`);
		paragraph = [];
	};
	const flushList = () => {
		if (list) html.push(`<${list.tag}>${list.items.map(item => `<li>${renderInline(item)}</li>`).join('')}</${list.tag}>`);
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
			html.push(`<${tag}>${renderInline(heading[2])}</${tag}>`);
			continue;
		}

		const quote = line.match(/^&gt;\s?(.*)$/);
		if (quote) {
			flush();
			html.push(`<blockquote>${renderInline(quote[1])}</blockquote>`);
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
