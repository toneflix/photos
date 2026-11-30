/** A small label for photos made with AI. `overlay` sits it on top of a photo. */
export function AiBadge({ label = "AI generated", overlay = false }: { label?: string; overlay?: boolean }) {
	return (
		<span
			className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${
				overlay ? "bg-black/60 text-white backdrop-blur-sm" : "bg-surface-100 text-ink-700"
			}`}
		>
			<svg viewBox="0 0 24 24" className="h-3 w-3" fill="currentColor" aria-hidden>
				<path d="M12 2l1.9 5.6L19.5 9.5l-5.6 1.9L12 17l-1.9-5.6L4.5 9.5l5.6-1.9zM19 14l.9 2.6 2.6.9-2.6.9L19 21l-.9-2.6-2.6-.9 2.6-.9z" />
			</svg>
			{label}
		</span>
	);
}
