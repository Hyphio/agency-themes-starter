import type { APIRoute } from "astro";
import { getEmDashCollection, getSiteSettings } from "emdash";
import { intlLocale, langFromParam, localePath } from "../../i18n";
import { feed } from "../../components/feed";

export const GET: APIRoute = async ({ url, params }) => {
	const lang = langFromParam(params.lang);
	if (!lang) return new Response("Not found", { status: 404 });
	const [settings, { entries, error }] = await Promise.all([
		getSiteSettings(),
		getEmDashCollection("projects", { locale: lang, orderBy: { published_at: "desc" }, limit: 20 }),
	]);
	if (error) throw error;
	return feed({
		title: settings.title ?? "Work",
		description: settings.tagline ?? "",
		link: new URL(localePath(lang, "/"), url.origin).href,
		language: intlLocale(lang),
		items: entries.map((p) => ({
			title: String(p.data.title ?? p.id),
			link: new URL(localePath(lang, `/work/${p.data.slug ?? p.id}`), url.origin).href,
			date: p.data.publishedAt,
			description: String(p.data.summary ?? ""),
		})),
	});
};
