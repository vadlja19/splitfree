import {useEffect, useRef} from 'react';

/** Bottom sheet: slides up over the app, closes on backdrop tap or Escape. */
export function Sheet({title, onClose, children}: {title: string; onClose: () => void; children: React.ReactNode}) {
	const ref = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
		window.addEventListener('keydown', onKey);
		document.body.style.overflow = 'hidden';
		ref.current?.focus();
		return () => {
			window.removeEventListener('keydown', onKey);
			document.body.style.overflow = '';
		};
	}, [onClose]);

	return (
		<div className="sheet-backdrop" onClick={onClose}>
			<div
				className="sheet"
				role="dialog"
				aria-modal="true"
				aria-label={title}
				tabIndex={-1}
				ref={ref}
				onClick={(e) => e.stopPropagation()}
			>
				<div className="sheet-grip" aria-hidden />
				<div className="sheet-head">
					<h2>{title}</h2>
					<button className="icon-btn" onClick={onClose} aria-label="Close">
						<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
							<path d="M6 6l12 12M18 6L6 18" />
						</svg>
					</button>
				</div>
				<div className="sheet-body">{children}</div>
			</div>
		</div>
	);
}
