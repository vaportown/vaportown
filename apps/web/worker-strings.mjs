// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Terser repeats the same wire names and error strings in the Worker. Bind
// frequent values once. Only touch expression positions in this single ES
// module. Keep keys, directives, and template literals exactly as written.
export function shareWorkerStrings(code, parse) {
  const tree = parse(code);
  const used = new Set();
  const strings = new Map();
  function visit(node, parent) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item, parent);
      return;
    }
    if (node.type === 'Identifier') used.add(node.name);
    if (node.type === 'Literal' && typeof node.value === 'string' && node.value.length >= 6 &&
        (parent.type === 'BinaryExpression' || parent.type === 'ArrayExpression' ||
         (parent.type === 'CallExpression' && parent.callee !== node) ||
         (parent.type === 'Property' && parent.value === node)) &&
        !/[\w$]/.test(code[node.start - 1] ?? '') && !/[\w$]/.test(code[node.end] ?? '')) {
      const literal = code.slice(node.start, node.end);
      if (!strings.has(literal)) strings.set(literal, []);
      strings.get(literal).push(node);
    }
    for (const child of Object.values(node)) visit(child, node);
  }
  visit(tree);
  const edits = [];
  const declarations = [];
  const values = new Map();
  let index = 0;
  for (const [text, references] of strings) {
    let name;
    do { name = '$' + (index++).toString(36); } while (used.has(name));
    const saving = (text.length - name.length) * references.length - text.length - name.length - 2;
    if (saving < 12) continue;
    declarations.push(name + '=' + text);
    values.set(name, references[0]);
    for (const { start, end } of references) edits.push({ start, end, name });
  }
  if (!edits.length) return code;
  const indexOfDeclaration = tree.body.findIndex(node => node.directive === undefined);
  let offset = tree.body[indexOfDeclaration].start;
  let result = code.slice(0, offset) + 'const ' + declarations.join(',') + ';';
  for (const { start, end, name } of edits.sort((a, b) => a.start - b.start)) {
    result += code.slice(offset, start) + name;
    offset = end;
  }
  result += code.slice(offset);

  // Check the actual emitted Worker on every build. Substituting the original
  // literals back into the parsed output must restore the entire syntax tree.
  const output = parse(result);
  const [declaration] = output.body.splice(indexOfDeclaration, 1);
  if (declaration?.kind !== 'const' || declaration.declarations.length !== values.size ||
      declaration.declarations.some(({ id, init }) => init.type !== 'Literal' || init.raw !== values.get(id.name)?.raw)) {
    throw new Error('Worker string declaration mismatch.');
  }
  const normalize = (key, node) => {
    if (key === 'start' || key === 'end') return undefined;
    if (node?.type === 'Identifier' && values.has(node.name)) return values.get(node.name);
    return node;
  };
  if (JSON.stringify(tree, normalize) !== JSON.stringify(output, normalize)) {
    throw new Error('Sharing Worker string constants changed the syntax tree.');
  }
  return result;
}
