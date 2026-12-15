const MAX_ENTRIES = 512;
const MAX_UNCOMPRESSED = 128 * 1024 * 1024;
const MAX_PRESET_JSON = 16 * 1024 * 1024;
const ROOT_TYPES = 14;

const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;

export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
const IMAGE_EXTENSIONS = /\.(png|jpe?g|gif|webp)$/i;

export const isImageFile = file => IMAGE_TYPES.includes(file.type) || (!file.type && IMAGE_EXTENSIONS.test(file.name));

const fail = error => ({ok: false, error});

const readType = element => {
	const type = element?.Type;
	return Number.isInteger(type) && type >= 0 && type < ROOT_TYPES ? type : null;
};

const startsWith = (bytes, offset, signature) => signature.every((byte, i) => bytes[offset + i] === byte);

function findEndOfCentralDirectory(view) {
	const stop = Math.max(0, view.byteLength - 22 - 0xffff);
	for (let i = view.byteLength - 22; i >= stop; i--) {
		if (view.getUint32(i, true) === EOCD) return i;
	}
	return -1;
}

async function inflateRaw(bytes) {
	const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
	return new Uint8Array(await new Response(stream).arrayBuffer());
}

function parseRelaxed(text) {
	try {
		return JSON.parse(text);
	} catch {
		let out = '';
		let inString = false;
		for (let i = 0; i < text.length; i++) {
			const c = text[i];
			if (inString) {
				out += c;
				if (c === '\\') out += text[++i] ?? '';
				else if (c === '"') inString = false;
			} else if (c === '"') {
				inString = true;
				out += c;
			} else if (c === '/' && text[i + 1] === '/') {
				while (i < text.length && text[i] !== '\n') i++;
			} else if (c === '/' && text[i + 1] === '*') {
				i = text.indexOf('*/', i + 2);
				if (i < 0) break;
				i++;
			} else {
				out += c;
			}
		}
		return JSON.parse(out.replace(/,(\s*[}\]])/g, '$1'));
	}
}

export async function inspectReesaber(file) {
	let buffer;
	try {
		buffer = await file.arrayBuffer();
	} catch {
		return fail("the file can't be read");
	}

	const view = new DataView(buffer);
	const bytes = new Uint8Array(buffer);
	const unknown = {ok: true, rootType: null, modVersion: null};
	const notZip = fail('this is not a valid .reesaber file');
	const eocd = findEndOfCentralDirectory(view);
	if (eocd < 0) return notZip;

	const entries = view.getUint16(eocd + 10, true);
	const centralOffset = view.getUint32(eocd + 16, true);
	if (entries === 0xffff || centralOffset === 0xffffffff) return unknown;
	if (entries > MAX_ENTRIES) return fail('the file has too many entries');

	let position = centralOffset;
	let uncompressed = 0;
	let preset = null;
	const decoder = new TextDecoder();
	for (let i = 0; i < entries; i++) {
		if (position + 46 > buffer.byteLength || view.getUint32(position, true) !== CENTRAL) return notZip;
		const method = view.getUint16(position + 10, true);
		const compressedSize = view.getUint32(position + 20, true);
		const size = view.getUint32(position + 24, true);
		const nameLength = view.getUint16(position + 28, true);
		const extraLength = view.getUint16(position + 30, true);
		const commentLength = view.getUint16(position + 32, true);
		const localOffset = view.getUint32(position + 42, true);
		const name = decoder.decode(bytes.subarray(position + 46, position + 46 + nameLength));
		uncompressed += size;
		if (name === 'preset.json') preset = {method, compressedSize, size, localOffset};
		position += 46 + nameLength + extraLength + commentLength;
	}

	if (uncompressed > MAX_UNCOMPRESSED) return fail('the file unpacks to more than 128 MB');
	if (!preset || preset.size > MAX_PRESET_JSON) return fail('the file should contain a preset.json under 16 MB at its root');
	if (preset.method !== 0 && (preset.method !== 8 || typeof DecompressionStream === 'undefined')) return unknown;

	let json;
	try {
		const local = preset.localOffset;
		if (view.getUint32(local, true) !== LOCAL) return notZip;
		const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
		const raw = bytes.subarray(start, start + preset.compressedSize);
		json = decoder.decode(preset.method === 8 ? await inflateRaw(raw) : raw);
	} catch {
		return notZip;
	}

	let root;
	try {
		root = parseRelaxed(json);
	} catch {
		return fail('preset.json is not valid JSON');
	}
	const roots = Array.isArray(root?.Roots) ? root.Roots : null;
	if (!root || typeof root !== 'object' || Array.isArray(root) || (!Array.isArray(root.Modules) && !roots)) {
		return fail('preset.json has an unexpected structure');
	}

	return {
		ok: true,
		rootType: readType(root.RootSettings) ?? roots?.map(readType).find(type => type !== null) ?? 0,
		modVersion: typeof root.ModVersion === 'string' ? root.ModVersion : null,
	};
}

export async function inspectMedia(file) {
	try {
		const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
		const ftyp = head.length >= 12 && startsWith(head, 4, [0x66, 0x74, 0x79, 0x70]);
		const ebml = head.length >= 4 && startsWith(head, 0, [0x1a, 0x45, 0xdf, 0xa3]);
		if (ftyp || ebml) return {ok: true, video: true};
	} catch {
		return fail("the file can't be read");
	}
	if (isImageFile(file)) return {ok: true, video: false};
	return fail('use PNG, JPEG, GIF, WebP, MP4 or WebM');
}
