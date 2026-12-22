// Joins class names and skips the ones that are off: cx('p-4', isError && 'border-red-600').
export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');
