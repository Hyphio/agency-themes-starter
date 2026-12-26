// An RSS 2.0 answer for a list of entries.
const xml = (value: string) =>
	value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

export function feed(channel: {
	title: string;
	description: string;
	link: string;
	language: string;
	items: { title: string; link: string; description: string; date?: Date | null }[];
}) {
	const items = channel.items
		.map(
			(i) =>
				`<item><title>${xml(i.title)}</title><link>${xml(i.link)}</link><guid>${xml(i.link)}</guid>` +
				`${i.date ? `<pubDate>${i.date.toUTCString()}</pubDate>` : ""}<description>${xml(i.description)}</description></item>`,
		)
		.join("");
	const body =
		`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${xml(channel.title)}</title>` +
		`<link>${xml(channel.link)}</link><description>${xml(channel.description)}</description>` +
		`<language>${xml(channel.language)}</language>${items}</channel></rss>`;
	return new Response(body, { headers: { "content-type": "application/rss+xml; charset=utf-8" } });
}
