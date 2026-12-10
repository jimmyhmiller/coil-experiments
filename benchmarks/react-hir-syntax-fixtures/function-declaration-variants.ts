function trailing(value,) { return value; }
function* values(first, ...rest) { yield first; yield rest; }
async function fetchValue(value = source()) { return await value; }
async function* stream(value = source() || fallback()) { yield await value; }
function identity<T>(value: T): T { return value; }
declare function signature<T>(value: T): T;
outer();
