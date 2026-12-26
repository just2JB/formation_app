/**
 * 화면의 글이 다른 말로도 나오게 지키는 eslint 규칙. 낱말표와 맞는지는 src/lib/i18n/words.test.mjs 가 본다.
 * - 한글은 t("…") · k("…") 안에만 적는다
 * - 그 안에는 글을 그대로 적는다: 낱말표에서 찾는 말이라 이어 붙이거나 고르면 찾지 못한다
 * - t() 는 화면을 그릴 때 부른다: 모듈을 읽을 때 부르면 말을 바꿔도 처음 말로 남는다
 */
const HANGUL = /[가-힣]/;

module.exports = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      bare: '화면의 글은 t("…") 로 적는다.',
      built: "t() · k() 에는 글을 그대로 적는다. 바뀌는 값은 { } 자리에 넣는다.",
      early: "모듈을 읽을 때 부르면 말을 바꿔도 처음 말로 남는다. k() 로 적고 보일 때 t() 로 푼다.",
    },
  },
  create(context) {
    const { sourceCode } = context;

    /** 가져온 t() · k() 를 부르는 자리인지 (같은 이름의 다른 변수는 아니다) */
    const isWords = (node) => {
      if (node.type !== "CallExpression" || node.callee.type !== "Identifier" || !/^[tk]$/.test(node.callee.name)) return false;
      for (let scope = sourceCode.getScope(node); scope; scope = scope.upper) {
        const found = scope.set.get(node.callee.name);
        if (found) return found.defs[0]?.type === "ImportBinding";
      }
      return false;
    };
    const checkBare = (node, text) => {
      if (HANGUL.test(text)) context.report({ node, messageId: "bare" });
    };

    return {
      Literal(node) {
        if (typeof node.value !== "string") return;
        if (isWords(node.parent) && node.parent.arguments[0] === node) return;
        checkBare(node, node.value);
      },
      TemplateElement: (node) => checkBare(node, node.value.raw),
      JSXText: (node) => checkBare(node, node.value),
      CallExpression(node) {
        if (!isWords(node)) return;
        if (/^(TemplateLiteral|BinaryExpression|ConditionalExpression)$/.test(node.arguments[0]?.type)) context.report({ node, messageId: "built" });
        const inside = sourceCode.getAncestors(node).some((one) => /Function|PropertyDefinition/.test(one.type));
        if (node.callee.name === "t" && !inside) context.report({ node, messageId: "early" });
      },
    };
  },
};
