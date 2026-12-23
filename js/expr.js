(function (global) {
  "use strict";

  const SWS = (global.SWSBOM = global.SWSBOM || {});
  const astCache = new Map();

  function normalizeSource(src) {
    return String(src ?? "")
      .replace(/[“”]/g, "\"")
      .replace(/[‘’]/g, "'")
      .trim();
  }

  function tokenize(input) {
    const tokens = [];
    let i = 0;
    const len = input.length;

    while (i < len) {
      const ch = input[i];
      if (/\s/.test(ch)) {
        i++;
        continue;
      }

      // Two-character operators
      const two = input.slice(i, i + 2);
      if (["==", "!=", "<=", ">=", "&&", "||"].includes(two)) {
        tokens.push({ type: "op", value: two });
        i += 2;
        continue;
      }

      // Single-character operators / punctuation
      if ("+-*/%<>!=?:(), ".includes(ch)) {
        if (ch === "=") {
          tokens.push({ type: "op", value: "==" });
        } else if ("+-*/%<>!?".includes(ch)) {
          tokens.push({ type: "op", value: ch });
        } else if (":(),".includes(ch)) {
          tokens.push({ type: ch, value: ch });
        }
        i++;
        continue;
      }

      // String literal
      if (ch === "\"" || ch === "'") {
        const quote = ch;
        i++;
        let str = "";
        while (i < len && input[i] !== quote) {
          if (input[i] === "\\" && i + 1 < len) {
            i++;
          }
          str += input[i++];
        }
        if (i >= len || input[i] !== quote) {
          throw new Error("Unterminated string literal");
        }
        i++;
        tokens.push({ type: "str", value: str });
        continue;
      }

      // Number literal
      if (/[0-9]/.test(ch) || (ch === "." && i + 1 < len && /[0-9]/.test(input[i + 1]))) {
        let numStr = "";
        while (i < len && /[0-9.]/.test(input[i])) {
          numStr += input[i++];
        }
        const n = parseFloat(numStr);
        if (!Number.isFinite(n)) throw new Error(`Invalid number: ${numStr}`);
        tokens.push({ type: "num", value: n });
        continue;
      }

      // Identifier / keyword
      if (/[A-Za-z_]/.test(ch)) {
        let id = "";
        while (i < len && /[A-Za-z0-9_]/.test(input[i])) {
          id += input[i++];
        }
        const lower = id.toLowerCase();
        if (lower === "and") tokens.push({ type: "op", value: "&&" });
        else if (lower === "or") tokens.push({ type: "op", value: "||" });
        else if (lower === "not") tokens.push({ type: "op", value: "!" });
        else tokens.push({ type: "id", value: id });
        continue;
      }

      throw new Error(`Unexpected character "${ch}" at position ${i + 1}`);
    }

    return tokens;
  }

  function parseTokens(tokens) {
    let pos = 0;
    const peek = () => tokens[pos] || null;
    const next = () => tokens[pos++] || null;

    function parseTernary() {
      const cond = parseOr();
      if (peek() && peek().type === "op" && peek().value === "?") {
        next();
        const tBranch = parseTernary();
        const colon = next();
        if (!colon || colon.type !== ":") {
          throw new Error("Expected ':' in ternary expression");
        }
        const fBranch = parseTernary();
        return { type: "ternary", cond, tBranch, fBranch };
      }
      return cond;
    }

    function parseOr() {
      let left = parseAnd();
      while (peek() && peek().type === "op" && peek().value === "||") {
        next();
        left = { type: "bin", op: "||", left, right: parseAnd() };
      }
      return left;
    }

    function parseAnd() {
      let left = parseEq();
      while (peek() && peek().type === "op" && peek().value === "&&") {
        next();
        left = { type: "bin", op: "&&", left, right: parseEq() };
      }
      return left;
    }

    function parseEq() {
      let left = parseCmp();
      while (peek() && peek().type === "op" && (peek().value === "==" || peek().value === "!=")) {
        const op = next().value;
        left = { type: "bin", op, left, right: parseCmp() };
      }
      return left;
    }

    function parseCmp() {
      let left = parseAdd();
      while (peek() && peek().type === "op" && ["<", "<=", ">", ">="].includes(peek().value)) {
        const op = next().value;
        left = { type: "bin", op, left, right: parseAdd() };
      }
      return left;
    }

    function parseAdd() {
      let left = parseMul();
      while (peek() && peek().type === "op" && (peek().value === "+" || peek().value === "-")) {
        const op = next().value;
        left = { type: "bin", op, left, right: parseMul() };
      }
      return left;
    }

    function parseMul() {
      let left = parseUnary();
      while (peek() && peek().type === "op" && ["*", "/", "%"].includes(peek().value)) {
        const op = next().value;
        left = { type: "bin", op, left, right: parseUnary() };
      }
      return left;
    }

    function parseUnary() {
      if (peek() && peek().type === "op" && ["!", "-", "+"].includes(peek().value)) {
        const op = next().value;
        return { type: "unary", op, arg: parseUnary() };
      }
      return parsePrimary();
    }

    function parsePrimary() {
      const tok = peek();
      if (!tok) throw new Error("Unexpected end of expression");

      if (tok.type === "num" || tok.type === "str") {
        next();
        return { type: "lit", value: tok.value };
      }

      if (tok.type === "(") {
        next();
        const inner = parseTernary();
        const close = next();
        if (!close || close.type !== ")") {
          throw new Error("Missing closing ')'");
        }
        return inner;
      }

      if (tok.type === "id") {
        next();
        if (peek() && peek().type === "(") {
          next();
          const args = [];
          if (!(peek() && peek().type === ")")) {
            while (true) {
              args.push(parseTernary());
              if (peek() && peek().type === ",") {
                next();
                continue;
              }
              break;
            }
          }
          const close = next();
          if (!close || close.type !== ")") {
            throw new Error(`Missing ')' in ${tok.value}()`);
          }
          return { type: "call", name: tok.value.toLowerCase(), args };
        }
        return { type: "var", name: tok.value };
      }

      throw new Error(`Unexpected token "${tok.value}"`);
    }

    const ast = parseTernary();
    if (pos < tokens.length) {
      throw new Error(`Unexpected trailing token "${tokens[pos].value}"`);
    }
    return ast;
  }

  function compile(source) {
    const src = normalizeSource(source);
    if (!src) return { type: "lit", value: 0 };
    if (astCache.has(src)) return astCache.get(src);
    const tokens = tokenize(src);
    const ast = parseTokens(tokens);
    astCache.set(src, ast);
    return ast;
  }

  function evalAst(node, ctx) {
    switch (node.type) {
      case "lit":
        return node.value;

      case "var": {
        const name = node.name;
        const lower = name.toLowerCase();
        if (lower === "true" || lower === "always") return true;
        if (lower === "false" || lower === "never") return false;
        if (ctx && Object.prototype.hasOwnProperty.call(ctx, name)) return ctx[name];
        if (ctx && Object.prototype.hasOwnProperty.call(ctx, lower)) return ctx[lower];
        return 0;
      }

      case "unary": {
        const v = evalAst(node.arg, ctx);
        if (node.op === "!") return !v;
        if (node.op === "-") return -(Number(v) || 0);
        return Number(v) || 0;
      }

      case "ternary":
        return evalAst(node.cond, ctx)
          ? evalAst(node.tBranch, ctx)
          : evalAst(node.fBranch, ctx);

      case "bin": {
        if (node.op === "&&") return Boolean(evalAst(node.left, ctx) && evalAst(node.right, ctx));
        if (node.op === "||") return Boolean(evalAst(node.left, ctx) || evalAst(node.right, ctx));
        const a = evalAst(node.left, ctx);
        const b = evalAst(node.right, ctx);
        switch (node.op) {
          case "==": return String(a) === String(b) || (typeof a === "number" && typeof b === "number" && a === b);
          case "!=": return String(a) !== String(b);
          case "<": return Number(a) < Number(b);
          case "<=": return Number(a) <= Number(b);
          case ">": return Number(a) > Number(b);
          case ">=": return Number(a) >= Number(b);
          case "+": return (Number(a) || 0) + (Number(b) || 0);
          case "-": return (Number(a) || 0) - (Number(b) || 0);
          case "*": return (Number(a) || 0) * (Number(b) || 0);
          case "/": {
            const d = Number(b) || 0;
            return d === 0 ? 0 : (Number(a) || 0) / d;
          }
          case "%": {
            const d = Number(b) || 0;
            return d === 0 ? 0 : (Number(a) || 0) % d;
          }
          default: return 0;
        }
      }

      case "call": {
        const fn = node.name;
        if (fn === "if") {
          const cond = node.args[0] ? evalAst(node.args[0], ctx) : false;
          return cond
            ? (node.args[1] ? evalAst(node.args[1], ctx) : 0)
            : (node.args[2] ? evalAst(node.args[2], ctx) : 0);
        }
        const vals = node.args.map(a => Number(evalAst(a, ctx)) || 0);
        if (fn === "ceil") return Math.ceil(vals[0] || 0);
        if (fn === "floor") return Math.floor(vals[0] || 0);
        if (fn === "round") {
          const dec = vals[1] ? Math.pow(10, Math.round(vals[1])) : 1;
          return Math.round((vals[0] || 0) * dec) / dec;
        }
        if (fn === "abs") return Math.abs(vals[0] || 0);
        if (fn === "max") return vals.length ? Math.max.apply(null, vals) : 0;
        if (fn === "min") return vals.length ? Math.min.apply(null, vals) : 0;
        throw new Error(`Unknown function "${fn}()"`);
      }

      default:
        return 0;
    }
  }

  function evalNum(source, ctx, fallback = 0) {
    const src = normalizeSource(source);
    if (!src) return fallback;
    if (typeof source === "number") return Number.isFinite(source) ? source : fallback;
    const ast = compile(src);
    const res = Number(evalAst(ast, ctx));
    return Number.isFinite(res) ? res : fallback;
  }

  function evalBool(source, ctx) {
    const src = normalizeSource(source);
    if (!src) return true;
    const lower = src.toLowerCase();
    if (lower === "always" || lower === "true") return true;
    if (lower === "never" || lower === "false") return false;
    const ast = compile(src);
    return Boolean(evalAst(ast, ctx));
  }

  function validate(source) {
    const src = normalizeSource(source);
    if (!src) return { ok: true };
    try {
      compile(src);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  SWS.Expr = {
    compile,
    evalNum,
    evalBool,
    validate
  };
})(window);