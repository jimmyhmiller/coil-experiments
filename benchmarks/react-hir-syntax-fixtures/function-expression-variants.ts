const ordinary = function named<T>(x: T): T { return x; };
const generator = function* (x) { yield x; };
const asynchronous = async function (x) { return await x; };
const asyncGenerator = async function* named(x) { yield await x; };
const defaults = function (x = sideEffect(), ...rest) { return rest; };
const logicalDefault = function (x = first() || second()) { return x; };
