import { useLocation, useParams, type MetaDescriptor } from "react-router";
import { cloudflareContext } from "~/lib/cloudflare";
import { getServerApi } from "~/lib/api.server";
import { useInfiniteList } from "~/lib/use-infinite-list";
import { PublicPhotoGrid } from "~/components/explore/PublicPhotoGrid";
import { Empty } from "~/components/explore/Empty";
import { Spinner } from "~/components/ui";
import { AI_FILTER, ORIENTATION_FILTER, SORT_FILTER, SearchFilters, filterParam, searchText } from "~/components/SearchFilters";
import { parentMeta, type NestedMetaArgs } from "~/lib/nested-meta";
import { PhotoDialog } from "~/lib/photo-dialog";
import type { Route } from "./+types/photos";

/** On a space's page or a maker's profile, the space or maker names the tab instead. */
export const meta = (args: NestedMetaArgs): MetaDescriptor[] =>
	parentMeta(args) ?? [
		{ title: "Explore photos · Toneflix Photos" },
		{ name: "description", content: "Photos people chose to share with everyone on Toneflix Photos." },
	];

export async function loader({ request, params, context }: Route.LoaderArgs) {
	const { env } = context.get(cloudflareContext);
	const api = await getServerApi(request, env);
	const url = new URL(request.url);
	const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
	const filters = {
		q: searchText(url),
		orientation: filterParam(url, "orientation", ["landscape", "portrait", "square"] as const),
		ai: filterParam(url, "ai", ["hide", "only"] as const),
		sort: filterParam(url, "sort", ["latest", "oldest"] as const),
	};

	const { data: items, meta } = await api.explore.photos({ ...filters, space: params.space, maker: params.maker, page, per_page: 40 });

	return { items, page: meta.current_page, lastPage: meta.last_page, total: meta.total, filtered: Object.values(filters).some(Boolean) };
}

export const shouldRevalidate = PhotoDialog.shouldRevalidate;

export default function ExplorePhotos({ loaderData }: Route.ComponentProps) {
	const { items: photos, hasMore, loading, sentinel } = useInfiniteList(loaderData, useLocation().pathname);
	const params = useParams();

	return (
		<>
			<SearchFilters placeholder="Search photos by caption or photographer" filters={[ORIENTATION_FILTER, AI_FILTER, SORT_FILTER]} />
			<p className="mt-5 mb-4 text-sm text-ink-500">{loaderData.filtered ? `${loaderData.total} ${loaderData.total === 1 ? "photo" : "photos"} found` : ""}</p>
			{!photos.length && (
				<Empty>
					{loaderData.filtered
						? "No photos found. Try different words or clear the filters."
						: params.space
							? "No public photos in this space yet."
							: params.maker
								? "No public photos yet."
								: "No one has shared a photo yet. Open a photo in your library and turn on Show on Explore."}
				</Empty>
			)}
			<PublicPhotoGrid photos={photos} />
			{hasMore && (
				<div ref={sentinel} className="flex h-24 items-center justify-center text-ink-500">
					{loading && <Spinner />}
				</div>
			)}
		</>
	);
}
