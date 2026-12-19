export class ObjectStorage<T> {
	private readonly storage: Map<string, T> = new Map();
	private readonly timeout: number | null;

	constructor(timeout: number | null = null) {
		this.timeout = timeout;
	}

	get(key: string): T | undefined {
		return this.storage.get(key);
	}

	put(value: T): string {
		const key = this.generateKey();
		this.storage.set(key, value);
		if (this.timeout !== null) setTimeout(() => this.storage.delete(key), this.timeout).unref();
		return key;
	}

	private generateKey(): string {
		const key = crypto.randomUUID();
		if (this.storage.has(key)) {
			return this.generateKey(); // you should consider playing your local lottery if this ever happens
		}
		return key;
	}
}
