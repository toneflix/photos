import { data, redirect } from "react-router";
import { autoLayout, type PhotoLicense } from "@photos/types";
import type { PhotosEndpoints } from "@photos/api-client";
import { formError } from "./api.server";

/** Shared photo actions for the library and the book editor. */
export async function handlePhotoIntent(api: PhotosEndpoints, form: FormData) {
	const intent = form.get("intent");

	try {
		if (intent === "upload") {
			const file = form.get("photo");
			if (!(file instanceof File)) return data({ ok: false as const, error: "Choose a photo to upload" }, { status: 422 });

			const num = (key: string) => {
				const n = Number(form.get(key));
				return Number.isFinite(n) && n > 0 ? n : undefined;
			};
			const { data: photo } = await api.photos.upload(file, {
				width: num("width"),
				height: num("height"),
				takenAt: String(form.get("takenAt") ?? "") || undefined,
				aiGenerated: form.get("aiGenerated") === "1" || undefined,
			});
			return { ok: true as const, photo };
		}

		if (intent === "caption") {
			const { data: photo } = await api.photos.update(String(form.get("photoId")), {
				caption: String(form.get("caption") ?? "") || null,
			});
			return { ok: true as const, photo };
		}

		if (intent === "space") {
			const { data: photo } = await api.photos.update(String(form.get("photoId")), {
				spaceId: String(form.get("spaceId") ?? "") || null,
			});
			return { ok: true as const, photo };
		}

		if (intent === "visibility") {
			const { data: photo } = await api.photos.update(String(form.get("photoId")), {
				visibility: form.get("visibility") === "public" ? "public" : "private",
			});
			return { ok: true as const, photo };
		}

		if (intent === "ai") {
			const { data: photo } = await api.photos.update(String(form.get("photoId")), {
				aiGenerated: form.get("aiGenerated") === "1",
			});
			return { ok: true as const, photo };
		}

		if (intent === "license") {
			const { data: photo } = await api.photos.update(String(form.get("photoId")), {
				license: String(form.get("license")) as PhotoLicense,
			});
			return { ok: true as const, photo };
		}

		if (intent === "make-book") {
			const ids = form.getAll("photoIds").map(String).filter(Boolean);
			if (!ids.length) return data({ ok: false as const, error: "Select at least one photo first." }, { status: 422 });
			const title = String(form.get("title") ?? "").trim() || "Untitled book";
			const { data: book } = await api.books.create({ title, spaceId: String(form.get("spaceId") ?? "") || null });
			await api.books.savePages(book.id, autoLayout(ids));
			return redirect(`/books/${book.id}/edit`);
		}

		if (intent === "delete") {
			await api.photos.remove(String(form.get("photoId")));
			return { ok: true as const };
		}
	} catch (error) {
		const result = formError(error);
		return data({ ok: false as const, error: result.error }, { status: result.status });
	}

	return null;
}
