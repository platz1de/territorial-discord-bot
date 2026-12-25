export class ReferencableObject<T extends Record<string, unknown>> {
	private readonly obj: T;
	private readonly onChanged: <K extends keyof T>(key: K, old: T[K]) => void;

	constructor(obj: T, onChanged: <K extends keyof T>(key: K, old: T[K]) => void = () => {}) {
		this.obj = obj;
		this.onChanged = onChanged;
	}

	ref<K extends keyof T>(key: K): Ref<T[K]> {
		return {
			get: () => this.obj[key],
			set: (value: T[K]) => {
				const old = this.obj[key];
				this.obj[key] = value;
				this.onChanged(key, old);
			}
		}
	}

	/**
	 * @deprecated
	 */
	getRaw(): T {
		const onChanged = this.onChanged;
		return new Proxy(this.obj, {
			set(target, prop, value, receiver) {
				onChanged(String(prop), value);
				return Reflect.set(target, prop, value, receiver);
			}
		});
	}
}

export type Ref<T> = {
	get: () => T,
	set: (value: T) => void
}