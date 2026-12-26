import type { MediaValue } from "emdash";

/** The full address of an entry's picture, for link previews, or undefined. */
export function shareImage(image: MediaValue | null, origin: string): string | undefined {
	if (!image) return undefined;
	if (image.src?.startsWith("http")) return image.src;
	const key = (image.meta?.storageKey as string | undefined) ?? image.id;
	return key ? `${origin}/_emdash/api/media/file/${key}` : image.src ? new URL(image.src, origin).href : undefined;
}
