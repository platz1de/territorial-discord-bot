export type Mutable<T> = {
	-readonly [P in keyof T]: T[P] extends object ? Mutable<T[P]> : T[P];
};