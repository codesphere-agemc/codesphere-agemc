// Small sums for the hunt's clues, such as "k * (k + 1)" or "xor(p1, p2) % 97".
// Clues come from an admin's file, so nothing here can run code: only whole
// numbers, named values, + - * / % ( ) and the functions below.

const FUNCTIONS = {
  floor: (a) => Math.floor(a),
  abs: (a) => Math.abs(a),
  min: (...n) => Math.min(...n),
  max: (...n) => Math.max(...n),
  xor: (a, b) => a ^ b, // eslint-disable-line no-bitwise
};

const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

function calculate(source, values = {}) {
  const text = String(source);
  if (text.length > 300) throw new Error('That sum is too long.');
  const tokens = text.match(/\d+(?:\.\d+)?|[A-Za-z]\w*|[-+*/%(),]|\S/g) || [];
  let i = 0;
  const next = (expected) => {
    if (tokens[i] !== expected) throw new Error(`Expected "${expected}" in "${text}".`);
    i += 1;
  };

  function atom() {
    const token = tokens[i];
    if (token === undefined) throw new Error(`"${text}" ends too early.`);
    i += 1;
    if (token === '-') return -atom();
    if (token === '(') {
      const value = sum();
      next(')');
      return value;
    }
    if (/^\d/.test(token)) return Number(token);
    if (/^[A-Za-z]/.test(token)) {
      if (tokens[i] === '(') {
        if (!has(FUNCTIONS, token)) throw new Error(`Unknown function "${token}".`);
        i += 1;
        const list = [sum()];
        while (tokens[i] === ',') { i += 1; list.push(sum()); }
        next(')');
        return FUNCTIONS[token](...list);
      }
      if (!has(values, token)) throw new Error(`Unknown value "${token}".`);
      return values[token];
    }
    throw new Error(`"${token}" isn't allowed in "${text}".`);
  }

  function product() {
    let value = atom();
    while (['*', '/', '%'].includes(tokens[i])) {
      const operator = tokens[i];
      i += 1;
      const right = atom();
      if (operator === '*') value *= right;
      else if (operator === '/') value /= right;
      else value %= right;
    }
    return value;
  }

  function sum() {
    let value = product();
    while (tokens[i] === '+' || tokens[i] === '-') {
      const operator = tokens[i];
      i += 1;
      value = operator === '+' ? value + product() : value - product();
    }
    return value;
  }

  const result = sum();
  if (i < tokens.length) throw new Error(`"${tokens[i]}" isn't expected in "${text}".`);
  if (!Number.isFinite(result)) throw new Error(`"${text}" has no answer.`);
  return result;
}

module.exports = { calculate };
