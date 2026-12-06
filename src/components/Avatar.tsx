const HUES = ['#10B981', '#F59E0B', '#60A5FA', '#F472B6', '#A78BFA', '#34D399', '#FB923C', '#22D3EE'];

export function Avatar({name, index, size = 28}: {name: string; index: number; size?: number}) {
	return (
		<span
			className="avatar"
			style={{width: size, height: size, fontSize: size * 0.42, background: HUES[index % HUES.length]}}
			aria-hidden
		>
			{name.slice(0, 1).toUpperCase()}
		</span>
	);
}
